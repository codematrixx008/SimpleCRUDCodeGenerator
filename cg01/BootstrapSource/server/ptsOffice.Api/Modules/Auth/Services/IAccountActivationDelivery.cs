namespace ptsOffice.Api.Modules.Auth;

/// <summary>Existing activation-mail delivery adapter; never runs inside an account SQL transaction.</summary>
public interface IAccountActivationDelivery
{
    Task<bool> SendForUser(int userId, CancellationToken ct);
}
