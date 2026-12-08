import React,{ createContext,useCallback,useContext,useMemo,useRef,useState } from 'react';
import './BsEntityLookupControl.css';
import type { BsEntityLookupDefinition,BsLookupProviderDefinitions,BsLookupEditorProps,BsLookupFilters,BsLookupItem,BsLookupValue } from './types';
export { bsLookupActionAvailable } from './availability';

type EditorRequest = {
  entityKey: string;
  mode: 'create' | 'edit';
  id?: BsLookupValue;
  context: BsLookupFilters;
  lockedContextFields: string[];
};
type LookupRuntime = {
  definitions: BsLookupProviderDefinitions;
  openEditor: (request: EditorRequest) => Promise<BsLookupItem | null>;
};
const Context = createContext<LookupRuntime | null>(null);
export function useBsLookupRuntime(): LookupRuntime {
  const value = useContext(Context);
  if (!value) throw new Error('BsEntityLookupControl must be inside BsEntityLookupProvider.');
  return value;
}
export function BsEntityLookupProvider({ definitions, children }: {
  definitions: BsLookupProviderDefinitions;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState<EditorRequest | null>(null);
  const resolverRef = useRef<((result: BsLookupItem | null) => void) | null>(null);
  const openEditor = useCallback((request: EditorRequest) => {
    return new Promise<BsLookupItem | null>((resolve) => {
      // A single shared management host: overlapping requests cannot silently orphan a promise.
      if (resolverRef.current) resolverRef.current(null);
      resolverRef.current = resolve;
      setActive(request);
    });
  }, []);
  const complete = useCallback((result: BsLookupItem | null) => {
    setActive(null);
    const resolve = resolverRef.current;
    resolverRef.current = null;
    resolve?.(result);
  }, []);
  const value = useMemo(() => ({ definitions, openEditor }), [definitions, openEditor]);
  const definition = active ? definitions[active.entityKey] : undefined;
  const target: BsEntityLookupDefinition | undefined = definition && 'load' in definition ? definition : undefined;
  const Editor = target?.editor;
  const editorProps: BsLookupEditorProps | undefined = active ? {
    mode: active.mode, id: active.id, entityKey: active.entityKey,
    context: active.context, lockedContextFields: active.lockedContextFields,
    onSaved: (item: BsLookupItem) => complete(item), onCancel: () => complete(null),
  } : undefined;
  return <Context.Provider value={value}>
    {children}
    {active && Editor && editorProps && <div className="bs-entity-lookup-overlay" role="presentation">
      <div className="bs-entity-lookup-dialog" role="dialog" aria-modal="true" aria-label={`${active.mode === 'create' ? 'Add' : 'Edit'} ${active.entityKey}`}>
        <Editor {...editorProps} />
      </div>
    </div>}
  </Context.Provider>;
}
