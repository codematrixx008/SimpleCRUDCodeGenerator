using System.Text.Json;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.Users;

internal static class ExtendedChecks
{
    public static async Task Run(string fixturePath,string root)
    {
        using var fixture=JsonDocument.Parse(await File.ReadAllTextAsync(fixturePath));var f=fixture.RootElement;
        var connection=f.GetProperty("connectionString").GetString()!;
        var builder=new SqlConnectionStringBuilder(connection);
        if(!Regex.IsMatch(builder.InitialCatalog,@"^PTSSelected_[a-f0-9]{32}$"))throw new Exception("Disposable fixture required.");
        await using var db=new SqlConnection(connection);await db.OpenAsync();
        var id=f.GetProperty("otherId").GetInt32();var code=f.GetProperty("otherCode").GetString()!;
        var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{{"ConnectionStrings:DefaultConnection",connection}}).Build();
        var repository=new UserSecurityRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(new SqlConnectionFactory(config)),lockout:Options.Create(new AuthLockoutOptions{FailedAttempts=2,Minutes=3}));
        var checks=new List<string>();void Check(bool passed,string name){if(!passed)throw new Exception(name);checks.Add(name);Console.WriteLine("PASS: "+name);}
        Check(new AuthLockoutOptions().IsValid()&&!new AuthLockoutOptions{FailedAttempts=1}.IsValid()&&!new AuthLockoutOptions{Minutes=1441}.IsValid(),"AUTH lockout options enforce safe startup bounds");
        await db.ExecuteAsync("UPDATE dbo.Users SET FailedLoginCount=0,LockedUntilUtc=NULL WHERE UserId=@id",new{id});
        await Task.WhenAll(repository.LoginFailed(code,default),repository.LoginFailed(code,default),repository.LoginFailed(code,default));
        var policy=await db.QuerySingleAsync<(int Count,int Seconds)>("SELECT FailedLoginCount,DATEDIFF(second,SYSUTCDATETIME(),LockedUntilUtc) FROM dbo.Users WHERE UserId=@id",new{id});
        Check(policy.Count==2&&policy.Seconds is >160 and <=180,"AUTH non-default 2 attempts/3 minutes holds under concurrent failures");
        Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserSignInEvents WHERE UserId=@id AND Outcome='Locked'",new{id})>0,"AUTH locked sign-in has a correlated distinct private outcome");
        await db.ExecuteAsync("UPDATE dbo.Users SET LockedUntilUtc=DATEADD(second,-1,SYSUTCDATETIME()) WHERE UserId=@id",new{id});
        await repository.LoginFailed(code,default);
        Check(await db.ExecuteScalarAsync<int>("SELECT FailedLoginCount FROM dbo.Users WHERE UserId=@id",new{id})==1,"AUTH expired lockout starts a new failure window");
        await db.ExecuteAsync("UPDATE dbo.Users SET FailedLoginCount=0,LockedUntilUtc=NULL WHERE UserId=@id",new{id});
        async Task<byte[]> Token(bool delivered=true){var hash=RandomNumberGenerator.GetBytes(32);var issue=await repository.IssueReset(id,id,hash,default);if(delivered)await repository.ResetDelivery(issue.Id,id,id,true,default);return hash;}
        var undelivered=await Token(false);Check(!await repository.ConsumeReset(undelivered,"unused",default),"AUTH undelivered reset token cannot be consumed");
        var superseded=await Token();var current=await Token();Check(!await repository.ConsumeReset(superseded,"unused",default),"AUTH superseded reset token cannot be consumed");
        await db.ExecuteAsync("UPDATE dbo.UserPasswordResets SET ExpiresUtc=DATEADD(second,-1,SYSUTCDATETIME()) WHERE TokenHash=@current",new{current});
        Check(!await repository.ConsumeReset(current,"unused",default),"AUTH expired reset token cannot be consumed");
        current=await Token();await db.ExecuteAsync("UPDATE dbo.UserPasswordResets SET RecipientEmail='different@example.invalid' WHERE TokenHash=@current",new{current});
        Check(!await repository.ConsumeReset(current,"unused",default),"AUTH recipient change invalidates delivered reset token");
        await db.ExecuteAsync("UPDATE dbo.UserPasswordResets SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL",new{id});
        var fresh="PTSSelected_"+Guid.NewGuid().ToString("N");await db.ExecuteAsync($"CREATE DATABASE [{fresh}]");
        var freshConnection=new SqlConnectionStringBuilder(connection){InitialCatalog=fresh}.ConnectionString;
        await using var freshDb=new SqlConnection(freshConnection);await freshDb.OpenAsync();
        var combined=await File.ReadAllTextAsync(Path.Combine(root,"database/Combined_Setup.sql"));
        foreach(var batch in Regex.Split(combined,@"^\s*GO\s*(?:--.*)?$",RegexOptions.Multiline|RegexOptions.IgnoreCase))if(!string.IsNullOrWhiteSpace(batch))await freshDb.ExecuteAsync(batch,commandTimeout:180);
        Check(await freshDb.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppSections")==41,"FILE complete fresh SQL installation reaches schema51 mappings");
        Check(await freshDb.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN(1030,1031,1032)")==3,"FILE fresh install registers all lifecycle grids");
        await File.WriteAllTextAsync(Path.Combine(Path.GetDirectoryName(fixturePath)!,"extended-sql-results.json"),JsonSerializer.Serialize(new{checks,passed=checks.Count},new JsonSerializerOptions{WriteIndented=true}));
    }
}
