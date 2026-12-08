namespace ptsOffice.Api.Infrastructure.Files;
/// <summary>Cooperative same/cross-process exclusion for this application's storage-key lifecycle.</summary>
internal sealed class FileStorageLease:IDisposable
{
    private FileStream? stream;
    private FileStorageLease(FileStream stream)=>this.stream=stream;
    public static FileStorageLease? TryAcquire(string root,string key)
    {
        if(!Guid.TryParseExact(key,"N",out _))return null;
        var directory=Path.Combine(root,".leases");
        if(Directory.Exists(directory)&&(File.GetAttributes(directory)&FileAttributes.ReparsePoint)!=0)throw new IOException("Unsafe lease directory.");
        Directory.CreateDirectory(directory);
        var path=Path.Combine(directory,key+".lease");
        if(File.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("Unsafe lease file.");
        try{return new FileStorageLease(new FileStream(path,FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None));}
        catch(IOException){return null;}
    }
    public void Dispose()=>Interlocked.Exchange(ref stream,null)?.Dispose();
}
