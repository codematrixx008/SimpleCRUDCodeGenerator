using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Data;

public sealed class DbConnectionFactory(IConfiguration configuration)
{
    public SqlConnection CreateConnection()
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException("Configure ConnectionStrings:DefaultConnection.");
        }

        return new SqlConnection(connectionString);
    }
}
