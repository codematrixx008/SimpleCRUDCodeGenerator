using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
namespace ptsOffice.Api.Infrastructure.Files;
public sealed class FileAssetCleanupWorker(IServiceScopeFactory scopes,IOptions<FileCleanupOptions> settings,IUtilLog log):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var cursor=new FileCleanupCursor();
        while(!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope=scopes.CreateScope();
                var result=await scope.ServiceProvider.GetRequiredService<FileAssetCleanupService>().Run(stoppingToken,cursor);
                if(result.Blocked||result.Failed>0)await log.WarningAsync(nameof(FileAssetCleanupWorker),"Reconcile","File reconciliation requires attention; see the safe run summary.");
            }
            catch(OperationCanceledException)when(stoppingToken.IsCancellationRequested){break;}
            catch{cursor.Dispose();await log.WarningAsync(nameof(FileAssetCleanupWorker),"Reconcile","File reconciliation could not complete.");}
            try{await Task.Delay(TimeSpan.FromMinutes(settings.Value.IntervalMinutes),stoppingToken);}
            catch(OperationCanceledException)when(stoppingToken.IsCancellationRequested){break;}
        }
    }
}
