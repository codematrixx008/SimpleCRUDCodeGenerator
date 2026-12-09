using System.Collections.Concurrent;
using System.Threading.Channels;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

/// <summary>Server-owned bounded operation execution; the HTTP request does not own the copy lifetime.</summary>
public sealed class BootstrapOperationRunner(BootstrapPublication publication, BootstrapOperationStore operations,
    ILogger<BootstrapOperationRunner> logger) : BackgroundService
{
    private sealed class Job(BootstrapCopyPlan plan, BootstrapOperation operation, IDisposable lease)
    {
        internal BootstrapCopyPlan Plan { get; } = plan;
        internal BootstrapOperation Operation { get; } = operation;
        internal IDisposable Lease { get; } = lease;
        internal CancellationTokenSource Cancel { get; } = new();
        internal BootstrapCopyProgress? Progress;
        internal string? Error;
    }
    private readonly Channel<Job> _queue = Channel.CreateBounded<Job>(new BoundedChannelOptions(1) { SingleReader = true, FullMode = BoundedChannelFullMode.Wait });
    private readonly ConcurrentDictionary<string, Job> _jobs = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, string> _errors = new(StringComparer.Ordinal);

    internal void Enqueue(BootstrapCopyPlan plan, BootstrapOperation operation, IDisposable lease)
    {
        var job = new Job(plan, operation, lease);
        if (!_jobs.TryAdd(operation.WorkspaceId, job)) { job.Cancel.Dispose(); throw new WorkspaceException("WORKSPACE_BUSY", "An initialization operation is active.", 409); }
        _errors.TryRemove(operation.WorkspaceId, out _);
        if (!_queue.Writer.TryWrite(job))
        {
            _jobs.TryRemove(operation.WorkspaceId, out _);
            job.Cancel.Dispose();
            throw new WorkspaceException("BOOTSTRAP_QUEUE_BUSY", "Initialization intent is saved. Recover it after the active copy completes.", 409);
        }
    }
    internal bool IsRunning(BootstrapOperation operation) => _jobs.TryGetValue(operation.WorkspaceId, out var job) && job.Operation.OperationId == operation.OperationId;
    internal BootstrapStatusView Status(BootstrapOperation operation)
    {
        var running = _jobs.TryGetValue(operation.WorkspaceId, out var job) && job.Operation.OperationId == operation.OperationId;
        var progress = (running ? Volatile.Read(ref job!.Progress) : null) ?? operation.Progress;
        var files = BootstrapPortableReceipt.Expected(operation);
        var total = files.Sum(file => (long)file.SizeBytes);
        var completed = operation.State == "Committed";
        var error = _errors.TryGetValue(operation.WorkspaceId, out var failure) ? failure : operation.Error;
        return new(operation.OperationId, operation.WorkspaceId, operation.State, running,
            running && (operation.State is "Prepared" or "Copying" or "Verified" or "Cancelled" or "RecoveryRequired"),
            files.Length, completed ? files.Length : progress?.CompletedFiles ?? 0,
            total, completed ? total : progress?.CompletedBytes ?? 0,
            (long)((running ? DateTimeOffset.UtcNow : operation.UpdatedUtc) - operation.StartedUtc).TotalMilliseconds,
            operation.Metrics?.CopyMs, operation.Metrics?.VerifyMs, error, completed || progress is not null || !operation.CopyStarted);
    }
    internal void Cancel(BootstrapOperation operation)
    {
        if (operation.State is "Publishing" or "Committed" or "RollingBack" or "RolledBack" || !_jobs.TryGetValue(operation.WorkspaceId, out var job) || job.Operation.OperationId != operation.OperationId)
            throw new WorkspaceException("BOOTSTRAP_CANCEL_STATE", "Cancellation is only available before publication.", 409);
        try { job.Cancel.Cancel(); } catch (ObjectDisposedException) { throw new WorkspaceException("BOOTSTRAP_CANCEL_STATE", "Operation already finished.", 409); }
    }
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var job in _queue.Reader.ReadAllAsync(stoppingToken))
            {
                using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, job.Cancel.Token);
                try
                {
                    var result = publication.Recover(job.Plan, cancellation.Token, progress => Volatile.Write(ref job.Progress, progress));
                    logger.LogInformation("Bootstrap {OperationId} state {State}, files {Files}, bytes {Bytes}, copy {CopyMs} ms, verify {VerifyMs} ms",
                        result.OperationId, result.State, result.Metrics?.FilesWritten, result.Metrics?.BytesWritten, result.Metrics?.CopyMs, result.Metrics?.VerifyMs);
                }
                catch (Exception ex)
                {
                    _errors[job.Operation.WorkspaceId] = ex is WorkspaceException ? ex.Message : "Initialization interrupted. Inspect the saved operation and recover.";
                    logger.LogError(ex, "Bootstrap {OperationId} requires recovery", job.Operation.OperationId);
                }
                finally { Finish(job); }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
        finally
        {
            _queue.Writer.TryComplete();
            while (_queue.Reader.TryRead(out var job)) Finish(job); // durable intent remains recoverable
        }
    }
    private void Finish(Job job)
    {
        _jobs.TryRemove(job.Operation.WorkspaceId, out _);
        job.Cancel.Dispose();
        job.Lease.Dispose();
    }
}
