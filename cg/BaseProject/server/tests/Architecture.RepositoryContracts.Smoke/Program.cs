using System.Reflection;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Modules.Departments;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Modules.Notes;
using ptsOffice.Api.Modules.Documents;
using ptsOffice.Api.Modules.AppChoices;

// No SQL calls, no host start. This tests the actual compiled interfaces and concrete mappings.
var assembly = typeof(IDepartmentRepository).Assembly;
var types = assembly.GetTypes();
var repositories = types.Where(t => t.IsClass && !t.IsAbstract && t.Name.EndsWith("Repository", StringComparison.Ordinal)).ToArray();
var ports = repositories.Select(t => types.Single(i => i.IsInterface && i.Namespace == t.Namespace && i.Name == "I" + t.Name)).ToArray();
int checks = 0;
void Check(bool condition, string text)
{
    if (!condition) throw new InvalidOperationException(text);
    checks++;
}
HashSet<string> Names(Type port) => port.GetInterfaces().Append(port)
    .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
    .Select(m => m.Name).ToHashSet(StringComparer.Ordinal);
// AR-01: one canonical primary interface for each repository.
Check(ports.Length == 30, "Unexpected application port inventory; review the matrix.");
foreach (var port in ports)
{
    Check(port.GetInterfaces().Length == 0, $"Non-flat port {port.FullName}");
    Check(port.GetMethods().Length > 0, $"Empty port {port.FullName}");
    var impl = types.Where(t => t.IsClass && !t.IsAbstract && port.IsAssignableFrom(t)).ToArray();
    Check(impl.Length == 1, $"Expected one production implementation of {port.FullName}");
    var expected = port.Name[1..];
    Check(impl[0].Name == expected, $"Noncanonical repository {impl[0].Name} for {port.Name}; expected {expected}");
    foreach (var contract in port.GetInterfaces().Append(port))
    {
        var map = impl[0].GetInterfaceMap(contract);
        Check(map.InterfaceMethods.Length == map.TargetMethods.Length, $"Incomplete interface map: {contract}");
        Check(map.TargetMethods.All(m => !m.IsAbstract), $"Abstract implementation: {contract}");
    }
}
Check(Names(typeof(IDepartmentRepository)).SetEquals(["GetAsync", "CreateAsync", "PatchAsync", "DeleteAsync", "GetForUpdateAsync"]), "Department pilot read and coordinated write contract");
Check(Names(typeof(IEmployeeRepository)).IsSupersetOf(["GetAsync", "GetPreviewAsync"]), "Employee owns the lightweight preview projection");
Check(!types.Any(t => t.Namespace == "ptsOffice.Api.Modules.RecordPreviews"), "Retired generic preview module must not return");
Check(Names(typeof(IEmployeeRepository)).Contains("AuthorizeAsync"), "Employee authorization is retained");
Check(!Names(typeof(IDocumentRepository)).Contains("DeleteAsync"), "Document uses authorized lifecycle, not generic delete");
Check(!Names(typeof(INoteRepository)).Contains("DeleteAsync"), "Note does not invent delete");
Check(Names(typeof(IAppChoiceRepository)).Contains("UsageAsync"), "AppChoice retains Usage");
Check(typeof(IDepartmentRepository).IsAssignableFrom(typeof(DepartmentRepository)), "Department implements canonical repository contract");
Check(!types.Any(t => t.IsInterface && t.Namespace?.StartsWith("ptsOffice.Api.Modules.", StringComparison.Ordinal) == true && (t.Name.EndsWith("Queries", StringComparison.Ordinal) || t.Name.EndsWith("WriteRepository", StringComparison.Ordinal))), "Retired split contracts absent");
foreach (var repo in repositories)
{
    var contracts = repo.GetInterfaces();
    Check(contracts.Count(c => c.Name == "I" + repo.Name) == 1, $"Primary repository contract: {repo.Name}");
    Check(contracts.All(c => c.Name == "I" + repo.Name || (repo.Name == "AccountRepository" && c.Name == "IAuthSessionStore") || (repo.Name == "GridRepository" && c.Name == "IGridExportReader")), $"Only approved boundary interfaces: {repo.Name}");
}

