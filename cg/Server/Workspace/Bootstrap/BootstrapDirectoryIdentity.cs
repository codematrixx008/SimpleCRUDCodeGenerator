using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

/// <summary>On the intended Windows host, bind publication to the directory's volume
/// and 128-bit file ID. An open guard denies directory deletion/rename during copying.
/// On other hosts retain the existing exact-inventory/no-overwrite checks.</summary>
internal static class BootstrapDirectoryIdentity
{
    internal sealed class Guard(SafeFileHandle handle, string identity) : IDisposable
    {
        internal string Identity { get; } = identity;
        public void Dispose() => handle.Dispose();
    }

    internal static Guard? Hold(string path, string? expected = null)
    {
        WorkspacePathValidator.CheckAncestors(path);
        if (!Directory.Exists(path)) throw Conflict("Directory is missing.");
        if (!OperatingSystem.IsWindows())
        {
            if (expected is not null) throw Conflict("Windows directory identity cannot be verified on this host.");
            return null;
        }
        // FILE_READ_ATTRIBUTES, FILE_SHARE_READ|FILE_SHARE_WRITE (no delete share),
        // OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS|FILE_FLAG_OPEN_REPARSE_POINT.
        var handle = CreateFileW(path, 0x80, 3, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
        if (handle.IsInvalid) { handle.Dispose(); throw Conflict("Cannot acquire the target directory identity guard."); }
        try
        {
            // FileIdInfo is FILE_INFO_BY_HANDLE_CLASS value 18.
            if (!GetFileInformationByHandleEx(handle, 18, out var id, (uint)Marshal.SizeOf<FileIdInfo>()))
                throw Conflict("Filesystem does not provide a stable directory identity.");
            var identity = $"{id.VolumeSerialNumber:x16}:{id.Low:x16}{id.High:x16}";
            WorkspacePathValidator.CheckAncestors(path);
            if (expected is not null && identity != expected) throw Conflict("Directory identity changed; preserve both locations.");
            return new Guard(handle, identity);
        }
        catch { handle.Dispose(); throw; }
    }

    internal static string? Capture(string path, string? expected = null)
    {
        using var guard = Hold(path, expected);
        return guard?.Identity;
    }

    internal static bool Valid(string? identity) => identity is null || identity.Length == 49 && identity[16] == ':' &&
        identity.Where((_, i) => i != 16).All(char.IsAsciiHexDigitLower);

    private static WorkspaceException Conflict(string message) => new("BOOTSTRAP_DIRECTORY_IDENTITY", message, 409);

    [StructLayout(LayoutKind.Sequential)]
    private struct FileIdInfo { internal ulong VolumeSerialNumber; internal ulong Low; internal ulong High; }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
    private static extern SafeFileHandle CreateFileW(string fileName, uint desiredAccess, uint shareMode, IntPtr securityAttributes,
        uint creationDisposition, uint flagsAndAttributes, IntPtr templateFile);
    [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetFileInformationByHandleEx(SafeFileHandle handle, int informationClass, out FileIdInfo info, uint bufferSize);
}
