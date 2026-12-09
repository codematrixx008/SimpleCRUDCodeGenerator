using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Shared.Application.ReferenceValidation;

public enum LocationHierarchyFailure { None, State, City }

/// <summary>
/// Employee reference relationship only: accepts already merged effective PATCH values.
/// Does not impose IsActive/IsDeleted/country existence rules on master data and does
/// not parse request JSON. State is checked before City to preserve 422 precedence.
/// </summary>
public sealed class LocationHierarchyValidator
{
    public async Task<LocationHierarchyFailure> CheckAsync(DbExecutionScope db,
        int? countryId, int? stateId, int? cityId)
    {
        if (stateId is not null && (countryId is null ||
            await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.State WHERE Id=@State AND CountryId=@Country",
                new { State = stateId, Country = countryId }) == 0))
            return LocationHierarchyFailure.State;

        if (cityId is not null && (stateId is null ||
            await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.City WHERE Id=@City AND StateId=@State",
                new { City = cityId, State = stateId }) == 0))
            return LocationHierarchyFailure.City;

        return LocationHierarchyFailure.None;
    }
}
