using System.Security.Cryptography;
using System.Text.Json;

namespace ptsOffice.Api.Modules.Notifications;

public sealed record CriticalRule(int Priority, byte MaxPostpones, bool Allow15, bool Allow60);

public sealed class NotificationPolicy
{
    public string Version
    {
        get;
    }
    public byte[] Fingerprint
    {
        get;
    }
    private readonly IReadOnlyDictionary<string, CriticalRule> rules;

    public NotificationPolicy(IConfiguration configuration)
    {
        var section = configuration.GetSection("Notifications:CriticalPolicy");
        Version = section["Version"] ?? "v1";
        if (Version.Length is < 1 or > 24 || !Version.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' or '_'))
            throw new InvalidOperationException("Notifications:CriticalPolicy:Version is invalid.");

        var configured = new Dictionary<string, CriticalRule>(StringComparer.Ordinal);
        for (var level = 1; level <= 3; level++)
        {
            var severity = $"CriticalL{level}";
            var entry = section.GetSection(severity);
            configured.Add(severity, new CriticalRule(
                entry.GetValue("Priority", level), entry.GetValue<byte>("MaxPostpones", 3),
                entry.GetValue("Allow15", true), entry.GetValue("Allow60", true)));
        }
        if (Version == "v1" && Enumerable.Range(1, 3).Any(level =>
                configured[$"CriticalL{level}"] != new CriticalRule(level, 3, true, true)))
            throw new InvalidOperationException("A custom critical notification policy requires a new Version.");
        if (configured.Values.Select(value => value.Priority).Distinct().Count() != 3 ||
            configured.Values.Any(value => value.Priority is < 1 or > 100 || value.MaxPostpones > 10 ||
                (value.MaxPostpones > 0 && !value.Allow15 && !value.Allow60)))
            throw new InvalidOperationException("Critical notification priorities and postpone limits are invalid.");
        rules = configured;
        Fingerprint = SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            configured.OrderBy(entry => entry.Key, StringComparer.Ordinal).ToArray()));
    }

    public CriticalRule Rule(string severity) => rules.TryGetValue(severity, out var rule)
        ? rule : new CriticalRule(0, 0, false, false);
}
