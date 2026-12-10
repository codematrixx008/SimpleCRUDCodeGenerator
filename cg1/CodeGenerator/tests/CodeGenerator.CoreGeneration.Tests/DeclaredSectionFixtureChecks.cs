using System.Text.Json;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;

// Native offline generator fixture. No business API or database execution.
internal static class DeclaredSectionFixtureChecks
{
    internal static async Task RunAsync(string server)
    {
        foreach(var (name, module, tableId, pageId, gridId, context, ownerWire, poly) in new[] {
            ("Shipment","shipment",9110,210000,1561,"warehouseOwner","warehouseKey",false),
            ("Enrollment","enrollment",9210,310000,1661,"campusKey","campusOwner",true) })
        {
            var pk=tableId*10+1; var ownerId=pageId+1; var formId=pageId+2;
            var table=new AppTable {TableId=tableId,TableName=name,PrimaryKeyColumnId=pk};
            AppColumn[] columns=[new(){TableId=tableId,ColumnId=pk,ColumnName="RecordId",DataType="integer",SqlDataType="int"},
                new(){TableId=tableId,ColumnId=pk+1,ColumnName="OwnerKey",FieldName=ownerWire,DataType=poly?"text":"integer",SqlDataType=poly?"nvarchar":"int"},
                new(){TableId=tableId,ColumnId=pk+2,ColumnName="Title",FieldName="title",ColumnHeader="Title",ControlType="TXT",DataType="text",SqlDataType="nvarchar",Length=100,IncludedInForm=true},
                new(){TableId=tableId,ColumnId=pk+3,ColumnName="OwnerKind",FieldName="ownerKind",DataType="integer",SqlDataType="int"}];
            var grid=new DesignerGrid(gridId,tableId,pk,null,1,"Specialized","FixtureOnly"+name);
            var model="model/"+name+"Model.ts";var hook="hooks/use"+name+"Session.ts";
            var query="data/"+module+".queries.ts";
            var deps=new List<Dictionary<string,object?>>();
            void Dep(string role,string path,string? symbol=null,params (string Key,object Value)[] extra)
            {
                var d=new Dictionary<string,object?>{{"Role",role},{"Path",path}};
                if(symbol is not null)d["Export"]=symbol;
                foreach(var (key,value) in extra)d[key]=value;
                deps.Add(d);
            }
            Dep("FormHook",hook,"use"+name+"Session"); Dep("FormSessionProps",hook,name+"SessionProps");
            Dep("FormSchema","config/"+module+".schema.ts",name.ToUpperInvariant()+"_SCHEMA");
            Dep("Stylesheet","sections/"+name+"Section.css",null,("CssPrefix","bs-"+module));
            Dep("EntityModel",model,name+"Entity"); Dep("FormValues",model,name+"Values");
            if(poly)Dep("EmptyValues",model,"empty"+name,("OwnerColumnID",pk+1),("OwnerTypeColumnID",pk+3));
            else Dep("EmptyValues",model,"empty"+name,("OwnerColumnID",pk+1));
            Dep("RecordService","data/"+module+".service.ts",name+"Service");
            Dep("DeleteMutation",query,"useDelete"+name+"Mutation",("OwnerArgument",poly?"owner":"warehouseOwner"));
            if(poly)Dep("OwnerHeaders",query,"ownerHeaders");
            var contexts=new List<SectionContextBinding>{new(context,"ParentKey","String")};
            if(poly)contexts.Add(new("campusKind","ResolvedOwnerTypeId","Int32"));
            DesignerDocument Doc(int id,string key,DesignerLayout[] mappings,DesignerLayoutProperty[] settings,DesignerSection[] sections,DesignerGrid[] grids) => new(3,new(){[id.ToString()]="offline-fixture"},
                [new(id,key,key,key,tableId,false,null,true)],new([],[]),sections,new(columns.Select(c=>new DesignerColumn(c.ColumnId,c.TableId)).ToArray()),mappings,settings,grids,[],[],[]);
            var owner=Doc(ownerId,module,[new(1,"Page",null,ownerId,null,null,null,0,null,null,null,null)],[],[],[]);
            var form=Doc(formId,name+"Edit",[new(11,"Popup",null,formId,null,null,null,0,null,null,null,null),new(12,"Section",11,null,null,21,null,0,1,1,1,12),new(13,"Control",12,null,null,null,pk+2,0,1,1,1,12)],
                [new(11,JsonSerializer.SerializeToElement(new{DesignPurpose="AddEdit",LayoutUnits=12})),new(12,JsonSerializer.SerializeToElement(new{SectionColumns=12}))],
                [new(21,"main","Main","Form",null,null,0,false,true,true)],[]);
            var definition=Doc(pageId,name+"Design",[new(31,"Component",null,pageId,null,null,null,0,null,null,null,null),new(32,"Section",31,null,null,41,null,0,1,1,1,12)],
                [new(31,JsonSerializer.SerializeToElement(new{DesignPurpose="Custom",ComponentName=name+"RecordsSection",OwningModulePageID=ownerId,AddEditDesignPageID=formId,ContextBindings=contexts,Dependencies=deps}))],
                [new(41,"records","Records","Grid",null,gridId,0,false,true,true)],[grid]);
            var snapshot=new AppGenerationSnapshot(new(definition,columns),table,[],[new(ownerId,new(owner,columns),table),new(formId,new(form,columns),table)]);
            // Historical identities never supply missing declarations. Same rule for unrelated fixtures.
            DesignerDocument WithoutDependencies(bool includeNumericContext) => definition with {
                AppLayoutProperties=[new(31,JsonSerializer.SerializeToElement(new {
                    DesignPurpose="Custom",ComponentName=name+"RecordsSection",OwningModulePageID=ownerId,
                    AddEditDesignPageID=formId,ContextBindings=includeNumericContext ? new[]{new SectionContextBinding(context,"ParentKey","Int32")} : Array.Empty<SectionContextBinding>()}))]
            };
            try { _=GenerationMetadataBuilder.Build(snapshot with { Layout=new(WithoutDependencies(false),columns) },pageId); throw new Exception("Missing declaration accepted."); }
            catch(InvalidOperationException e) when(e.Message.Contains("declare the supported numeric context")) { }
            var numericTable=new AppTable {TableId=tableId,TableName=name,PrimaryKeyColumnId=pk,IsStandardGridSource=true};
            var numericDefinition=SectionGridMetadata.ReadDefinition(snapshot with {Table=numericTable,Layout=new(WithoutDependencies(true),columns)},pageId);
            if(numericDefinition.ContextBindings is not {Length:1} || numericDefinition.ContextBindings[0].Name!=context) throw new InvalidOperationException("Numeric context did not come from metadata.");
            var normalized=GenerationMetadataBuilder.Build(snapshot,pageId);
            if(normalized.SectionPlans is not {Length:1} || normalized.SectionPlans[0].Definition.Dependencies is not {Length:>0})throw new InvalidOperationException("Declared fixture must not use historical registry.");
            var engine=new ModuleCodeGenerator(server);
            var output=await engine.RenderProjectDesignAsync(normalized);
            if(output.Count(f=>f.TemplateId is "SG01" or "SG03")!=2 || output.Count!=2 || !output.SequenceEqual(await engine.RenderProjectDesignAsync(normalized))) throw new InvalidOperationException("Expected deterministic declared section/form source without generated layout CSS.");
            if(output.Any(f=>f.RegisteredOwnership?.Kind!="Component")) throw new InvalidOperationException("Missing independent design ownership.");
        }
        Console.WriteLine("PASS declared component and popup renderer fixtures; authored host dependencies not executed.");
    }
}
