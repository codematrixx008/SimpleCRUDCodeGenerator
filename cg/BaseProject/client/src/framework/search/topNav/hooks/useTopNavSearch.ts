import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrameworkRuntime } from '../../../runtime/FrameworkRuntimeProvider';
import { topSearchTargetKey, topSearchTargets } from '../services/resolveSearchTargets';
import { armSearchIntent, cancelSearchIntentOnDeparture, searchExecutionScope } from '../services/searchIntent';
import { getAccountSessionRevision, getAccountUserId } from '../../../userContext/accountSession';
import { noGridFilters } from '../../../pageFramework/grid/noGridFilters';

/** Navbar owns selection and guarded navigation only; never fetches List rows. */
export function useTopNavSearch() {
  const app = useFrameworkRuntime();
  const { navigation, dataContext, urlNavigation } = app;
  const executionScope = searchExecutionScope(dataContext, getAccountUserId(), getAccountSessionRevision());
  const activeKey = topSearchTargetKey(navigation);
  const appliedText = navigation.listSearchText;
  const targets = useMemo(() => topSearchTargets(navigation), [navigation]);
  const [selection, setSelection] = useState('');
  const [text, setText] = useState(appliedText ?? '');
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState('');
  const committing = useRef(false);
  const selected = targets.find(target => target.key === selection)
    ?? targets.find(target => target.key === activeKey)
    ?? targets.find(target => target.list.workspace === navigation.workspace)
    ?? targets[0];

  useEffect(() => {
    cancelSearchIntentOnDeparture(navigation, executionScope);
    if (appliedText) setSelection(activeKey);
    setText(appliedText ?? '');
    setError('');
  }, [activeKey, appliedText, dataContext, navigation, executionScope]);

  async function submit() {
    const term = text.trim();
    if (!term || !selected || committing.current || urlNavigation.isPending()) return;
    committing.current = true;
    setNavigating(true);
    setError('');
    try {
      const list = {...selected.list, listSearchText:term};
      const sameList = selected.key === activeKey && appliedText === term;
      await urlNavigation.request(list, {
        onApproved: () => {
          const approvedScope = searchExecutionScope(app.appStore.getState().dataContext, getAccountUserId(), getAccountSessionRevision());
          if (approvedScope !== executionScope) return;
          // A same-URL submit must trigger a new List request, even when the term is unchanged.
          // Reset the temporary Navbar-search view; ordinary saved preferences stay untouched.
          if (sameList) app.directoryGridRef.current?.setState({page:0,filters:noGridFilters()});
          armSearchIntent(list, term, approvedScope);
        },
      });
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Search navigation failed.');
    } finally {
      committing.current = false;
      setNavigating(false);
    }
  }

  async function clear() {
    if (!appliedText || committing.current || urlNavigation.isPending()) return;
    committing.current = true;
    setNavigating(true);
    try {
      await app.clearListSearch();
    } finally {
      committing.current = false;
      setNavigating(false);
    }
  }
  return {
    options:targets, selectedKey:selected?.key ?? '', text,
    applied:Boolean(appliedText), searching:false,
    navigating:navigating || !app.routeReady, error,
    onSelect:(key:string) => {setSelection(key);setError('');},
    onTextChange:(next:string) => {setText(next);setError('');},
    onSubmit:() => {void submit();}, onClear:() => {void clear();},
  };
}
