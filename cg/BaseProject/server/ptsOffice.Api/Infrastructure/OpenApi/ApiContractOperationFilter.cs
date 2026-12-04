using System.Reflection;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.OpenApi.Any;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;
using ptsOffice.Api.Modules.Employees;
namespace ptsOffice.Api.Infrastructure.OpenApi;
public sealed class ApiContractOperationFilter : IOperationFilter
{
    public void Apply(OpenApiOperation operation,OperationFilterContext context)
    {
        var method=context.MethodInfo;var controller=method.DeclaringType;var route=context.ApiDescription.RelativePath??"";var verb=context.ApiDescription.HttpMethod??"GET";
        var unsafeMethod=verb is not ("GET" or "HEAD" or "OPTIONS");
        var anonymous=context.ApiDescription.ActionDescriptor.EndpointMetadata.OfType<IAllowAnonymous>().Any();
        var authorization=context.ApiDescription.ActionDescriptor.EndpointMetadata.OfType<IAuthorizeData>().ToArray();
        var bearer=authorization.Any(x=>x.Policy=="AppChoiceTranslationAdmin");
        operation.Summary??=method.Name+" — "+controller?.Name.Replace("Controller","");
        operation.Description=(operation.Description??"")+" Owner, active-account and operator checks are applied by the current API. Errors contain a safe message/code/reference where available.";
        if(!anonymous)operation.Security=[new OpenApiSecurityRequirement{[new OpenApiSecurityScheme{Reference=new(){Type=ReferenceType.SecurityScheme,Id=bearer?"LocalizationBearer":"CookieSession"}}]=Array.Empty<string>()}];
        if(unsafeMethod&&!bearer)
        {
            operation.Parameters??=[];operation.Parameters.Add(new(){Name="X-CSRF-Token",In=ParameterLocation.Header,Required=true,Schema=new(){Type="string",Default=new OpenApiString("Swagger UI replaces this placeholder")},Description="Current /api/auth/antiforgery token; Swagger's same-origin interceptor fetches this for each write, including anonymous login/logout/reset."});
        }
        void Response(string status,string description,OpenApiSchema? schema=null){operation.Responses[status]=new(){Description=description,Content=schema is null?new Dictionary<string,OpenApiMediaType>():new Dictionary<string,OpenApiMediaType>{{"application/json",new(){Schema=schema}}}};}
        Response("400","Malformed input or failed request verification.");
        if(!anonymous) {Response("401","Session expired, revoked or missing.");Response("403","Owner/operator policy denies this operation.");}
        if(unsafeMethod){Response("409","Stale rowVersion or conflicting state, where checked by this operation.");Response("422","Field or business validation failure.");}
        if(route.Contains('{'))Response("404","Record unavailable in the authorized scope.");
        if(route.StartsWith("api/auth/"))
        {
            if(method.Name=="AntiforgeryToken")Response("200","Antiforgery request token.",ApiContractExamples.Object(("token","string")));
            if(method.Name is "Me" or "Login")Response("200","Safe current-account projection.",ApiContractExamples.Object(("userId","integer"),("userCode","string"),("displayName","string"),("employeeId","integer")));
            if(method.Name=="Login"){Response("401","Sign-in rejected.");Response("429","Authentication rate limit exceeded.");}
            if(method.Name is "Activate" or "ResetPassword" or "Logout"){operation.Responses.Remove("200");Response("204","Completed; no response body.");}
            if(method.Name=="ForgotPassword"){operation.Responses.Remove("200");Response("202","Generic recovery acknowledgement without account disclosure.",ApiContractExamples.Object(("message","string")));}
        }
        if (controller?.Name == "AccountPreferencesController")
        {
            operation.Parameters ??= [];
            operation.Parameters.Add(new()
            {
                Name = "X-Preference-Account", In = ParameterLocation.Header,
                Schema = new() { Type = "string" },
                Description = "Optional expected authenticated UserId; current UI sends it. A mismatch returns 409."
            });
            Response("409", "The expected preference account differs from the authenticated account.");
            if (verb == "GET") Response("304", "Preference snapshot unchanged.");
            foreach (var status in new[] { "200", "304" })
                if (operation.Responses.TryGetValue(status, out var preferenceResponse))
                {
                    preferenceResponse.Headers ??= new Dictionary<string, OpenApiHeader>();
                    preferenceResponse.Headers["X-Preference-Account"] = new()
                    {
                        Schema = new() { Type = "string" }, Description = "Authenticated preference account UserId."
                    };
                }
        }
        if(controller?.Name=="GridPreferencesController"&&verb is "PUT" or "DELETE")operation.Parameters.Add(new(){Name="If-Match",In=ParameterLocation.Header,Schema=new(){Type="string"},Description="Existing OverrideVersion (base64); mandatory when replacing/removing an existing override."});
        if(controller?.Name=="EmployeesController" && method.Name=="Preview")
        {
            operation.Description+=" Supported GET: /api/record-previews/employees/{id}?view=employee-summary. Explicit GET endpoint; other HTTP methods are not supported.";
            operation.Parameters.Add(new(){Name="view",In=ParameterLocation.Query,Required=true,Schema=new(){Type="string",Enum=[new OpenApiString("employee-summary")]}});
        }
        if(controller?.Name=="UserRolesController"&&method.Name=="Assign") {operation.Responses.Remove("200");Response("201","Role assignment created.",context.SchemaGenerator.GenerateSchema(typeof(ptsOffice.Api.Modules.Users.UserRoleDto),context.SchemaRepository));}
        if(controller?.Name=="GridController")
        {
            var envelope=ApiContractExamples.Object(("Schema","object"),("Data","object"));envelope.AdditionalPropertiesAllowed=true;foreach(var property in envelope.Properties.Values)property.AdditionalPropertiesAllowed=true;
            Response("200","GridId stored-procedure envelope. Schema and Data retain PascalCase. Query Data includes PageNumber/PageSize/TotalCount/TotalPages/Rows; rows are keyed by numeric ColumnId strings. Chooser/Distinct/Export retain their operation-specific envelope.",envelope);
        }
        foreach(var response in operation.Responses.Where(x=>x.Key is "400" or "409" or "422"))
            response.Value.Content["application/json"]=new(){Schema=ApiContractExamples.Error()};
        if (controller?.Name == "EmployeesController" && method.Name == "Preview")
        {
            Response("200", "Lightweight Employee preview; private, no-store.", context.SchemaGenerator.GenerateSchema(typeof(RecordPreviewDocument), context.SchemaRepository));
            foreach (var status in new[] { "400", "404" })
                operation.Responses[status].Content = new Dictionary<string, OpenApiMediaType>
                {
                    ["application/problem+json"] = new() { Schema = context.SchemaGenerator.GenerateSchema(typeof(RecordPreviewProblem), context.SchemaRepository) }
                };
        }
        if(route is "api/auth/login" or "api/auth/activate" or "api/auth/reset-password")
            operation.Description += " Obtain a fresh credential challenge and submit the RSA-OAEP/AES-GCM envelope. See docs/CREDENTIAL_SECURITY_PLAN.md. Plaintext is rejected.";
        var bodyParameter=method.GetParameters().FirstOrDefault(p=>p.ParameterType==typeof(JsonElement));
        if(bodyParameter is not null)
        {
            OpenApiSchema schema;
            if(controller?.Name=="GridController")schema=ApiContractExamples.Grid(method.Name);
            else schema=DynamicWrite(controller!,method.Name,context);
            operation.RequestBody=new(){Required=true,Content=new Dictionary<string,OpenApiMediaType>{{"application/json",new(){Schema=schema}}}};
        }
        // IActionResult hides many existing typed repositories from ApiExplorer. Document safe DTOs only.
        var dtoName=controller?.Name switch {"EmployeesController"=>"EmployeeDto","UsersController"=>"UserDto","RolesController"=>"RoleDto","DepartmentsController"=>"DepartmentDto","CountriesController"=>"CountryDto","StatesController"=>"StateDto","CitiesController"=>"CityDto","SkillsController"=>"SkillDto","PhonesController"=>"PhoneDto","PhoneNumbersController"=>"PhoneDto","AddressesController"=>"AddressDto",_=>null};
        var dto=dtoName is null?null:typeof(EmployeeDto).Assembly.GetTypes().FirstOrDefault(t=>t.Name==dtoName);
        if(dto is not null&&method.Name is "Get" or "Create" or "Patch")
        {
            var status=method.Name=="Create"?"201":"200";if(status=="201")operation.Responses.Remove("200");Response(status,"Saved/current safe record.",context.SchemaGenerator.GenerateSchema(dto,context.SchemaRepository));
        }
        if(controller?.Name=="DocumentsController"&&method.Name is "Create" or "Replace")
        {
            operation.RequestBody=new(){Required=true,Content=new Dictionary<string,OpenApiMediaType>{{"multipart/form-data",new(){Schema=ApiContractExamples.DocumentMultipart(method.Name=="Replace")}}}};
            if(method.Name=="Create"&&operation.Responses.Remove("200",out var response))operation.Responses["201"]=response;
        }
        if(controller?.Name=="DocumentsController"&&method.Name=="Batch")
        {
            operation.Description+=" RAW STREAMING MULTIPART: manifest must be first (JSON array of 1..5 {clientFileId: UUID,title: string}); each subsequent part is named file_<clientFileId>. Use the exact FormData recipe in docs/API_DOCUMENTATION.md; standard Swagger forms cannot express dynamic part names/order. Stable IDs make retries idempotent. HTTP 200 includes per-file succeeded/failed results.";
            operation.RequestBody=new(){Required=true,Content=new Dictionary<string,OpenApiMediaType>{{"multipart/form-data",new(){Schema=new(){Type="object",AdditionalPropertiesAllowed=true,Description="Ordered raw multipart; see operation description and executable recipe. No files[] field is accepted."}}}}};
        }
        if(method.Name=="Upload"&&route.StartsWith("api/employee-files"))
        {
            operation.Responses.Remove("200");Response("201","Staged profile asset, not yet attached to Employee Save.",ApiContractExamples.Object(("fileId","integer"),("fileName","string"),("contentType","string"),("fileSize","integer")));
        }
        if(method.Name is "Content" or "VersionContent" || route=="api/exports/download")
        {
            operation.Responses["200"]=new(){Description="Authorized binary content. Content-Disposition supplies the safe download filename.",Content=new Dictionary<string,OpenApiMediaType>{{route=="api/exports/download"?"text/csv":"application/octet-stream",new(){Schema=new(){Type="string",Format="binary"}}}},Headers=new Dictionary<string,OpenApiHeader>{{"Content-Disposition",new(){Schema=new(){Type="string"}}}}};
            if (route == "api/exports/download")
            {
                foreach (var mime in new[] { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/pdf" })
                    operation.Responses["200"].Content[mime] = new() { Schema = new() { Type = "string", Format = "binary" } };
                Response("404", "GridId is not approved for export or the owner is unavailable.");
            }
            if(method.Name=="VersionContent")Response("410","Retained bytes are unavailable.");
        }
    }
    private static OpenApiSchema DynamicWrite(Type controller,string action,OperationFilterContext context)
    {
        if(controller.Name=="EmployeesController")
        {
            var source=context.SchemaGenerator.GenerateSchema(typeof(EmployeeDto),context.SchemaRepository);
            var dto=context.SchemaRepository.Schemas[source.Reference.Id];
            var excluded=new HashSet<string>{"employeeId","createdUtc","createdByUserId","modifiedUtc","modifiedByUserId","recordedAt","externalGuid"};
            var schema=new OpenApiSchema{Type="object",AdditionalPropertiesAllowed=false,Properties=dto.Properties.Where(p=>!excluded.Contains(p.Key)&&(action=="Patch"||p.Key!="rowVersion")).ToDictionary(p=>p.Key,p=>p.Value)};
            if(action=="Patch")schema.Required.Add("rowVersion");
            else foreach(var field in new[]{"employeeCode","fullName","description","email","quantity","salaryAmount","salaryCurrencyId","growthPercent","statusChoiceId"})schema.Required.Add(field);
            schema.Description="Only writable Employee fields. INT references; decimal/large-reference values may be sent as invariant strings. RowVersion is mandatory on PATCH. UTC storage and current validation rules are unchanged.";
            return schema;
        }
        if(controller.Name=="DocumentsController")
        {
            var schema=ApiContractExamples.Object(("title","string"),("documentTypeChoiceId","integer"),("rowVersion","string"));schema.Required.Add("rowVersion");schema.Properties["documentTypeChoiceId"].Nullable=true;return schema;
        }
        if(controller.Name=="NotesController")
        {
            var schema=ApiContractExamples.Object(("subject","string"),("noteHtml","string"),("rowVersion","string"));schema.Required.Add("rowVersion");return schema;
        }
        if(controller.Name is "PhonesController" or "PhoneNumbersController" or "AddressesController")
        {
            var phone=controller.Name!="AddressesController";
            var schema=phone?ApiContractExamples.Object(("employeeId","integer"),("phoneType","string"),("dial","boolean"),("fullPhone","string"),("remarks","string")):ApiContractExamples.Object(("entityTypeId","integer"),("entityId","string"),("addressType","string"),("completeAddress","string"),("map","boolean"));
            if(action=="Create")foreach(var key in schema.Properties.Keys)schema.Required.Add(key);
            else {schema.Properties.Remove(phone?"employeeId":"entityId");if(!phone)schema.Properties.Remove("entityTypeId");}
            schema.Description="Existing related-record parser; owner fields are immutable on PATCH.";return schema;
        }
        if(controller.Name=="UserRolesController")
        {
            var schema=action=="Assign"?ApiContractExamples.Object(("roleId","integer")):ApiContractExamples.Object(("assignmentIds","array"));
            foreach(var key in schema.Properties.Keys)schema.Required.Add(key);
            if(action!="Assign"){schema.Properties["assignmentIds"].Items=new(){Type="integer",Format="int32"};schema.Properties["assignmentIds"].MaxItems=100;}return schema;
        }
        if(controller.Name=="GridPreferencesController")
        {
            var schema=ApiContractExamples.Object(("VisibleColumnIds","array"),("Widths","object"));schema.Required.Add("VisibleColumnIds");schema.Properties["VisibleColumnIds"].Items=new(){Type="integer",Format="int32"};schema.Properties["VisibleColumnIds"].MinItems=1;schema.Properties["VisibleColumnIds"].UniqueItems=true;
            schema.Properties["Widths"].AdditionalProperties=new(){Type="integer",Minimum=40,Maximum=2000};schema.Properties["Widths"].AdditionalPropertiesAllowed=true;
            schema.Description="PascalCase wire names. If-Match carries the existing OverrideVersion when replacing an override.";return schema;
        }
        if(controller.Name=="AccountPreferencesController")
        {
            var schema=ApiContractExamples.Object(("ui.language","string"),("format.date","string"),("format.time","string"),("format.timeZone","string"),("format.numericAlignment","string"),("grid.density","string"),("grid.verticalAlign","string"),("grid.cellWrap","boolean"),("grid.horizontalLines","boolean"),("grid.verticalLines","boolean"),("notification.quietHours","string"));
            foreach (var property in schema.Properties.Values) property.Nullable = true;
            schema.Properties["notification.quietHours"].Description = "off or HH:mm-HH:mm; null removes the user override.";
            schema.Description = "Partial account preference object; null removes an override. Existing option validation and app-level override eligibility apply.";
            return schema;
        }
        if(controller.Name=="SkillsController")
        {
            var schema=ApiContractExamples.Object(("code","string"),("name","string"),("isActive","boolean"),("applicationAreas","array"));
            schema.Properties["applicationAreas"].Items=new(){Type="string",Enum=[new OpenApiString("web"),new OpenApiString("desktop"),new OpenApiString("mobile"),new OpenApiString("data"),new OpenApiString("operations")]};schema.Properties["applicationAreas"].MaxItems=5;schema.Properties["applicationAreas"].UniqueItems=true;
            if(action=="Create"){schema.Required.Add("code");schema.Required.Add("name");}return schema;
        }
        // These controllers already own write records. Use their types without exposing repository rows.
        var names=new Dictionary<string,string>{{"RolesController","RoleWrite"},{"DepartmentsController","DepartmentWrite"},{"CountriesController","CountryWrite"},{"StatesController","StateWrite"},{"CitiesController","CityWrite"},{"SkillsController","SkillWrite"},{"AppChoicesController","AppChoiceWrite"},{"AppChoicesGroupsController","AppChoiceGroupWrite"}};
        if(names.TryGetValue(controller.Name,out var name)&&controller.Assembly.GetTypes().FirstOrDefault(t=>t.Name==name) is {} type)
        {
            var reference=context.SchemaGenerator.GenerateSchema(type,context.SchemaRepository);
            var existing=context.SchemaRepository.Schemas[reference.Reference.Id];
            var schema=new OpenApiSchema{Type="object",AdditionalPropertiesAllowed=false,Properties=new Dictionary<string,OpenApiSchema>(existing.Properties),Required=action=="Patch"?new HashSet<string>():new HashSet<string>(existing.Required)};
            if(action=="Patch"&&controller.Name is "RolesController" or "DepartmentsController") {schema.Properties["rowVersion"]=new(){Type="string",Format="byte"};schema.Required.Add("rowVersion");}
            return schema;
        }
        return new(){Type="object",AdditionalPropertiesAllowed=true,Description="Dynamic JSON operation. The operation's existing parser defines allowed fields; consult the controller/README contract. Unknown/immutable fields are rejected where enforced. No generic repository/session projection is exposed."};
    }
}
