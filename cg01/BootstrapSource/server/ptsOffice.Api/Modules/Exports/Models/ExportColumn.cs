namespace ptsOffice.Api.Modules.Exports;

/// <summary>Provider-independent output column selected by the registered GridId export.</summary>
public sealed record ExportColumn(int Id, string Header, string DataType);
