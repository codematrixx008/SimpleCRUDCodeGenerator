using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using ptsOffice.Api.Infrastructure.Http;
using static ptsOffice.Api.Modules.Exports.ExportText;

namespace ptsOffice.Api.Modules.Exports;

internal static partial class XlsxExportWriter
{
    private const string Spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string Relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

    internal static async Task Write(string path, IReadOnlyList<ExportColumn> columns,
        IAsyncEnumerable<object[]> rows, CancellationToken ct)
    {
        using var output = File.Create(path);
        using var workbook = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true);
        AddWorkbookParts(workbook);

        using var part = workbook.CreateEntry("xl/worksheets/sheet1.xml").Open();
        using var xml = XmlWriter.Create(part, new XmlWriterSettings { Encoding = new UTF8Encoding(false) });
        xml.WriteStartDocument();
        xml.WriteStartElement("worksheet", Spreadsheet);
        xml.WriteStartElement("sheetData", Spreadsheet);
        xml.WriteStartElement("row", Spreadsheet);
        foreach (var column in columns)
            TextCell(xml, column.Header);
        xml.WriteEndElement();

        await foreach (var row in rows.WithCancellation(ct))
        {
            xml.WriteStartElement("row", Spreadsheet);
            for (var index = 0; index < columns.Count; index++)
                WriteCell(xml, columns[index], row[index]);
            xml.WriteEndElement();
        }

        xml.WriteEndElement();
        xml.WriteEndElement();
        xml.WriteEndDocument();
    }

    private static void WriteCell(XmlWriter xml, ExportColumn column, object value)
    {
        switch (value)
        {
            case DBNull:
                xml.WriteStartElement("c", Spreadsheet);
                xml.WriteEndElement();
                return;
            case bool flag:
                ValueCell(xml, flag ? "1" : "0", type: "b");
                return;
            case DateTime date when date >= new DateTime(1900, 3, 1):
                var style = column.DataType == "date" ? "1" : "2";
                ValueCell(xml, date.ToOADate().ToString("G15", Invariant), style: style);
                return;
            case TimeSpan time when time >= TimeSpan.Zero && time < TimeSpan.FromDays(1):
                ValueCell(xml, time.TotalDays.ToString("G15", Invariant), style: "3");
                return;
            case byte or short or int or long or decimal when column.DataType != "text":
                var numeric = Format(value, column);
                var significant = string.Concat(numeric.Where(char.IsAsciiDigit)).TrimStart('0').TrimEnd('0');
                if (significant.Length <= 15)
                    ValueCell(xml, numeric);
                else
                    TextCell(xml, numeric);
                return;
            case double number when double.IsFinite(number) && column.DataType != "text":
                ValueCell(xml, number.ToString("G15", Invariant));
                return;
            case float number when float.IsFinite(number) && column.DataType != "text":
                ValueCell(xml, number.ToString("G9", Invariant));
                return;
            default:
                TextCell(xml, Format(value, column));
                return;
        }
    }

    private static void ValueCell(XmlWriter xml, string value, string? type = null, string? style = null)
    {
        xml.WriteStartElement("c", Spreadsheet);
        if (type is not null)
            xml.WriteAttributeString("t", type);
        if (style is not null)
            xml.WriteAttributeString("s", style);
        xml.WriteElementString("v", Spreadsheet, value);
        xml.WriteEndElement();
    }

    private static void TextCell(XmlWriter xml, string value)
    {
        if (value.Length > 32767)
            throw new ApiProblem(422, "An exported value exceeds the Excel cell text limit.", code: "EXPORT_CELL_LIMIT");

        xml.WriteStartElement("c", Spreadsheet);
        xml.WriteAttributeString("t", "inlineStr");
        xml.WriteStartElement("is", Spreadsheet);
        xml.WriteStartElement("t", Spreadsheet);
        xml.WriteAttributeString("xml", "space", null, "preserve");
        xml.WriteString(EscapeExcelText(value));
        xml.WriteEndElement();
        xml.WriteEndElement();
        xml.WriteEndElement();
    }

    private static string EscapeExcelText(string value)
    {
        var text = new StringBuilder(value.Length);
        foreach (var rune in ExcelEscape().Replace(value, match => "_x005F_" + match.Value[1..]).EnumerateRunes())
        {
            if (rune.Value == '\r' || (rune.IsBmp && !XmlConvert.IsXmlChar((char)rune.Value)))
                text.Append($"_x{rune.Value:X4}_");
            else
                text.Append(rune.ToString());
        }
        return text.ToString();
    }

    [GeneratedRegex("_x[0-9A-Fa-f]{4}_")]
    private static partial Regex ExcelEscape();

    private static void AddWorkbookParts(ZipArchive workbook)
    {
        AddPart(workbook, "[Content_Types].xml", """
            <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
              <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
              <Default Extension="xml" ContentType="application/xml"/>
              <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
              <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
              <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
            </Types>
            """);
        AddPart(workbook, "_rels/.rels", $"""
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
              <Relationship Id="rId1" Type="{Relationships}/officeDocument" Target="xl/workbook.xml"/>
            </Relationships>
            """);
        AddPart(workbook, "xl/workbook.xml", $"""
            <workbook xmlns="{Spreadsheet}" xmlns:r="{Relationships}">
              <sheets><sheet name="Records" sheetId="1" r:id="rId1"/></sheets>
            </workbook>
            """);
        AddPart(workbook, "xl/_rels/workbook.xml.rels", $"""
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
              <Relationship Id="rId1" Type="{Relationships}/worksheet" Target="worksheets/sheet1.xml"/>
              <Relationship Id="rId2" Type="{Relationships}/styles" Target="styles.xml"/>
            </Relationships>
            """);
        AddPart(workbook, "xl/styles.xml", $"""
            <styleSheet xmlns="{Spreadsheet}">
              <numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss.000"/></numFmts>
              <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
              <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
              <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
              <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
              <cellXfs count="4">
                <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
                <xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
                <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
                <xf numFmtId="21" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
              </cellXfs>
              <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
            </styleSheet>
            """);
    }

    private static void AddPart(ZipArchive workbook, string name, string content)
    {
        using var writer = new StreamWriter(workbook.CreateEntry(name).Open(), new UTF8Encoding(false));
        writer.Write(content);
    }
}
