using ptsOffice.Api.Services.Email;

namespace ptsOffice.Api.Configuration;

internal static class LegacyActivationEmailSettings
{
    internal static void ApplyToGeneral(EmailOptions options, IConfiguration configuration)
    {
        var legacy = configuration.GetSection("ActivationEmail");
        if (!legacy.Exists())
            return;

        if (!options.Profiles.TryGetValue("General", out var general))
        {
            general = new EmailProfileOptions();
            options.Profiles.Add("General", general);
        }

        general.SenderAddress ??= legacy["Sender"];
        if (general.Smtp.Host is not null)
            return;

        general.PickupDirectory ??= legacy["PickupDirectory"];
        general.Smtp.Host = legacy["Host"];
        general.Smtp.Port ??= legacy.GetValue<int?>("Port");
        if (general.Smtp.Username is null && general.Smtp.Password is null)
        {
            general.Smtp.Username = legacy["Username"];
            general.Smtp.Password = legacy["Password"];
        }
    }
}
