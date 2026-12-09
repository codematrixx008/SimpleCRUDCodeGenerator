import { BsEntityLookupControl } from 'my-bs-controls';
import {
  BsButtonControl,
  BsFieldScope,
  useBsMessages,
} from 'my-bs-controls';
import { USER_ROLE_FORM_SCHEMA } from '../config/userRole.schema';
import { useUserRoleAssignmentForm } from '../hooks/useUserRoleAssignmentForm';
export function UserRoleAssignmentForm({
  userId,
  userName,
  onSaved,
  onCancelled,
}: {
  userId: number;
  userName: string;
  onSaved: () => void;
  onCancelled: () => void;
}) {
  const t = useBsMessages();
  const editor = useUserRoleAssignmentForm(userId, onSaved, onCancelled);
  return (
    <BsFieldScope
      schema={USER_ROLE_FORM_SCHEMA}
      form={{ form: editor.form, idPrefix: 'user-role-assignment' }}
      controls={{ reserveMessageSpace: false }}
    >
      <form
        className="bs-owned-record-editor"
        aria-label={t('AssignRole', 'Assign Role')}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void editor.save();
        }}
      >
        <h3>{t('AssignRole', 'Assign Role')}</h3>
        <p>
          <strong>{t('User', 'User')}:</strong> {userName}
        </p>
        <div className="app-section-fields">
          <BsEntityLookupControl
            fieldName="roleId"
            disabled={editor.saving}
          />
        </div>

        <div className="bs-owned-record-actions">
          <BsButtonControl type="submit" variant="primary" loading={editor.saving}>
            {t('Save', 'Save')}
          </BsButtonControl>
          <BsButtonControl variant="secondary" disabled={editor.saving} onClick={editor.cancel}>
            {t('Cancel', 'Cancel')}
          </BsButtonControl>
        </div>
      </form>
    </BsFieldScope>
  );
}
