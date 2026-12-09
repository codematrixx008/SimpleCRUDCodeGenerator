using Microsoft.Data.SqlClient;
namespace ptsOffice.Api.Infrastructure.Database;
public sealed class SqlConnectionFactory(IConfiguration config)
{
    public SqlConnection Create() => new(config.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("Missing DefaultConnection connection string"));
}
