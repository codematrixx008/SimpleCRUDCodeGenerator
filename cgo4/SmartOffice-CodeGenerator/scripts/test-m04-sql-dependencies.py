"""Audit retained shared SQL dependencies and selected DDL insertion, not native SQL execution."""
from pathlib import Path
import json,re,zipfile
root=Path(__file__).resolve().parents[1]
pack=root/'Server/Templates/SmartOffice'
with zipfile.ZipFile(root/'baseline/SmartOffice_Latest_20261130.zip') as z:
    def read(p): return z.read('BTS_Office_Employee/'+p).decode('utf-8-sig')
    setup=read('database/Utilities/Combined_Setup.sql')
    pattern=re.compile(r'^-- Source: (?P<path>[^\r\n]+)\r?\n(?P<body>.*?)(?=^-- Source: |\Z)',re.M|re.S)
    sections=list(pattern.finditer(setup))
    tables={}
    for match in sections:
        if match['path'].startswith('Tables/'):
            found=re.search(r'CREATE\s+TABLE\s+(?:\[dbo\]|dbo)\s*\.\s*\[?(\w+)\]?',match['body'],re.I)
            if found: tables[found[1]]=match['path']
    sources=[(str(p.relative_to(pack/'Skeleton/files')),p.read_text(encoding='utf-8-sig')) for p in (pack/'Skeleton/files/server').rglob('*.cs')]
    # Exclude verification-only references and table-to-table references; require an actual retained
    # non-DDL SQL or skeleton reference for every table. This is textual dependency evidence, not
    # a claim of a globally minimal schema for a different application profile.
    print('Retained table | first direct shared SQL / skeleton reference')
    # Cross-check the full pinned archive inventory, not a stale historical count.
    table_paths = {p.removeprefix('BTS_Office_Employee/database/') for p in z.namelist()
                   if p.startswith('BTS_Office_Employee/database/Tables/') and p.endswith('.sql')}
    assert len(tables) == len(table_paths) == 56
    assert set(tables.values()) == table_paths
    for table, path in tables.items():
        section, = [m for m in sections if m['path'] == path]
        source = read('database/'+path).replace('\r\n','\n')
        main, marker, deferred = source.partition('-- @DEFERRED_FOREIGN_KEYS')
        assert section['body'].replace('\r\n','\n').strip() == main.strip(), table
        if marker:
            deferred_section, = [m for m in sections if m['path'] == path + ' (deferred foreign keys)']
            assert deferred_section['body'].replace('\r\n','\n').strip() == deferred.strip(), table
    for table,path in sorted(tables.items()):
        reference=re.compile(r'\bdbo\s*\.\s*\[?'+re.escape(table)+r'\b',re.I)
        candidates=[m['path'] for m in sections if not m['path'].startswith(('Tables/','Verification/')) and reference.search(m['body'])]
        candidates += [p for p,source in sources if reference.search(source)]
        assert candidates, table
        print(f'{table} | {candidates[0]}')
    contracts=json.loads((pack/'sql-physical-targets.json').read_text())
    def norm(s): return re.sub(r'\s+','',re.sub(r'^--[^\r\n]*','',s,flags=re.M))
    for contract in contracts:
        section,=[m for m in sections if m['path']=='Tables/'+contract['tableFileName']]
        pinned=read('database/'+section['path'])
        assert section['body'].replace('\r\n','\n').strip()==pinned.replace('\r\n','\n').strip()
        generated='CREATE TABLE dbo.'+contract['tableName']+'('+','.join(contract['definitions'])+'); GO'
        assert norm(generated)==norm(pinned)
    print(f'PASS: {len(tables)}/{len(tables)} retained tables have direct non-verification SQL or skeleton references; selected DDL insertion points and physical definitions match the reviewed contract.')
