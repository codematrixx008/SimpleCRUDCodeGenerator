using System.Text;

namespace CodeGenerator.Api.CodeGeneration.Formatting;

// A structural source writer, not a formatter. AppendBlock is only for known
// structural fragments. Use AppendVerbatim for raw SQL/string literal content.
internal sealed class IndentedCodeBuilder(int indentSize = 4)
{
    private readonly StringBuilder text = new();
    private readonly int step = indentSize > 0 ? indentSize : throw new ArgumentOutOfRangeException(nameof(indentSize));
    private int depth;
    private bool lineStart = true;

    internal int Indentation => checked(depth * step);
    internal void Indent() => depth = checked(depth + 1);
    internal void Unindent()
    {
        if (depth == 0) throw new InvalidOperationException("Indentation underflow.");
        depth--;
    }

    internal IDisposable IndentScope()
    {
        var original = depth;
        Indent();
        return new Scope(this, original);
    }

    // Each nonempty structural line gets its indentation once, including
    // mid-line calls. Normalize structural line separators, not literal data.
    internal IndentedCodeBuilder Append(string value)
    {
        foreach (var ch in value.Replace("\r\n", "\n", StringComparison.Ordinal))
        {
            if (ch == '\n') { text.Append('\n'); lineStart = true; continue; }
            if (lineStart) { text.Append(' ', Indentation); lineStart = false; }
            text.Append(ch);
        }
        return this;
    }
    internal IndentedCodeBuilder AppendLine(string value = "") => Append(value).Append("\n");
    internal IndentedCodeBuilder BlankLine() => Append("\n");
    internal IndentedCodeBuilder AppendBlock(string structuralSource)
    {
        if (!lineStart) throw new InvalidOperationException("Structural block must start on a new line.");
        if (!string.IsNullOrEmpty(structuralSource)) AppendLine(CodeIndentation.Rebase(structuralSource, 0));
        return this;
    }
    internal IndentedCodeBuilder AppendVerbatim(string source)
    {
        text.Append(source);
        if (source.Length > 0) lineStart = source.EndsWith('\n');
        return this;
    }
    public override string ToString() => text.ToString();

    private sealed class Scope(IndentedCodeBuilder owner, int original) : IDisposable
    {
        private bool disposed;
        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            owner.depth = original;
        }
    }
}
