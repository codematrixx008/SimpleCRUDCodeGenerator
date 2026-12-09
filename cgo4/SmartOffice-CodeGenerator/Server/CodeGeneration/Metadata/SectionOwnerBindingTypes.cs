namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Existing supported storage contracts, independent of business identity.
public static class SectionOwnerBindingTypes
{
    public static bool IsCompatible(string? parent, string? related, bool discriminator, bool specialized) =>
        string.Equals(parent, "int", StringComparison.OrdinalIgnoreCase) &&
        (string.Equals(related, "int", StringComparison.OrdinalIgnoreCase) ||
         (discriminator && specialized && string.Equals(related, "nvarchar", StringComparison.OrdinalIgnoreCase)));
}
