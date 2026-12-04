namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Application-owned SQL fragments for optional business audience selectors.
/// Only trusted server source may supply these clauses; never request data or configuration SQL.</summary>
public sealed record NotificationAudienceRules(
    string AccountJoin = "",
    string AccountEligibility = "1=1",
    string DelegatedRecipient = "1=0",
    string DelegatedSender = "1=0",
    string BusinessPreview = "1=0",
    IReadOnlyDictionary<string, string>? BusinessSelectors = null)
{
    public bool HasBusinessSelectors => BusinessSelectors is { Count: > 0 };
}
