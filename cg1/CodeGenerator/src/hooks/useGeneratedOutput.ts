import { useCallback, useEffect, useState } from 'react';
import { latestOutput, outputTree, outputFile } from '../api/generatedOutputApi';
import type { GeneratedFileContent, GeneratedFileNode, GenerationRunInfo } from '../models/generation/GeneratedOutput';
import type { GenerationResult } from '../models/generation/GenerationResult';
import { closeSource, openSource, reconcileTabs, toRun, type SourceTabs } from '../model/generatedSourceExplorer';
import { getApiFailure } from '../util/httpClient';

export function useGeneratedOutput(pageId: number) {
  const [run, setRun] = useState<GenerationRunInfo | null>(null);
  const [nodes, setNodes] = useState<GeneratedFileNode[]>([]);
  const [tabs, setTabs] = useState<SourceTabs>({paths: [], active: ''});
  const [latestLoading, setLatestLoading] = useState(true);
  const [treeLoading, setTreeLoading] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [latestError, setLatestError] = useState('');
  const [treeError, setTreeError] = useState('');
  const [fileError, setFileError] = useState('');
  const [content, setContent] = useState<GeneratedFileContent | null>(null);
  const [latestVersion, setLatestVersion] = useState(0);
  const [treeVersion, setTreeVersion] = useState(0);
  const [fileVersion, setFileVersion] = useState(0);
  const adopt = useCallback((next: GenerationRunInfo | null) => {
    setRun(next); setNodes([]); setTabs({paths: [], active: ''}); setContent(null);
    setTreeError(''); setFileError(''); setTreeLoading(!!next); setFileLoading(false);
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    setLatestLoading(true); setLatestError('');
    void latestOutput(pageId, abort.signal).then(next => { if (!abort.signal.aborted) adopt(next); })
      .catch(error => { if (!abort.signal.aborted) setLatestError(getApiFailure(error).message); })
      .finally(() => { if (!abort.signal.aborted) setLatestLoading(false); });
    return () => abort.abort();
  }, [pageId, latestVersion, adopt]);
  const runId = run?.runId;
  useEffect(() => {
    if (!runId) return;
    const abort = new AbortController();
    setTreeLoading(true); setTreeError('');
    void outputTree(runId, abort.signal).then(next => {
      if (abort.signal.aborted) return;
      setNodes(next); setTabs(old => reconcileTabs(old, next)); setFileVersion(v => v + 1);
    }).catch(error => { if (!abort.signal.aborted) { setTreeError(getApiFailure(error).message); setNodes([]); setTabs({paths: [], active: ''}); setContent(null); } })
      .finally(() => { if (!abort.signal.aborted) setTreeLoading(false); });
    return () => abort.abort();
  }, [runId, treeVersion]);
  useEffect(() => {
    setContent(null); setFileError(''); setFileLoading(false);
    if (!runId || !tabs.active) return;
    const abort = new AbortController();
    setFileLoading(true);
    void outputFile(runId, tabs.active, abort.signal).then(value => { if (!abort.signal.aborted) setContent(value); })
      .catch(error => { if (!abort.signal.aborted) setFileError(getApiFailure(error).message); })
      .finally(() => { if (!abort.signal.aborted) setFileLoading(false); });
    return () => abort.abort();
  }, [runId, tabs.active, fileVersion]);
  return {run, nodes, tabs, content: content?.relativePath === tabs.active ? content : null,
    latestLoading, treeLoading, fileLoading, latestError, treeError, fileError,
    acceptGeneration: (result: GenerationResult) => { setLatestError(''); adopt(toRun(result)); },
    refresh: () => run ? setTreeVersion(v => v + 1) : setLatestVersion(v => v + 1),
    open: (path: string) => { setContent(null); setTabs(old => openSource(old, path)); if (path === tabs.active) setFileVersion(v => v + 1); },
    close: (path: string) => { if (path === tabs.active) setContent(null); setTabs(old => closeSource(old, path)); },
    retryFile: () => setFileVersion(v => v + 1),
  };
}
