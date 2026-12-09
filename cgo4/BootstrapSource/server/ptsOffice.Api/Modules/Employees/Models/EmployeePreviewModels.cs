namespace ptsOffice.Api.Modules.Employees;

public sealed record PreviewField(string Key, string Label, string Value, string Format = "text");
public sealed record PreviewSection(string Key, string Kind, string Title, PreviewField[] Fields);
public sealed record RecordPreviewDocument(int Version, string Module, string RecordId,
    string View, string Title, string Subtitle, string DataMode, PreviewSection[] Sections);
public sealed record RecordPreviewProblem(int Status, string Title, string Detail, string Code, string TraceId);

public sealed record EmployeePreviewRow(string Name, string? Company, string? Advisor);
