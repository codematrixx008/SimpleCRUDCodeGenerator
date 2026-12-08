using System.Diagnostics;
using System.Runtime.CompilerServices;

namespace ptsOffice.Api.Services.Logging;

// Weak keys avoid retaining exceptions after their operation has completed.
internal sealed class ExceptionOrigins
{
    private sealed class State
    {
        internal FailureOrigin? Origin;
        internal bool Emitted;
    }
    private readonly ConditionalWeakTable<Exception, State> states = new();
    private readonly object gate = new();

    internal void Capture(Exception exception, string cls, string method, string? context)
    {
        lock (gate)
        {
            var state = states.GetValue(exception, static _ => new State());
            state.Origin ??= new FailureOrigin(cls, method, context);
        }
    }

    internal bool Claim(Exception exception, out FailureOrigin? origin)
    {
        lock (gate)
        {
            var chain = new List<State>();
            for (Exception? current = exception; current is not null; current = current.InnerException)
                chain.Add(states.GetValue(current, static _ => new State()));
            origin = chain.AsEnumerable().Reverse().Select(s => s.Origin).FirstOrDefault(o => o is not null);
            if (chain.Any(s => s.Emitted)) return false;
            foreach (var state in chain) state.Emitted = true;
            return true;
        }
    }

    internal static FailureOrigin? FromStack(Exception exception)
    {
        var chain = new List<Exception>();
        for (Exception? current = exception; current is not null; current = current.InnerException) chain.Add(current);
        foreach (var current in chain.AsEnumerable().Reverse())
        {
            foreach (var frame in new StackTrace(current, false).GetFrames() ?? [])
            {
                var method = frame.GetMethod();
                var type = method?.DeclaringType;
                if (type is null || type.Assembly != typeof(UtilLog).Assembly) continue;
                var name = method!.Name;
                if (name == "MoveNext" && type.DeclaringType is { } owner && type.Name.StartsWith('<'))
                {
                    var end = type.Name.IndexOf('>');
                    if (end <= 1) continue;
                    name = type.Name[1..end];
                    type = owner;
                }
                if (type.Namespace?.StartsWith("ptsOffice.Api.Services.Logging", StringComparison.Ordinal) == true ||
                    type.Name is "ApiExceptionHandler" or "ApiRequestLoggingMiddleware" || name.StartsWith('<')) continue;
                return new FailureOrigin(type.Name, name, null);
            }
        }
        return null;
    }
}

internal sealed record FailureOrigin(string ClassName, string MethodName, string? Context);
