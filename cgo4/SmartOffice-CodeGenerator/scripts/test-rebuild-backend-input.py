"""Focused source guards + independent JSON/merge acceptance oracle. NOT execution of C# or Scriban."""
from pathlib import Path
import re,json
root=Path(__file__).resolve().parents[1]; server=root/'Server'; cg=server/'CodeGeneration'
reader=(server/'Templates/StandardCrud/Backend/RequestReader.sbn').read_text(); rules=(server/'Templates/StandardCrud/Backend/WriteRules.sbn').read_text(); tokens=(cg/'TokenBuilders/BackendInputTokenBuilder.cs').read_text(); b03=(cg/'TokenBuilders/BackendTokenBuilder.cs').read_text(); metadata=(cg/'Metadata/GenerationMetadataBuilder.cs').read_text()
assert all(x in reader for x in ['MasterDataJsonReader(input, "{{ entity_key }}", CreateFields)','MasterDataJsonReader(input, "{{ entity_key }}", PatchFields)','if (input.ValueKind != JsonValueKind.Object || !input.TryGetProperty','FieldChange<T>.Set(default)','token.Deserialize<T>()','double.IsFinite','float.IsFinite','Issue(shape.StructureIssue)','ReadVersion'])
assert all(x in tokens for x in ['f.FormCandidate','f.SqlIsNullable == true','f.SqlIsNullable != true','FormInitialValues.TryLiteral','if (!{variable}.IsSpecified)','command.{f.PropertyName}.IsSpecified ? command.{f.PropertyName}.Value : current.{f.PropertyName}','version.WireName','MasterDataScalarRules.Validate','decimal.Round','registered SQL precision or scale','Choose a valid option','PhoneNumberText.Normalize','RichTextSanitizer.Sanitize','Temporal write conversion requires a reviewed contract'])
assert 'f.RequestCSharpType.TrimEnd(\'?\') + "?"' in b03 and 'FieldChange<' in b03
assert 'MasterDataInputState' in rules and 'ThrowIfInvalid(Fields)' in rules and 'return Validate(new Create' in rules
assert not any(x in reader+rules for x in ['SqlConnection','IWriteExecutor','IWriteSession','ExecuteAsync','CommitAsync'])
assert 'D034' in metadata and 'D035' in metadata
print('PASS actual B08/B09/B03 source contract guards (no C# execution)')
# Separate oracle documents exact intended JSON behavior and checks edge inputs, not implementation execution.
class Pairs(list): pass
MISSING=object(); fields={'name':(str,False),'description':(str,True),'isActive':(bool,False),'quantity':(int,True)}
def oracle(text,create=False,versioned=False,default=True):
 obj=json.loads(text,object_pairs_hook=Pairs); errors={}; seen=set(); patch={}; version=None
 if not isinstance(obj,Pairs): return None,{},'shape'
 for k,v in obj:
  if k in seen or k not in fields and not (versioned and not create and k=='revisionToken'): return None,{},k
  seen.add(k)
  if k=='revisionToken': version=v if type(v) is str else None; continue
  t,allow=fields[k]
  if v is None and not allow or v is not None and type(v) is not t or k=='quantity' and v is not None and type(v) is int and not -32768<=v<=32767: errors[k]='token'
  else: patch[k]=v.strip() if type(v) is str else v
 if create and 'isActive' not in seen:
  if default: patch['isActive']=True
  else: errors['isActive']='default'
 return version,patch,errors
assert oracle('{"isActive":false,"quantity":0,"description":null}')[1]=={'isActive':False,'quantity':0,'description':None}
assert oracle('{}')[1]=={} and oracle('{"quantity":null}')[1]=={'quantity':None}
assert oracle('{"name":" Ada "}',create=True)[1]=={'name':'Ada','isActive':True}
assert oracle('{"isActive":false}',create=True)[1]['isActive'] is False
assert 'isActive' in oracle('{}',create=True,default=False)[2]
for payload,key in [('{"quantity":"0"}','quantity'),('{"quantity":32768}','quantity'),('{"isActive":0}','isActive'),('{"name":null}','name'),('{"isActive":null}','isActive'),('{"name":"A","name":"B"}','name'),('{"Name":"A"}','Name'),('{"recordId":3}','recordId'),('[]','shape')]: assert key in oracle(payload)[2],payload
assert oracle('{"revisionToken":"v1"}',versioned=True)[0]=='v1'
assert oracle('{"revisionToken":3}',versioned=True)[0] is None
assert oracle('{"revisionToken":"v1"}',versioned=True,create=True)[2]=='revisionToken'
assert oracle('{"revisionToken":"v1"}')[2]=='revisionToken'
current={'name':'Ada','description':'one','isActive':True,'quantity':2}; merged={**current,**oracle('{"description":null,"isActive":false,"quantity":0}')[1]}
assert merged=={'name':'Ada','description':None,'isActive':False,'quantity':0} and current['isActive'] is True
print('PASS independent acceptance oracle: absent/null/false/zero, strict token kind, range, duplicate/case/unknown, literal default, custom revision wire and merge (not generated C#)')
