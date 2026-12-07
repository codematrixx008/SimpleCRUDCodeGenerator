namespace CodeGenerator.Api.Generation.Models;

public sealed record RegistrationTemplateModel(string Imports, string Statements, string Actions = "");
