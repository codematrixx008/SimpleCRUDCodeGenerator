using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.Users;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Employees;

public sealed class EmployeeAccountProvisioning(DbExecutor commands) : IEmployeeAccountProvisioning
{
    public async Task SynchronizeAsync(EmployeeDto? prior, EmployeeDto saved, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        if (prior is null)
        {
            var userId = await UserAccountWriter.CreateAsync(commands, saved.EmployeeCode, saved.FullName, saved.Email, true, saved.IsActive, ct);
            await commands.ExecuteAsync("UPDATE dbo.Employee SET UserId=@userId WHERE EmployeeId=@EmployeeId", new { userId, saved.EmployeeId }, ct);
        }
        else if (prior.IsActive != saved.IsActive || !StringComparer.Ordinal.Equals(prior.FullName, saved.FullName))
        {
            var userId = await commands.QuerySingleOrDefaultAsync<int?>("SELECT UserId FROM dbo.Employee WHERE EmployeeId=@EmployeeId", new { saved.EmployeeId }, ct);
            if (userId is int id)
                await UserAccountWriter.SynchronizeAsync(commands, id, saved.FullName, saved.IsActive, ct);
        }
        // Account email is intentionally independent after provisioning; unverified business edits cannot redirect recovery.
    }
}
