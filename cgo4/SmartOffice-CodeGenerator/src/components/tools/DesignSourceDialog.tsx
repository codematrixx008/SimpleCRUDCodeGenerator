import { useEffect, useState } from 'react';
import { designerApi } from '../../api/designerApi';
import type { DesignerSourceContent, DesignerSourceFile } from '../../models/designer/DesignerDocument';
import { getApiFailure } from '../../util/httpClient';
import FileExplorer from '../fileReview/FileExplorer';
import FileReviewWorkspace from '../fileReview/FileReviewWorkspace';
import SourceViewer from '../fileReview/SourceViewer';
import Modal from '../ui/Modal';
import { Icon } from '../ui/icons';
import '../generation/freshModelPreview.css';

// Separate from generation preview: no generation, writes, approval or merge from this read-only view.
export default function DesignSourceDialog({workspaceId,pageId,initialPath,onClose}:{workspaceId:string;pageId:number;initialPath?:string;onClose:()=>void}) {
  const [files,setFiles]=useState<DesignerSourceFile[]>([]);
  const [selected,setSelected]=useState('');
  const [content,setContent]=useState<DesignerSourceContent|null>(null);
  const [loading,setLoading]=useState(true);
  const [reading,setReading]=useState(false);
  const [error,setError]=useState('');
  const [fileError,setFileError]=useState('');
  useEffect(()=>{const request=new AbortController();setFiles([]);setSelected('');setContent(null);setLoading(true);setError('');
    designerApi.sourceFiles(workspaceId,pageId,request.signal).then(rows=>{if(!request.signal.aborted){setFiles(rows);setSelected(initialPath ? rows.find(f=>f.RelativePath===initialPath)?.RelativePath??'' : rows[0]?.RelativePath??'');}}).catch(e=>{if(!request.signal.aborted)setError(getApiFailure(e).message);}).finally(()=>{if(!request.signal.aborted)setLoading(false);});
    return ()=>request.abort();},[workspaceId,pageId,initialPath]);
  useEffect(()=>{setContent(null);setFileError('');if(!selected){setReading(false);return;}const request=new AbortController();setReading(true);
    designerApi.sourceFile(workspaceId,pageId,selected,request.signal).then(row=>{if(!request.signal.aborted){if(row.RelativePath!==selected)throw Error('Unexpected source identity.');setContent(row);}}).catch(e=>{if(!request.signal.aborted)setFileError(getApiFailure(e).message);}).finally(()=>{if(!request.signal.aborted)setReading(false);});return ()=>request.abort();},[workspaceId,pageId,selected]);
  return <Modal labelId="design-source-title" wide className="generation-workspace" onClose={onClose}>
    <div className="modal-head generation-titlebar"><strong id="design-source-title">Design Source — {pageId}</strong><button className="icon-mini" type="button" aria-label="Close source viewer" onClick={onClose}><Icon name="x"/></button></div>
    <div className="fresh-preview" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}}}>
      <div className="fresh-target"><strong>Read-only workspace source</strong><span>BaseCopy files are not proof of a registered generated design.</span></div>
      {loading?<p className="fresh-placeholder" role="status">Loading source inventory…</p>:error?<p className="ws-error" role="alert">{error}</p>:files.length===0?<p className="fresh-placeholder">No source artifacts associated with this design yet. Use the approved Generate Project flow or review its owning module.</p>:
      <FileReviewWorkspace explorer={<FileExplorer files={files.map(f=>({relativePath:f.RelativePath,status:f.Ownership}))} selected={selected} onSelect={setSelected} initiallyExpanded/>}>
        <div className="fresh-inspector"><div className="fresh-file-head"><strong>{selected}</strong><span>{content?.Ownership}</span></div>
          {!selected?<p className="fresh-source-notice">Requested source is not tracked for this design. Select an available file from the explorer.</p>:reading?<p role="status">Loading selected source…</p>:fileError?<p role="alert" className="ws-error">{fileError}</p>:content&&!content.Exists?<p className="fresh-source-notice">Expected or tracked source does not exist in this workspace. No file was generated or changed.</p>:<SourceViewer content={content?.Text??null}/>}
        </div>
      </FileReviewWorkspace>}
      <div className="fresh-footer"><span>Read only — no target changes.</span><button className="btn" onClick={onClose}>Close</button></div>
    </div>
  </Modal>;
}
