using System.Diagnostics;
using System.Reflection;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Services.Logging;

internal sealed class HostChecks : IObserver<DiagnosticListener>, IObserver<KeyValuePair<string, object?>>, IDisposable
{
    private IDisposable? events;
    private ServiceDescriptor[] descriptors = [];
    private int checks;
    private bool completed;
    private const string StopMarker = "AR02_DI_STOP_BEFORE_HOST_START";

    internal static async Task Run(string root)
    {
        Environment.SetEnvironmentVariable("ASPNETCORE_ENVIRONMENT", "Development");
        Environment.SetEnvironmentVariable("DOTNET_ENVIRONMENT", "Development");
        Directory.SetCurrentDirectory(Path.Combine(root, "server/ptsOffice.Api"));
        using var observer = new HostChecks();
        using var subscription = DiagnosticListener.AllListeners.Subscribe(observer);
        try
        {
            var result = typeof(DbExecutor).Assembly.EntryPoint!.Invoke(null, [Array.Empty<string>()]);
            if (result is Task task) await task;
        }
        catch (Exception error) when (observer.completed && error.ToString().Contains(StopMarker, StringComparison.Ordinal))
        {
            Console.WriteLine($"PASS: {observer.checks} actual-host DI assertions. Host workers were constructed, not started.");
            return;
        }
        throw new InvalidOperationException("Expected diagnostic stop missing.");
    }

    public void OnNext(DiagnosticListener listener)
    {
        if (listener.Name == "Microsoft.Extensions.Hosting") events = listener.Subscribe(this);
    }

    public void OnNext(KeyValuePair<string, object?> value)
    {
        if (value.Key == "HostBuilding" && value.Value is IHostBuilder builder)
        {
            builder.UseDefaultServiceProvider(options => { options.ValidateScopes = true; options.ValidateOnBuild = true; });
            builder.ConfigureServices((_, services) => descriptors = services.ToArray());
        }
        if (value.Key != "HostBuilt" || value.Value is not IHost host) return;
        using var first = host.Services.CreateScope();
        using var second = host.Services.CreateScope();
        var executor = first.ServiceProvider.GetRequiredService<DbExecutor>();
        Check(ReferenceEquals(executor, first.ServiceProvider.GetRequiredService<IWriteExecutor>()), "scoped executor alias shares one instance");
        Check(!ReferenceEquals(executor, second.ServiceProvider.GetRequiredService<DbExecutor>()), "separate scope has separate executor");
        var assembly = typeof(DbExecutor).Assembly;
        var application = descriptors.Where(d => !d.IsKeyedService && (d.ServiceType.Assembly == assembly || d.ImplementationType?.Assembly == assembly)).ToArray();
        Check(application.Length > 50, "actual production registration inventory");
        foreach (var descriptor in application)
        {
            var instance = first.ServiceProvider.GetRequiredService(descriptor.ServiceType);
            Check(instance is not null, "resolve " + descriptor.ServiceType.Name);
            foreach (var field in instance!.GetType().GetFields(BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public).Where(f => f.FieldType == typeof(DbExecutor)))
                Check(ReferenceEquals(executor, field.GetValue(instance)), instance.GetType().Name + " shares executor");
            if (descriptor.Lifetime == ServiceLifetime.Singleton)
                Check(ReferenceEquals(instance, second.ServiceProvider.GetRequiredService(descriptor.ServiceType)), "singleton without captive scope: " + descriptor.ServiceType.Name);
        }
        foreach (var worker in host.Services.GetServices<IHostedService>()) Check(worker is not null, "construct worker: " + worker!.GetType().Name);
        foreach (var type in assembly.GetTypes().Where(t => !t.IsAbstract && typeof(Microsoft.AspNetCore.Mvc.ControllerBase).IsAssignableFrom(t)))
            Check(ActivatorUtilities.CreateInstance(first.ServiceProvider, type) is not null, "construct controller: " + type.Name);
        if (Environment.GetEnvironmentVariable("PTS_AR02_WORKER_TEST") == "1") RunWorkerCheck(host.Services).GetAwaiter().GetResult();
        completed = true;
        throw new InvalidOperationException(StopMarker);
    }

    private void Check(bool ok, string label)
    {
        if (!ok) throw new InvalidOperationException("FAIL: " + label);
        checks++;
        Console.WriteLine("PASS: " + label);
    }

    private async Task RunWorkerCheck(IServiceProvider services)
    {
        var factory = new RecordingScopeFactory(services.GetRequiredService<IServiceScopeFactory>());
        using var worker = new ptsOffice.Api.Modules.Auth.AccountRecoveryWorker(factory, services.GetRequiredService<IUtilLog>());
        await worker.StartAsync(default);
        await Task.Delay(4500);
        await worker.StopAsync(default);
        Check(factory.Executors.Count >= 2, "actual background worker creates scopes on multiple SQL polling operations");
        Check(factory.Executors.Distinct(ReferenceEqualityComparer.Instance).Count() == factory.Executors.Count, "background operations receive distinct scoped executors");
        Check(factory.Disposed == factory.Executors.Count, "background operation scopes are disposed");
    }

    private sealed class RecordingScopeFactory(IServiceScopeFactory inner) : IServiceScopeFactory
    {
        internal List<DbExecutor> Executors { get; } = [];
        internal int Disposed;
        public IServiceScope CreateScope()
        {
            var scope = inner.CreateScope();
            Executors.Add(scope.ServiceProvider.GetRequiredService<DbExecutor>());
            return new RecordingScope(scope, this);
        }
    }
    private sealed class RecordingScope(IServiceScope inner, RecordingScopeFactory owner) : IServiceScope
    {
        public IServiceProvider ServiceProvider => inner.ServiceProvider;
        public void Dispose() { inner.Dispose(); owner.Disposed++; }
    }

    public void OnCompleted() { }
    public void OnError(Exception error) => throw error;
    public void Dispose() => events?.Dispose();
}
