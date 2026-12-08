namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Publishing and recipient-management operations used by the HTTP adapter.</summary>
public interface INotificationPublishingOperations
{
    Task<long> Publish(NotificationPublish input, string operatorName, CancellationToken ct, int? senderUserId = null, DelegatedNotificationScope? delegated = null);

    Task<(IReadOnlyList<NotificationAudienceOption> Items, int TotalCount)> AudienceOptions(
        string kind, string search, int page, int pageSize, int? resolveId, DelegatedNotificationScope? delegated, CancellationToken ct);

    Task<IReadOnlyList<NotificationAudienceAccount>> PreviewAudience(int[]? userIds, int[]? departmentIds,
        int[]? roleIds, int[]? managerEmployeeIds, bool allActive, CancellationToken ct);

    Task<IReadOnlyList<NotificationPublishedRow>> ListPublished(int? senderUserId, long? before, CancellationToken ct);

    Task<NotificationPublishedDetail?> PublishedDetail(long id, int? senderUserId, CancellationToken ct);

    Task<IReadOnlyList<NotificationRecipientProgress>> Recipients(long notificationId, int afterUserId, CancellationToken ct, int? senderUserId = null);

    Task<bool> Release(long notificationId, int recipientUserId, int actorUserId, string reason, CancellationToken ct);

    Task<IReadOnlyList<WorkspaceNotificationPolicy>> WorkspacePolicies(CancellationToken ct);

    Task<WorkspaceNotificationPolicy> SaveWorkspacePolicy(WorkspaceNotificationPolicy input, int actorUserId, CancellationToken ct);

    Task<IReadOnlyList<NotificationDraftSummary>> ListDrafts(int userId, CancellationToken ct);

    Task<NotificationDraft?> GetDraft(int userId, Guid? revision, CancellationToken ct);

    Task<NotificationDraft> SaveDraft(int userId, string content, Guid? expectedRevision, CancellationToken ct);

    Task<bool> DeleteDraft(int userId, Guid revision, CancellationToken ct);

    Task<IReadOnlyList<NotificationAdminActivity>> Activity(long notificationId, long? before, CancellationToken ct);

    Task<int> Withdraw(long notificationId, int actorUserId, string reason, CancellationToken ct);

    Task<bool> Remind(long notificationId, int recipientUserId, int actorUserId, CancellationToken ct);
}
