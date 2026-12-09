using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ptsOffice.Api.Infrastructure.Http.Validation;

/// <summary>
/// Opt-in resource filter for fixed, object-valued Create requests. Runs ahead
/// of MVC model binding and restores the input stream for the JSON formatter.
/// Intentionally NOT registered globally, especially not for PATCH where
/// existing rowVersion/not-found error precedence must remain unchanged.
/// Attach to an endpoint only after baseline-vs-candidate HTTP parity passes.
/// </summary>
[AttributeUsage(AttributeTargets.Method, AllowMultiple = false, Inherited = true)]
public sealed class StrictFixedJsonBodyAttribute : Attribute, IAsyncResourceFilter
{
    private readonly string[] _allowedFields;

    public StrictFixedJsonBodyAttribute(params string[] allowedFields)
    {
        _allowedFields = allowedFields ?? throw new ArgumentNullException(nameof(allowedFields));
    }

    /// <summary>Request payload cap for opted-in actions, in bytes (default 256 KiB).</summary>
    public int MaxRequestBytes { get; set; } = 256 * 1024;

    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        var request = context.HttpContext.Request;
        if (request.ContentType is null ||
            !request.ContentType.StartsWith("application/json", StringComparison.OrdinalIgnoreCase))
        {
            // Preserve MVC's existing handling of absent/unsupported media types.
            await next();
            return;
        }

        if (MaxRequestBytes <= 0 || MaxRequestBytes == int.MaxValue)
            throw new InvalidOperationException("Strict JSON byte limit must be positive.");
        if (request.ContentLength is > 0 && request.ContentLength > MaxRequestBytes)
            throw new ApiProblem(413, "Request body too large.");

        // A bounded buffering stream is necessary because the MVC input
        // formatter must see exactly the same bytes after this resource filter.
        request.EnableBuffering(bufferThreshold: Math.Min(32 * 1024, MaxRequestBytes), bufferLimit: MaxRequestBytes + 1);
        try
        {
            using var buffer = new MemoryStream();
            var chunk = new byte[8192];
            while (true)
            {
                var nextReadSize = (int)Math.Min(chunk.Length, MaxRequestBytes - buffer.Length + 1);
                var count = await request.Body.ReadAsync(chunk.AsMemory(0, nextReadSize), context.HttpContext.RequestAborted);
                if (count == 0) break;
                if (buffer.Length + count > MaxRequestBytes)
                    throw new ApiProblem(413, "Request body too large.");
                buffer.Write(chunk, 0, count);
            }
            buffer.Position = 0;
            using var json = JsonDocument.Parse(buffer);
            var issue = FixedJsonStructureValidator.Inspect(json.RootElement, _allowedFields);
            if (issue is not null)
            {
                var errors = issue.Field is null ? null :
                    new Dictionary<string, string>(StringComparer.Ordinal) { [issue.Field] = issue.Message };
                throw new ApiProblem(issue.Status, issue.Message, errors);
            }
        }
        catch (JsonException)
        {
            throw new ApiProblem(400, "Invalid JSON request body.");
        }
        finally
        {
            // Do this even if the resource filter rejects a request.
            if (request.Body.CanSeek) request.Body.Position = 0;
        }
        await next();
    }
}
