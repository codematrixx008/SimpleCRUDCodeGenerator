using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.AppChoices;

// Only the database-dependent translated-label write belongs here.
public sealed class AppChoiceTranslationRepository(DbExecutor commands)
    : IAppChoiceTranslationRepository
{
    // Write Operations

    public async Task<bool> Write(int id, string code, string? label, CancellationToken ct)
    {
        return await commands.ExecuteAsync<bool>(async token =>
        {
            var found = await commands.ExecuteScalarAsync<int>("""
                SELECT COUNT(1) FROM dbo.AppChoices WITH (UPDLOCK,HOLDLOCK) WHERE Id=@Id AND IsDeleted=0
                """, new
            {
                Id = id
            }, ct: ct);
            if (found == 0)
                return false;
            var parameters = new
            {
                Id = id,
                Language = code,
                Label = label
            };
            var sql = label is null ? "DELETE dbo.AppChoiceTranslations WHERE AppChoiceId=@Id AND LanguageCode=@Language" : """
                  UPDATE dbo.AppChoiceTranslations WITH (UPDLOCK,SERIALIZABLE)
                    SET DisplayLabel=@Label WHERE AppChoiceId=@Id AND LanguageCode=@Language;
                  IF @@ROWCOUNT=0 INSERT dbo.AppChoiceTranslations(AppChoiceId,LanguageCode,DisplayLabel) VALUES(@Id,@Language,@Label);
                  """;
            await commands.ExecuteAsync(sql, parameters, ct: ct);
            return true;
        }, ct);
    }

}
