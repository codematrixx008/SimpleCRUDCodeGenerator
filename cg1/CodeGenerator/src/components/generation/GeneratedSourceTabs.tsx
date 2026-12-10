import type { SourceTabs } from '../../model/generatedSourceExplorer';
import { sourceLanguage } from '../../model/generatedSourceExplorer';
export default function GeneratedSourceTabs({ tabs, onSelect, onClose }: {tabs: SourceTabs; onSelect: (path: string) => void; onClose: (path: string) => void}) {
  return <div className="output-tabs" aria-label="Open source files">
    {tabs.paths.map(path => <div key={path} className={'output-tab' + (tabs.active === path ? ' active' : '')}>
      <button type="button" aria-pressed={tabs.active === path} title={path} onClick={() => onSelect(path)}><span className="muted">{sourceLanguage(path)}</span> {path.split('/').pop()}</button>
      <button type="button" className="output-tab-close" aria-label={`Close ${path}`} onClick={() => onClose(path)}>×</button>
    </div>)}
  </div>;
}
