using System.Globalization;
using System.Text.Json;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;
public sealed class RelatedListRepository(DbExecutor commands, SqlConnectionFactory connections, IUtilLog? appLog = null) : IRelatedListRepository
{
    // Read Operations

    public async Task<object> List(RelatedRecordDefinition spec, RelatedListQuery query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedListRepository), nameof(List));
        try
        {
            if (query.Page < 0 || query.PageSize is < 1 or > 250)
                throw new ApiProblem(400, "Invalid page or pageSize");
            var(source, where, filter, args) = BuildQuery(spec, query);
            var order = filter.Order(query.Sort, spec.Key);
            var offset = (long)query.Page * query.PageSize;
            args.Add("Offset", offset);
            args.Add("PageSize", query.PageSize);
            var sql = $"{source} SELECT COUNT_BIG(*) FROM rows q WHERE {where}; " + $"{source} SELECT q.* FROM rows q WHERE {where} ORDER BY {order} OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;";
            await using var db = connections.Create();
            using var result = await db.QueryMultipleAsync(new CommandDefinition(sql, args, cancellationToken: ct));
            var count = await result.ReadSingleAsync<long>();
            var rows = (await result.ReadAsync()).Cast<IDictionary<string, object?>>().ToList();
            return MethodLogScope.Result<object>(_methodLog, new { rows, totalCount = count, hasMore = offset + query.PageSize < count });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> Distinct(RelatedRecordDefinition spec, RelatedListQuery query, string columnId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedListRepository), nameof(Distinct));
        try
        {
            var(source, where, filter, args) = BuildQuery(spec, query);
            var value = filter.TextValue(columnId);
            var values = (await commands.QueryAsync<string>($"{source} SELECT DISTINCT ({value}) COLLATE Latin1_General_100_BIN2 FROM rows q WHERE {where}", args, ct: ct)).Order(StringComparer.Ordinal).ToList();
            return MethodLogScope.Result<object>(_methodLog, new { values = values.Take(500), totalDistinct = values.Count, truncated = values.Count > 500 });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> Export(RelatedRecordDefinition spec, RelatedExportRequest request, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedListRepository), nameof(Export));
        try
        {
            if (request.Format != "csv")
                throw new ApiProblem(400, "CSV only");
            var query = request.ToQuery();
            var(source, where, filter, args) = BuildQuery(spec, query);
            var names = request.ColumnIds is { Length: > 0 } ? request.ColumnIds : Columns(spec).Keys.ToArray();
            if (names.Length > 100 || names.Distinct(StringComparer.Ordinal).Count() != names.Length)
                throw new ApiProblem(400, "Invalid export columns");
            var projection = string.Join(", ", names.Select(filter.Column));
            var key = filter.Column(spec.Key);
            if (request.SelectedIds is not null)
            {
                args.Add("SelectedIds", JsonSerializer.Serialize(request.SelectedIds));
                where += $" AND {key} IN (SELECT TRY_CONVERT(int,value) FROM OPENJSON(@SelectedIds))";
            }

            var order = filter.Order(query.Sort, spec.Key);
            await using var db = connections.Create();
            var rows = await db.QueryAsync(new CommandDefinition($"{source} SELECT TOP (50001) {projection} FROM rows q WHERE {where} ORDER BY {order}", args, commandTimeout: 120, cancellationToken: ct));
            var result = rows.Cast<IDictionary<string, object?>>().ToList();
            if (result.Count > 50000)
                throw new ApiProblem(422, "Narrow the filter to export at most 50000 records");
            var content = "\uFEFF" + string.Join("\r\n", new[] { string.Join(",", names.Select(Csv)) }.Concat(result.Select(row => string.Join(",", names.Select(name => Csv(row[name]))))));
            return MethodLogScope.Result<object>(_methodLog, new { content, mimeType = "text/csv;charset=utf-8", fileName = spec.Table.ToLowerInvariant() + ".csv" });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private static (string Source, string Where, RelatedFilterCompiler Filter, DynamicParameters Args) BuildQuery(RelatedRecordDefinition spec, RelatedListQuery query)
    {
        var address = spec.OwnerFields.Length == 2;
        var projection = spec.Projection("t");
        var from = spec.TableName + " t";
        if (address)
        {
            projection += ", et.entityTypeName AS entityTypeName";
            from += " JOIN dbo.EntityTypes et ON et.entityTypeId = t.entityTypeId" +
                " JOIN dbo.RelatedEntityOwners o ON o.EntityTypeId=t.entityTypeId AND o.EntityId=t.entityId AND o.AddressDirectory=1";
        }

        var source = $"WITH rows AS (SELECT {projection} FROM {from} WHERE t.isDeleted = 0)";
        var args = new DynamicParameters();
        var columns = Columns(spec);
        var filter = new RelatedFilterCompiler(columns, args);
        var predicates = new List<string>
        {
            filter.Filters(query.Filters)
        };
        if (address)
        {
            if (query.EmployeeId is not null || query.EntityTypeId.HasValue != (query.EntityId is not null) || query.EntityTypeId is <= 0 || query.EntityId is { Length: > 64 } || query.EntityId is not null && string.IsNullOrWhiteSpace(query.EntityId))
                throw new ApiProblem(400, "Specify both entityTypeId and entityId for Address owner scope");
            if (query.EntityTypeId.HasValue)
            {
                args.Add("EntityTypeId", query.EntityTypeId);
                args.Add("EntityId", query.EntityId);
                predicates.Add("q.entityTypeId = @EntityTypeId AND q.entityId = @EntityId");
            }
        }
        else
        {
            if (query.EntityTypeId.HasValue || query.EntityId is not null || query.EmployeeId is <= 0)
                throw new ApiProblem(400, "Invalid Phone Employee scope");
            if (query.EmployeeId.HasValue)
            {
                args.Add("EmployeeId", query.EmployeeId);
                predicates.Add("q.employeeId = @EmployeeId");
            }
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            if (query.Search.Length > 500)
                throw new ApiProblem(400, "Search too long");
            args.Add("Search", "%" + RelatedFilterCompiler.EscapeLike(query.Search.Trim()) + "%");
            predicates.Add("(" + string.Join(" OR ", columns.Keys.Select(name => $"({filter.TextValue(name)}) COLLATE Latin1_General_100_CI_AS_SC LIKE @Search ESCAPE '~'")) + ")");
        }

        return (source, string.Join(" AND ", predicates), filter, args);
    }

    private static Dictionary<string, JsonValueKind> Columns(RelatedRecordDefinition spec)
    {
        var columns = new Dictionary<string, JsonValueKind>(StringComparer.Ordinal)
        {
            [spec.Key] = JsonValueKind.Number
        };
        foreach (var field in spec.Fields)
            columns.Add(field.Name, field.Kind);
        if (spec.OwnerFields.Length == 2)
            columns.Add("entityTypeName", JsonValueKind.String);
        return columns;
    }

    private static string Csv(object? value)
    {
        var text = value switch
        {
            bool flag => flag ? "true" : "false",
            null => "",
            _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? "",
        };
        var trimmed = text.TrimStart();
        if (trimmed.Length > 0 && "=+-@".Contains(trimmed[0]) || text.StartsWith('\t') || text.StartsWith('\r'))
            text = "'" + text;
        return "\"" + text.Replace("\"", "\"\"") + "\"";
    }
}
