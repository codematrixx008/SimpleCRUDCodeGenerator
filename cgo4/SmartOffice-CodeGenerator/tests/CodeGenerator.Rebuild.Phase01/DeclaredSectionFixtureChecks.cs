using System.Text.Json;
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
            var output=await engine.RenderAsync(normalized);
            if(output.Count(f=>f.TemplateId is "SG01" or "SG03")!=2 || output.Count(f=>f.TemplateId=="SG01CSS")!=1 || output.Any(f=>f.TemplateId is not ("SG01" or "SG03" or "SG01CSS" or "SG03CSS")) || output.Any(f=>f.RelativePath.EndsWith(".tsx")&&f.Content.Contains("<style>")) || !output.SequenceEqual(await engine.RenderAsync(normalized)))throw new InvalidOperationException("Expected deterministic SG01 and SG03 with owned CSS companions only.");
            // Declared schema is imported, so unused owner dropdowns and omitted-new-schema
            // settings are not generation diagnostics. Selected control validation stays strict.
            columns[1].ControlType="DDL"; columns[1].ColumnHeader="Owner"; columns[1].IncludedInForm=true;
            columns[2].FormatJson="{\"format\":\"authored\"}";
            var reused=GenerationMetadataBuilder.Build(snapshot,pageId);
            var reusedForm=GenerationMetadataBuilder.Build(snapshot with {Layout=new(form,columns),LinkedDesigns=[new(ownerId,new(owner,columns),table),new(pageId,new(definition,columns),table)]},formId);
            if(reused.ReviewNotes.Any(n=>n.StartsWith("D023")) || reusedForm.ReviewNotes.Any(n=>n.StartsWith("D023")))
                throw new InvalidOperationException("Unused owner fields or imported schema produced irrelevant omission diagnostics.");
            if(!output.SequenceEqual(await engine.RenderAsync(reused)))throw new InvalidOperationException("Diagnostic relevance changed declared source bytes.");
            columns[2].ControlType="DDL";
            try { _=GenerationMetadataBuilder.Build(snapshot,pageId); throw new Exception("Selected dropdown without options accepted."); }
            catch(InvalidOperationException e) when(e.Message.Contains("Unsupported Add/Edit field")) { }
            columns[2].ControlType="TXT"; columns[2].FormatJson=null;
            columns[1].ControlType=null; columns[1].ColumnHeader=null; columns[1].IncludedInForm=null;
            Console.WriteLine("PASS selected-control diagnostics and reused-schema relevance " + name);
            // SQL review output verifies existing specialized registrations; it must never insert them.
            var sqlDoc=definition with {
                AppGridSources=[new(gridId+2000,gridId,tableId,null,null)],
                AppGridColumns=[new(gridId,pk,"Id",0,true,false,"integer",null,null,null,null,null,false,null,null,null,null)]
            };
            var sql=CommittedMetadataSql.Build(snapshot with {Layout=new(sqlDoc,columns)},normalized).Content;
            if(sql.Contains("INSERT dbo.[AppGrids]") || sql.Contains("INSERT dbo.[AppGridSources]") || sql.Contains("INSERT dbo.[AppGridColumns]") || !sql.Contains("Required registered AppGrids metadata differs or is missing.")) throw new InvalidOperationException("Specialized grid must be an existing-registration prerequisite.");
            var list=output.Single(f=>f.TemplateId=="SG01");var editor=output.Single(f=>f.TemplateId=="SG03");
            if(!list.Content.Contains(JsonSerializer.Serialize(context)+":String(parentId)") || !list.Content.Contains(JsonSerializer.Serialize(ownerWire)) || !editor.Content.Contains(name.ToUpperInvariant()+"_SCHEMA as DeclaredSchema") || !list.RelativePath.Contains("/"+module+"/sections/"))throw new InvalidOperationException("Declared fixture token/output mismatch.");
            // Same declared design hosted by two unrelated Standard parent fixtures.
            var parentTableId=tableId-10;var parentPk=parentTableId*10+1;var displayId=parentPk+1;
            var hostPageId=pageId+3;var parentTab=poly?7200:7100;var hostGrid=poly?1662:1562;
            var parentName=poly?"Campus":"Warehouse";var displayWire=poly?"campusCaption":"warehouseLabel";
            var parentTable=new AppTable{TableId=parentTableId,TableName=parentName,PrimaryKeyColumnId=parentPk,IsStandardGridSource=true};
            AppColumn[] parentColumns=[new(){TableId=parentTableId,ColumnId=parentPk,ColumnName="RecordId",DataType="integer",SqlDataType="int"},
                new(){TableId=parentTableId,ColumnId=displayId,ColumnName=poly?"CampusCaption":"WarehouseLabel",FieldName=displayWire,DataType="text",SqlDataType="nvarchar",Length=100,IsHidden=true},
                new(){TableId=parentTableId,ColumnId=parentPk+2,ColumnName="Title",FieldName="title",DataType="text",SqlDataType="nvarchar",Length=100,ControlType="TXT",IncludedInForm=true}];
            var binding=new Dictionary<string,object?>{{"ComponentDesignPageID",pageId},{"ParentColumnID",parentPk},{"RelatedColumnID",pk+1},{"ParentDisplayColumnID",displayId},{"AllowAdd",true},{"AllowEdit",true},{"AllowDelete",true},{"RequireSavedParent",true},{"RefreshAfterSave",true},{"RefreshAfterDelete",true}};
            if(poly)binding["OwnerTypeBinding"]=new{RelatedColumnID=pk+3,EntityTypeCode="FIXTURE"};
            DesignerLayoutProperty DisplaySetting() => new(17,JsonSerializer.SerializeToElement(new{RelatedGrid=binding}));
            var hostDoc=new DesignerDocument(3,new(){[hostPageId.ToString()]="offline-host-fixture"},
                [new(hostPageId,parentName,parentName,parentName.ToLowerInvariant(),parentTableId,false,null,true)],
                new([new(parentTab,"Parent","Parent","Tab",0,null,null,false,true)],[new(parentTab+1,"List","List","List",0,null,hostGrid,true,true),new(parentTab+2,"Detail","Detail","Detail",1,1,null,true,true)]),
                [new(51,"main","Main","Form",1,null,0,false,true,true),new(52,"records","Records","Grid",null,gridId,1,false,true,true)],
                new(parentColumns.Select(c=>new DesignerColumn(c.ColumnId,c.TableId)).ToArray()),
                [new(10,"Page",null,hostPageId,null,null,null,0,null,null,null,null),new(11,"Tab",10,null,parentTab,null,null,0,null,null,null,null),
                 new(12,"Tab",11,null,parentTab+1,null,null,0,null,null,null,null),new(13,"Tab",11,null,parentTab+2,null,null,1,null,null,null,null),
                 new(15,"Section",13,null,null,51,null,0,1,1,1,12),new(16,"Control",15,null,null,null,parentPk+2,0,1,1,1,12),new(17,"Section",13,null,null,52,null,1,2,1,1,12)],
                [new(10,JsonSerializer.SerializeToElement(new{LayoutUnits=12})),new(15,JsonSerializer.SerializeToElement(new{SectionColumns=12})),DisplaySetting()],
                [new(hostGrid,parentTableId,parentPk,parentTab+2,1,"Standard",null),grid],
                [new(hostGrid,parentPk,"Id",0,true,false,"integer",null,null,null,null,null,false,null,null,null,null),new(hostGrid,parentPk+2,"Title",1,false,true,"text",null,null,null,null,null,true,null,null,null,null)],
                [new(hostGrid+2000,hostGrid,parentTableId,null,null)],[]);
            var hostSnapshot=new AppGenerationSnapshot(new(hostDoc,parentColumns),parentTable,[],[new(pageId,new(definition,columns),table),new(ownerId,new(owner,columns),table),new(formId,new(form,columns),table)]);
            AppGenerationSnapshot WithBinding()=>hostSnapshot with {Layout=new(hostDoc with {AppLayoutProperties=hostDoc.AppLayoutProperties.Select(p=>p.LayoutID==17?DisplaySetting():p).ToArray()},parentColumns)};
            var hostModel=GenerationMetadataBuilder.Build(hostSnapshot,hostPageId);
            if(hostModel.RelatedSections!.Single().ParentDisplayColumnId!=displayId || hostModel.Fields.Single(f=>f.ColumnId==displayId).VisibleFormControl)throw new InvalidOperationException("Hidden display metadata resolution failed.");
            parentColumns[2].ColumnHeader="Title";
            parentColumns[2].FormatJson="{\"format\":\"unverified\"}";
            var generatedSchemaReview=GenerationMetadataBuilder.Build(hostSnapshot,hostPageId);
            if(!generatedSchemaReview.ReviewNotes.Any(n=>n.StartsWith("D023")) || !generatedSchemaReview.ReviewNotes.Any(n=>n.StartsWith("D029")) || generatedSchemaReview.Fields.Single(f=>f.ColumnId==parentPk+2).FormSchema is not null)
                throw new InvalidOperationException("Newly generated schemas must retain unsupported-settings diagnostics and binding protection.");
            parentColumns[2].FormatJson=null; parentColumns[2].ColumnHeader=null;
            var hostOutput=await engine.RenderAsync(hostModel);
            if(!hostOutput.Single(f=>f.TemplateId=="R05").Content.Contains($"ownerName={{savedParentDisplay?.[{displayId}] ?? undefined}}") || !hostOutput.Single(f=>f.TemplateId=="R07").Content.Contains($"{displayId}: record.{displayWire}"))throw new InvalidOperationException("Saved owner display token/output mismatch.");
            var hostForm=hostOutput.Single(f=>f.TemplateId=="R05").Content;
            if(!hostForm.Contains("<UnavailableOwnerSectionGrid gridId={"+gridId+"}") || !hostForm.Contains("savedParentId > 0") || !hostForm.Contains("appSectionId={52} layoutId={17}"))
                throw new InvalidOperationException("Create/Edit related section availability or placement mismatch.");
            binding["AllowAdd"]=false; binding["AllowDelete"]=false;
            var restricted=await engine.RenderAsync(GenerationMetadataBuilder.Build(WithBinding(),hostPageId));
            var restrictedForm=restricted.Single(f=>f.TemplateId=="R05").Content;
            if(!restrictedForm.Contains("sectionMutationVisibility={{ add: false, edit: true, delete: false }}") || !restrictedForm.Contains("allowAdd={false}") || !restrictedForm.Contains("allowDelete={false}") || !restrictedForm.Contains("hasDownloadExports={true}"))
                throw new InvalidOperationException("Unavailable grid must preserve mutation visibility and declared export presentation.");
            binding["AllowAdd"]=true; binding["AllowDelete"]=true;
            foreach(var invalid in new[]{parentPk,pk,9999999}){
                binding["ParentDisplayColumnID"]=invalid;
                try { _=GenerationMetadataBuilder.Build(WithBinding(),hostPageId); throw new Exception("Invalid display accepted."); }
                catch(InvalidOperationException e) when(e.Message.Contains("Parent display field")) { }
            }
            binding.Remove("ParentDisplayColumnID");
            var omitted=await engine.RenderAsync(GenerationMetadataBuilder.Build(WithBinding(),hostPageId));
            if(omitted.Single(f=>f.TemplateId=="R05").Content.Contains("savedParentDisplay"))throw new InvalidOperationException("Omitted display should not emit a binding.");
            // Regression for the actual Designer flow: the registered reusable grid lives on a third child.
            var extra = hostDoc.AppTabs.ChildTabs[1] with { TabID=parentTab+3, TabName="Auxiliary", TabTitle="Other Rows", SortOrder=2 };
            var multiDoc = hostDoc with {
                AppTabs=hostDoc.AppTabs with { ChildTabs=hostDoc.AppTabs.ChildTabs.Append(extra).ToArray() },
                AppLayoutMappings=hostDoc.AppLayoutMappings.Select(l=>l.LayoutID==17 ? l with { ParentLayoutID=18, RowNo=1 } : l)
                    .Append(hostDoc.AppLayoutMappings.Single(l=>l.LayoutID==13) with { LayoutID=18, TabID=extra.TabID, PositionIndex=2 }).ToArray()
            };
            var multi=GenerationMetadataBuilder.Build(hostSnapshot with {Layout=new(multiDoc,parentColumns)},hostPageId);
            var multiFiles=await engine.RenderAsync(multi);
            if(multi.DetailTabId!=parentTab+2 || multi.AdditionalDetailTabs?.Single().TabId!=extra.TabID ||
               !multiFiles.Single(f=>f.TemplateId=="R02").Content.Contains("routeKey: 'tab-"+extra.TabID+"'") ||
               !multiFiles.Single(f=>f.TemplateId=="R05").Content.Contains("activeChildId === "+extra.TabID) ||
               multiFiles.Count(f=>f.TemplateId=="SG01")!=1)
                throw new InvalidOperationException("Additional Detail tab lost its identity, layout or reusable dependency.");
            var hiddenTabDoc=multiDoc with {AppTabs=multiDoc.AppTabs with {ChildTabs=multiDoc.AppTabs.ChildTabs.Select(t=>t.TabID==extra.TabID?t with {IsVisible=false}:t).ToArray()}};
            var hiddenOutput=await engine.RenderAsync(GenerationMetadataBuilder.Build(hostSnapshot with {Layout=new(hiddenTabDoc,parentColumns)},hostPageId));
            if(!hiddenOutput.Single(f=>f.TemplateId=="R02").Content.Contains("access: { view: false }"))
                throw new InvalidOperationException("Hidden additional Detail tab became visible in the generated application.");
            var unsupportedForm=multiDoc with {AppLayoutMappings=multiDoc.AppLayoutMappings.Select(l=>l.LayoutID==15?l with {ParentLayoutID=18}:l).ToArray()};
            try { _=GenerationMetadataBuilder.Build(hostSnapshot with {Layout=new(unsupportedForm,parentColumns)},hostPageId); throw new Exception("Unsupported multi-form composition accepted."); }
            catch(InvalidOperationException e) when(e.Message.Contains("validated reusable SectionList placements only")) { }
            // Related-only host remains usable for existing records; no invented input fields.
            var relatedOnly=multiDoc with {AppLayoutMappings=multiDoc.AppLayoutMappings.Where(l=>l.LayoutID!=16).ToArray()};
            _=await engine.RenderAsync(GenerationMetadataBuilder.Build(hostSnapshot with {Layout=new(relatedOnly,parentColumns)},hostPageId));
            var ambiguous=multiDoc with {AppTabs=multiDoc.AppTabs with {ChildTabs=multiDoc.AppTabs.ChildTabs.Select(t=>t.TabID==extra.TabID?t with {TabType="List"}:t).ToArray()}};
            try { _=GenerationMetadataBuilder.Build(hostSnapshot with {Layout=new(ambiguous,parentColumns)},hostPageId); throw new Exception("Ambiguous List accepted."); }
            catch(InvalidOperationException e) when(e.Message.Contains("One active List")) { }
            Console.WriteLine("PASS additional Detail tab, related-only host and ambiguous List rejection "+name);
            Console.WriteLine("PASS native declared section and owner display "+name);
        }
    }
}