// AR-02 routing continuation: module controllers use services, and each moved
// method has the exact repository parameter and return types. No SQL is needed.
foreach (var controller in types.Where(t => typeof(Microsoft.AspNetCore.Mvc.ControllerBase).IsAssignableFrom(t)
    && t.Namespace?.StartsWith("ptsOffice.Api.Modules.", StringComparison.Ordinal) == true))
{
    Check(controller.GetConstructors().SelectMany(c => c.GetParameters())
        .All(p => !p.ParameterType.Name.EndsWith("Repository", StringComparison.Ordinal)),
        $"Controller must not inject repository: {controller.Name}");
}
var routing = new (string Repo, string Service, string[] Methods)[]
{
    ("ptsOffice.Api.Modules.Addresses.IAddressRepository", "ptsOffice.Api.Modules.Addresses.IAddressService", ["GetAsync", "ListAsync", "DistinctAsync", "ExportAsync"]),
    ("ptsOffice.Api.Modules.AppChoices.IAppChoiceRepository", "ptsOffice.Api.Modules.AppChoices.IAppChoiceService", ["GetAsync", "ListAsync", "OptionsAsync", "UsageAsync"]),
    ("ptsOffice.Api.Modules.AppChoicesGroups.IAppChoiceGroupRepository", "ptsOffice.Api.Modules.AppChoicesGroups.IAppChoiceGroupService", ["GetAsync", "ListAsync", "AllAsync", "ByKeyAsync"]),
    ("ptsOffice.Api.Modules.ApplicationLogs.IApplicationLogRepository", "ptsOffice.Api.Modules.ApplicationLogs.IApplicationLogService", ["HighWatermark", "Summary", "Reference", "Detail", "Related"]),
    ("ptsOffice.Api.Modules.Cities.ICityRepository", "ptsOffice.Api.Modules.Cities.ICityService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.Countries.ICountryRepository", "ptsOffice.Api.Modules.Countries.ICountryService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.Documents.IDocumentRepository", "ptsOffice.Api.Modules.Documents.IDocumentService", ["GetAsync", "ContentAsync", "VersionContentAsync", "LifecycleAsync"]),
    ("ptsOffice.Api.Modules.Employees.IEmployeeRepository", "ptsOffice.Api.Modules.Employees.IEmployeeService", ["GetPreviewAsync", "GetAsync"]),
    ("ptsOffice.Api.Modules.EntityTypes.IEntityTypeRepository", "ptsOffice.Api.Modules.EntityTypes.IEntityTypeService", ["GetAsync", "ListAsync"]),
    ("ptsOffice.Api.Modules.Notes.INoteRepository", "ptsOffice.Api.Modules.Notes.INoteService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.PhoneNumbers.IPhoneRepository", "ptsOffice.Api.Modules.PhoneNumbers.IPhoneService", ["GetAsync", "ListAsync", "DistinctAsync", "ExportAsync"]),
    ("ptsOffice.Api.Modules.Roles.IRoleRepository", "ptsOffice.Api.Modules.Roles.IRoleService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.Skills.ISkillRepository", "ptsOffice.Api.Modules.Skills.ISkillService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.States.IStateRepository", "ptsOffice.Api.Modules.States.IStateService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.Toolbar.IToolbarRepository", "ptsOffice.Api.Modules.Toolbar.IToolbarService", ["ReadAsync"]),
    ("ptsOffice.Api.Modules.Users.IUserSecurityRepository", "ptsOffice.Api.Modules.Users.IUserSecurityService", ["GetAsync"]),
    ("ptsOffice.Api.Modules.Users.IUserRepository", "ptsOffice.Api.Modules.Users.UserService", ["GetAsync"]),
};
foreach (var (repoName, serviceName, methods) in routing)
{
    var repoType = assembly.GetType(repoName, throwOnError: true)!;
    var serviceType = assembly.GetType(serviceName, throwOnError: true)!;
    foreach (var name in methods)
    {
        var repositoryMethod = repoType.GetMethod(name)!;
        var parameterTypes = repositoryMethod.GetParameters().Select(p => p.ParameterType).ToArray();
        var serviceMethod = serviceType.GetMethod(name, parameterTypes);
        Check(serviceMethod is not null && serviceMethod.ReturnType == repositoryMethod.ReturnType,
            $"Exact read contract: {serviceName}.{name}");
    }
}

Console.WriteLine($"PASS: {checks} compiled repository and service-routing contract checks for {ports.Length} ports. Runtime DI/SQL remain separate gates.");

await OptionsContractSmoke.RunAsync();
