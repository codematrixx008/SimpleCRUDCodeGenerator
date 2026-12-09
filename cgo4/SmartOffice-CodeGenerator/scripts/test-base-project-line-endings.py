"""Independent byte-level oracle for the authenticated original-byte restoration contract.
This does not compile or execute the C# provider; use --base-project-line-endings for that.
"""
from pathlib import Path
import hashlib, json
root = Path(__file__).resolve().parents[1]
from reference_roots import bootstrap_root
base = bootstrap_root()
sha = lambda b: hashlib.sha256(b).hexdigest()
lf = lambda b: b.replace(b'\r\n', b'\n')
raw_manifest = (base/'base-project-manifest.json').read_bytes()
manifest = json.loads(raw_manifest)
provider = (root/'Server/Workspace/Services/BaseProjectProvider.cs').read_text()
assert manifest['version'] == 2 and sha(raw_manifest) in provider
assert sha(lf(raw_manifest.replace(b'\n',b'\r\n'))) == sha(raw_manifest)
assert sha(lf(raw_manifest + b' ')) != sha(raw_manifest)
binary_ext = {'.png','.jpg','.jpeg','.gif','.ico','.webp','.woff','.woff2','.ttf'}
def restore(entry, data):
    def matches(b):return len(b)==entry['sizeBytes'] and sha(b)==entry['sha256']
    if matches(data):return data
    if Path(entry['relativePath']).suffix.lower() in binary_ext:raise ValueError('binary')
    lines=lf(data).split(b'\n'); positions=set(entry.get('crlfLineNumbers',[]))
    out=b''.join(line+(b'\r\n' if i in positions else b'\n') for i,line in enumerate(lines[:-1]))+lines[-1]
    if not matches(out):raise ValueError('changed')
    return out

def reject(entry,data):
    try:restore(entry,data)
    except ValueError:return
    raise AssertionError(entry['relativePath'])

assert len(manifest['files'])==1870
for entry in manifest['files']:
    path=base/entry['relativePath']; raw=path.read_bytes()
    assert sha(raw)==entry['sha256'] and len(raw)==entry['sizeBytes']
    assert restore(entry,raw)==raw
    if path.suffix.lower() not in binary_ext:
        assert restore(entry,lf(raw))==raw
        assert restore(entry,lf(raw).replace(b'\n',b'\r\n'))==raw
        reject(entry,lf(raw)+b' ')
        reject(entry,lf(raw)+b'\n')
    reject(entry,raw+b'\0')
raw=b'a\r\nb'; binary={'relativePath':'assets/test.png','sizeBytes':len(raw),'sha256':sha(raw)}
assert restore(binary,raw)==raw
reject(binary,lf(raw))
print('PASS independent oracle: 1870 exact, all LF/CRLF variants, actual whitespace/extra newline/NUL rejection, binary and manifest tamper rejection.')
