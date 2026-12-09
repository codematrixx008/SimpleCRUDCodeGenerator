"""FLP source wiring and independent pattern oracle (not C# execution)."""
from pathlib import Path
import re, json
r=Path(__file__).resolve().parents[1]
def read(path): return (r/path).read_text()
base='Server/CodeGeneration/'
planner=read(base+'TokenBuilders/GroupedFormLayout.cs'); detail=read(base+'TokenBuilders/DetailFormTokenBuilder.cs'); section=read(base+'TokenBuilders/SectionGridTokenBuilder.cs'); engine=read(base+'Engine/ModuleCodeGenerator.cs')
assert all(s in planner for s in ('BuildRows','BuildLanes','count * 12 % parentWidth','combineVerticalControls','layout IDs','overlapping placements','no custom CSS fallback'))
assert detail.count('GroupedFormLayout.Plan(')==2 and 'AppendGrid(body, column.Rows' in detail and 'row.Columns.Sum(c => c.Span) < 12' in detail
assert 'var prop = container || column.Span == 12 ? "span" : "xl"' in detail and 'pairedLabel' in detail
assert 'DetailFormTokenBuilder.Build(model,tokens,independentForm:true)' in section and 'authored_form_controls", body.TrimStart()' in section
assert 'WithStylesheet' not in engine and 'Generated style output violates' in engine
for s in (detail,section,planner):
    assert not any(b in s for b in ('grid-template-columns','grid-row:', 'grid-column:', 'detail_form_css','section_popup_css','<style>','style={{','columnStart=','rowStart='))
for name in ['DetailForm','SectionCrudForm','DeclaredSectionCrudForm','SectionList','DeclaredSectionList','AuthoredPhoneSection','AuthoredAddressSection']:
    text=read('Server/Templates/StandardCrud/React/'+name+'.sbn')
    assert not any(b in text for b in ('<style>','style={','detail_form_styles','detail_form_scope','section_popup_open','section_popup_close','.generated.css'))
assert 'layoutId={{{related.RelatedColumnId}}}' not in detail and 'UnavailableOwnerSectionGrid' in detail and 'savedParentId > 0' in detail
assert 'section_popup_width' in section and 'section_popup_backdrop' in section and 'unsupported positioning/height/close overrides' in section
print('PASS active renderer, templates, saved-owner guard and fail-closed CSS emission guard')
# Independent model oracle: build rows and lanes from integer rectangles; no native generator claim.
def oracle(items,width,stack=False):
    for i,(r,c,rs,cs) in enumerate(items):
        assert min(r,c,rs,cs)>0 and c+cs-1<=width
        for R,C,RS,CS in items[:i]: assert not (r<R+RS and R<r+rs and c<C+CS and C<c+cs)
    def lanes(group,left,w):
        cols=[]; pending=sorted(group,key=lambda p:(p[1],p[0])); top=min(p[0] for p in group); nxt=left
        while pending:
            g=[pending.pop(0)]; start=g[0][1]; end=start+g[0][3]
            while pending and pending[0][1]<end:
                x=pending.pop(0);g.append(x);end=max(end,x[1]+x[3])
            assert start==nxt and min(x[0] for x in g)==top and (end-start)*12%w==0
            span=(end-start)*12//w; nxt=end
            if len(g)==1:cols.append((span,tuple(g),()))
            else:
                assert len(g)<len(group)
                cols.append((span,(),build(g,start,end-start)))
        return tuple(cols)
    def build(group,left,w):
        if not group:return ()
        pending=sorted(group);rows=[]
        try:
            while pending:
                band=[pending.pop(0)];end=band[0][0]+band[0][2]
                while pending and pending[0][0]<end:
                    x=pending.pop(0);band.append(x);end=max(end,x[0]+x[2])
                row=lanes(band,left,w)
                if stack and len(row)==1 and not row[0][2] and rows and len(rows[-1])==1 and rows[-1][0][0]==row[0][0] and not rows[-1][0][2]:
                    rows[-1]=((row[0][0],rows[-1][0][1]+row[0][1],()),)
                else:rows.append(row)
            return tuple(rows)
        except AssertionError:return (lanes(group,left,w),)
    return build(items,1,width)
def widths(x):return [[c[0] for c in row] for row in x]
cases=[(8,[(1,1,8,4),(1,5,2,4)],False,[[6,6]]),(12,[(1,1,8,4),(1,5,2,8)],False,[[4,8]]),(8,[(1,1,2,2),(1,3,1,6)],False,[[3,9]]),(8,[(1,1,1,4),(1,5,1,4),(5,1,3,8)],False,[[6,6],[12]]),(12,[(1,1,1,4),(2,1,1,4),(3,1,1,4)],True,[[4]]),(8,[(1,1,8,4),(1,5,2,4),(3,5,2,4)],False,[[6,6]]),(12,[(1,1,1,6),(2,1,1,6),(1,7,1,6),(4,7,1,6)],False,[[6,6]]),(8,[(1,1,1,4),(2,1,1,8)],False,[[6],[12]]),(4,[(1,1,1,4),(3,1,2,4)],True,[[12]])]
for w,items,stack,expected in cases:
    p=oracle(items,w,stack);assert widths(p)==expected
    # Every placement exactly once, no accidental field loss.
    def leaves(rows):return [v for row in rows for _,values,nested in row for v in (list(values)+leaves(nested))]
    assert sorted(leaves(p))==sorted(items)
assert len(oracle(cases[4][1],12,True)[0][0][1])==3
for items in [[(1,1,1,3)],[(1,2,1,4)],[(1,1,2,4),(2,5,1,4)],[(1,1,2,4),(2,3,1,4)]]:
    try: oracle(items,8)
    except AssertionError:continue
    raise AssertionError('unsupported geometry was accepted')
print('PASS 9 supported + 4 rejected independent pattern cases, every placement exactly once')
# Check the actual reference metadata fixtures, not SQL or native output.
for name in ['departments','departments-two-sections','countries','employee-basic-scaffold']:
    d=json.loads(read('tests/fixtures/ar02-reverse/'+name+'.json'))['Layout']['Document']; rows=d['AppLayoutMappings'];settings={x['LayoutID']:x['Settings'] for x in d['AppLayoutProperties']};root=next(x for x in rows if x['LayoutType']=='Page');sections=[x for x in rows if x['LayoutType']=='Section'];geom=lambda x:tuple(x[k] for k in ('RowNo','ColumnNo','RowSpan','ColSpan'))
    oracle([geom(x) for x in sections],settings[root['LayoutID']]['LayoutUnits'])
    for x in sections:oracle([geom(c) for c in rows if c['ParentLayoutID']==x['LayoutID']],settings[x['LayoutID']]['SectionColumns'],True)
    print('PASS committed fixture shape:',name)
