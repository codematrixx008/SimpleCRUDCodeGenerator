import {
  BsComboboxControl,
  BsDateTimeInputControl,
  BsFieldScope,
  BsFormProvider,
  BsInputControl,
  BsNumberInputControl,
  BsPageColumn,
  BsPageColumns,
  BsSectionForm,
  useBsMessages,
} from 'my-bs-controls';
import type { CustomSearchFormProps } from '../../../framework/search/custom/customSearch.types';
import { APPLICATION_LOG_SEARCH_FORM1_SCHEMA } from './applicationLogSearchForm1.config';

export default function ApplicationLogSearchForm1({ value, onChange, disabled, errors }: CustomSearchFormProps) {
  const t = useBsMessages();

  return (
    <BsFormProvider idPrefix="application-log-search-1" values={value} errors={errors}
      onFieldChange={(field, next) => onChange({ ...value, [field]: String(next ?? '') })}>
      <BsFieldScope schema={APPLICATION_LOG_SEARCH_FORM1_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
        <BsPageColumns layout="grid">
          <BsPageColumn xl={12}>
            <BsSectionForm title={t('DateRange', 'Date Range')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsDateTimeInputControl id="logs-fromUtc" fieldName="fromUtc" valueKind="instant" label={t('LogsFrom', 'From')} disabled={disabled} />
              <BsDateTimeInputControl id="logs-toUtc" fieldName="toUtc" valueKind="instant" label={t('LogsTo', 'To')} disabled={disabled} />
            </BsSectionForm>
          </BsPageColumn>
          <BsPageColumn xl={6}>
            <BsSectionForm title={t('LogInformation', 'Log Information')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsInputControl id="logs-module" fieldName="module" disabled={disabled} />
              <BsComboboxControl id="logs-level" fieldName="logType" disabled={disabled} clearable
                options={['Debug', 'Information', 'Warning', 'Error', 'Critical'].map(value => ({ value, label: t(value, value) }))}
                placeholder={t('AllLogLevels', 'All levels')} />
              <BsInputControl id="logs-event" fieldName="eventKind" disabled={disabled} />
              <BsInputControl id="logs-source" fieldName="source" disabled={disabled} />
            </BsSectionForm>
          </BsPageColumn>
          <BsPageColumn xl={6}>
            <BsSectionForm title={t('RequestInformation', 'Request Information')} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
              <BsNumberInputControl id="logs-status" fieldName="statusCode" precision={0} allowNegative={false} disabled={disabled} />
              <BsNumberInputControl id="logs-user" fieldName="userId" precision={0} allowNegative={false} disabled={disabled} />
              <BsInputControl id="logs-search" fieldName="search" disabled={disabled} />
            </BsSectionForm>
          </BsPageColumn>
        </BsPageColumns>
      </BsFieldScope>
    </BsFormProvider>
  );
}
