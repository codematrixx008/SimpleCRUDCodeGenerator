#!/usr/bin/env python3
"""Byte and declaration evidence for each baseline delta; not semantic or native build certification."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re
import zipfile
from collections import Counter

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / 'Server/Templates/SmartOffice'
DOCS = ROOT / 'docs/bsync-v1'
LINEAGE = json.loads((DOCS / 'baseline-lineage.json').read_text())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_archive(path, pin):
    assert digest(path.read_bytes()) == pin
    with zipfile.ZipFile(path) as z:
        return {x.split('/',1)[1]: z.read(x) for x in z.namelist() if not x.endswith('/')}


def declarations(path, data):
    if data is None:
        return set()
    text = data.decode('utf-8-sig', errors='replace')
    if path.endswith('.cs'):
        return set(re.findall(r'\b(?:class|interface|record|struct|enum)\s+(\w+)', text)) | set(re.findall(r'\b(\w+Async)\s*\(', text))
    if path.endswith(('.ts','.tsx','.mts','.mjs','.js')):
        return set(re.findall(r'\bexport\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:const|function|class|interface|type|enum)\s+(\w+)', text))
    if path.endswith('.sql'):
        return set(re.findall(r'\b(?:CREATE(?:\s+OR\s+ALTER)?|ALTER)\s+(?:TABLE|VIEW|PROCEDURE|FUNCTION|TRIGGER|SEQUENCE|INDEX)\s+([\w.\[\]]+)',text,re.I))
    return set()


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--old-baseline', required=True, type=Path)
    a=args.parse_args()
    old=read_archive(a.old_baseline,LINEAGE['previous']['sha256'])
    new=read_archive(ROOT/'baseline'/LINEAGE['current']['archive'],LINEAGE['current']['sha256'])
    registry=json.loads((PACK/'Configuration/module-artifacts.json').read_text())['artifacts']
    by_path={r['relativePath']: r['artifactId'] for r in registry}
    manifest=json.loads((PACK/'Skeleton/manifest.json').read_text())['files']
    skeleton={r['relativePath']:r for r in manifest}
    assert len(skeleton)==len(manifest)
    for path,entry in skeleton.items():
        data=(PACK/'Skeleton/files'/path).read_bytes(); assert len(data)==entry['sizeBytes'] and digest(data)==entry['sha256'],path
    for r in registry:
        assert digest(new[r['relativePath']].decode('utf-8-sig').encode())==r['baselineHash'],r['relativePath']
        assert all(p in new for p in r['imports'].values()), r['artifactId']
    rows=[]
    for path in sorted(old.keys()|new.keys()):
        before,after=old.get(path),new.get(path)
        if before==after: continue
        status='added' if before is None else 'removed' if after is None else 'modified'
        a,b=declarations(path,before),declarations(path,after)
        if path in by_path: disposition='Reviewed module artifact registry'
        elif path in skeleton: disposition='Curated skeleton: '+('exact latest' if after is not None and skeleton[path]['sha256']==digest(after) else 'customized; manual compatibility check')
        elif after is None: disposition='Retired upstream; no skeleton file'
        elif path.startswith(('docs/','client/tests/','server/tests/')) or path in ('README.md','AGENTS.md'): disposition='Documentation or verification, not generated application source'
        else: disposition='Full baseline only; assess curated omission or dependency'
        rows.append([path,status,digest(before) if before is not None else '',digest(after) if after is not None else '', '; '.join(sorted(b-a)), '; '.join(sorted(a-b)), disposition])
    with (DOCS/'continuation-path-audit.csv').open('w',newline='',encoding='utf-8') as f:
        w=csv.writer(f);w.writerow(['path','status','previous_sha256','current_sha256','added_declarations_or_calls','removed_declarations_or_calls','source_disposition']);w.writerows(rows)
    operations=[]
    for path,data in sorted(new.items()):
        if not re.search(r'/Data/I[^/]+(?:Queries|WriteRepository)\.cs$',path):continue
        text=data.decode('utf-8-sig')
        for m in re.finditer(r'(?m)^\s*(Task(?:<[^;\n]+?>)?|ValueTask(?:<[^;\n]+?>)?)\s+(\w+)\(([^;]*?)\)\s*;',text):
            ret,method,params=m.groups();params=' '.join(params.split());
            operations.append([path,method,ret,params,'IWriteSession' in params,'CancellationToken' in params,'reference generation' if '/Countries/' in path or '/Departments/' in path else 'preserve specialist source'])
    with (DOCS/'repository-operation-matrix.csv').open('w',newline='',encoding='utf-8') as f:
        w=csv.writer(f);w.writerow(['interface','method','return_type','parameters','write_session','cancellation','scope']);w.writerows(operations)
    expected_queries=['GetAsync','OptionsAsync']; expected_writes=['LockAsync','GetForUpdateAsync','CreateAsync','PatchAsync','DeleteAsync']
    for module in ('Countries','Departments'):
        for suffix,expected in [('Queries.cs',expected_queries),('WriteRepository.cs',expected_writes)]:
            assert [r[1] for r in operations if '/'+module+'/' in r[0] and r[0].endswith(suffix)]==expected
    assert len(rows)==595
    print('PASS:',len(rows),'changed paths read; declaration/call evidence and disposition recorded')
    print('PASS:',len(registry),'registry source hashes/imports;',len(skeleton),'skeleton files verified')
    print('PASS:',len(operations),'interface signatures inventoried; both reference query/write sets match')
    print('Disposition counts:',dict(Counter(r[-1] for r in rows)))
    print('Limits: declaration regex is not a semantic compiler; omitted/customized paths require review and generated builds.')

if __name__=='__main__': main()
