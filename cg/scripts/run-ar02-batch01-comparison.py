"""Run actual existing native engine against all four offline fixtures. Never write real target/DB."""
from pathlib import Path
import argparse,csv,json,shutil,subprocess,sys
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--output',required=True,type=Path);args=parser.parse_args()
out=args.output.resolve()
if out.exists() or out==root or root in out.parents:raise SystemExit('Choose a new output folder outside the Code Generator project.')
out.mkdir(parents=True)
modules=['departments','countries','states','cities']
summary={'mode':'Native existing generator; no database/target writes','modules':[]}
def record():
 (out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
if not shutil.which('dotnet'):
 summary['status']='Blocked: .NET SDK not available on PATH';summary['modules']=[{'module':m,'status':'Not rendered','generatedFiles':0} for m in modules];record();print(summary['status']);sys.exit(2)
project=root/'tests/CodeGenerator.Rebuild.Phase01/CodeGenerator.Rebuild.Phase01.csproj'
def run(cmd,log):
 with (out/log).open('w',encoding='utf8') as f:return subprocess.run(cmd,cwd=root,stdout=f,stderr=subprocess.STDOUT).returncode
if run(['dotnet','build',str(project)],'build.log'):
 summary['status']='Native build failed; see build.log';summary['modules']=[{'module':m,'status':'Not rendered','generatedFiles':0} for m in modules];record();sys.exit(1)
rows=[]
for m in modules:
 target=out/m
 code=run(['dotnet','run','--no-build','--project',str(project),'--','--reverse-fixture',str(root/'Server'),str(root/'tests/fixtures/ar02-reverse'/f'{m}.json'),str(target)],m+'.log')
 data=json.loads((target/'comparison.json').read_text()) if (target/'comparison.json').exists() else None
 summary['modules'].append({'module':m,'status':'Passed' if code==0 and data is not None else 'Failed','exitCode':code,'generatedFiles':len(data['Files']) if data else len(list((target/'generated').rglob('*.*'))) if target.exists() else 0,'formOrderMatches':data.get('ReferenceOrderMatches') if data else None})
 if data:
  rows.extend({'Module':m,**f} for f in data['Files'])
 record()
with (out/'comparison.csv').open('w',newline='',encoding='utf8') as f:
 w=csv.DictWriter(f,fieldnames=['Module','TemplateId','RelativePath','Status','GeneratedSha256','ReferenceSha256']);w.writeheader();w.writerows(rows)
summary['status']='Passed' if len(rows)==92 and all(m['status']=='Passed' for m in summary['modules']) and all(r['Status']!='MissingReference' for r in rows) else 'Failed or incomplete';record();print(out/'summary.json');sys.exit(0 if summary['status']=='Passed' else 1)
