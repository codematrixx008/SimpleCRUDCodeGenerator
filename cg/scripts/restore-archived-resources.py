#!/usr/bin/env python3
"""Explicit local recovery of original reviewed resource bytes, not code migration."""
import argparse, hashlib, json, pathlib, zipfile
ROOT=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description=__doc__); p.add_argument('archive',type=pathlib.Path); p.add_argument('--prefix',required=True); a=p.parse_args()
index=json.loads((ROOT/'docs/archived-resources.json').read_text()); digest=lambda b:hashlib.sha256(b).hexdigest()
if digest(a.archive.read_bytes())!=index['baseline_sha256']: raise SystemExit('Wrong recovery ZIP SHA-256')
prefix=a.prefix.rstrip('/')
paths={k:v for k,v in index['files'].items() if k==prefix or k.startswith(prefix+'/')}
if not paths: raise SystemExit('No archived resource matches prefix')
with zipfile.ZipFile(a.archive) as z:
    prepared=[]
    for k,h in paths.items():
        rel=pathlib.PurePosixPath(k)
        if rel.is_absolute() or '..' in rel.parts: raise SystemExit('Unsafe path')
        dest=ROOT.joinpath(*rel.parts)
        if any(x.is_symlink() for x in (dest,*dest.parents)): raise SystemExit('Symlink path rejected: '+k)
        data=z.read(index['root_prefix']+k)
        if digest(data)!=h: raise SystemExit('Resource hash mismatch: '+k)
        if dest.exists() and (not dest.is_file() or digest(dest.read_bytes())!=h): raise SystemExit('Refusing overwrite: '+k)
        prepared.append((dest,data))
    for dest,data in prepared:
        if not dest.exists():
            dest.parent.mkdir(parents=True,exist_ok=True)
            with dest.open('xb') as out: out.write(data)
print(f'Verified {len(prepared)} resource files; original engine integrity guards remain required.')
