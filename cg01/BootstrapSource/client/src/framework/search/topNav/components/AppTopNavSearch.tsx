import { BS_INTERNAL_AUTO_COMPLETE } from 'my-bs-controls';
import { BsButtonControl } from 'my-bs-controls';
import { BsInputControl } from 'my-bs-controls';
import { BsDropdownControl } from 'my-bs-controls';
import { getBsNativeInputType, useBsMessages } from 'my-bs-controls';
import { LoaderCircle, Search, X } from 'lucide-react';
import { TOP_SEARCH_TEXT_LIMIT } from '../../topSearch.types';
import './AppTopNavSearch.css';

export interface AppTopNavSearchProps {
  options: readonly { key: string; label: string }[];
  selectedKey: string;
  text: string;
  applied: boolean;
  searching: boolean;
  navigating: boolean;
  error: string;
  onSelect: (key: string) => void;
  onTextChange: (text: string) => void;
  onSubmit: () => void;
  onClear: () => void;
}

export function AppTopNavSearch(props: AppTopNavSearchProps) {
  const uiText = useBsMessages();
  const busy = props.searching || props.navigating;
  if (!props.options.length && !props.applied) return null;

  return (
    <div className="global-search-wrap app-top-search">
      <form autoComplete={BS_INTERNAL_AUTO_COMPLETE}
        className="global-search"
        role="search"
        aria-label={uiText('ModuleSearch', 'Module search')}
        aria-busy={busy}
        onSubmit={event => {
          event.preventDefault();
          if (!busy && props.selectedKey && props.text.trim()) props.onSubmit();
        }}
      >
        <BsDropdownControl size="md" autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label={uiText('SearchModule', 'Search module')} value={props.selectedKey} disabled={props.navigating || !props.options.length} onChange={value => props.onSelect(String(value))} clearable={false} options={props.options.map(option => ({ value: option.key, label: String(option.label) }))} />
        <BsInputControl
          size="md"
          autoComplete={BS_INTERNAL_AUTO_COMPLETE}
          type={getBsNativeInputType('SRH')}
          aria-label={uiText('SearchText', 'Search text')}
          placeholder={uiText('SearchRecords', 'Search records')}
          value={props.text}
          maxLength={TOP_SEARCH_TEXT_LIMIT}
          disabled={props.navigating || !props.selectedKey}
          onChange={event => props.onTextChange(event.target.value)}
        />
        <BsButtonControl variant="secondary" type="submit" aria-label={uiText("Search", "Search")} title={uiText("Search", "Search")} disabled={busy || !props.selectedKey || !props.text.trim()}>
          {props.searching
            ? <LoaderCircle className="app-top-search-spinner" size={18} aria-hidden="true" />
            : <Search size={18} aria-hidden="true" />}
        </BsButtonControl>
        {props.applied && (
          <BsButtonControl variant="secondary" type="button" aria-label={uiText('ClearSearch', 'Clear Search')} title={uiText('ClearSearch', 'Clear Search')} disabled={props.navigating} onClick={props.onClear}>
            <X size={18} aria-hidden="true" />
          </BsButtonControl>
        )}
      </form>
      {props.searching && <span className="sr-only" role="status">{uiText('Searching', 'Searching…')}</span>}
      {props.error && <div className="app-top-search-error" role="alert">{props.error}</div>}
    </div>
  );
}
