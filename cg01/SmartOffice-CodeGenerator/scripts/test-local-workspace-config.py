"""F04 V2 static contract checks; no historical data or generated artifacts."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding='utf-8')


def check(label, condition):
    assert condition, label
    print(f'PASS: {label}')


base = json.loads(read('Server/appsettings.json'))
dev = json.loads(read('Server/appsettings.Development.json'))
check('base settings fail closed', base['Workspaces'] == {
    'BootstrapSourceRoot': '', 'GenerationOnlyManagedRoot': '', 'EnableGenerationOnlyPublish': False, 'EnableFilesystem': False, 'ApprovedRoots': [], 'EnableLocalSetup': False,
    'EnableFreshTestApply': False, 'FreshApplyTestRoot': '', 'RegistrationDirectory': '', 'DefaultProjectRoot': '', 'DefaultOutputRoot': '', 'EnableOutputWindowsActions': False})
check('development setup needs no parent path', dev['Workspaces'] == {
    'EnableFilesystem': True, 'EnableLocalSetup': True, 'EnableGenerationOnlyPublish': True, 'EnableOutputWindowsActions': True})
check('no shipped database secret', base['ConnectionStrings']['DefaultConnection'] == '')
access = read('Server/Workspace/Services/WorkspaceAccessFilter.cs')
check('development, loopback, origin and enable checks retained', all(x in access for x in (
    '!environment.IsDevelopment()', 'Workspaces:EnableFilesystem', 'IPAddress.IsLoopback', 'Cors:AllowedOrigins')))
controller = read('Server/Workspace/Api/LocalWorkspaceSetupController.cs')
check('all setup endpoints use existing access filter', '[ServiceFilter(typeof(WorkspaceAccessFilter))]' in controller)
check('four dedicated setup endpoints', all(x in controller for x in ('[HttpGet]', '[HttpPost]', '[HttpPost("validate")]', '[HttpPost("select")]')))
paths = read('Server/Workspace/Services/WorkspacePathValidator.cs')
check('exact local approval, not parent grant', 'w.LocalApproval && string.Equals(w.RootPath, root, PathComparison)' in paths)
check('legacy explicitly configured roots retained', 'IsWithin(root, WorkspacePathResolver.ResolvePath(environment, p.Trim(), "ApprovedRoots"))' in paths)
check('volume, generator, protected directories, links and traversal guarded', all(x in paths for x in (
    'Path.GetPathRoot(root)', 'IsWithin(root, generator)', 'IsWithin(generator, root)', 'ProtectedSegments', 'CheckAncestors(root)', 'PATH_LINK', 'PATH_CASE_COLLISION', 'SOURCE_PATH')))
service = read('Server/Workspace/Services/WorkspaceService.cs')
check('normal and local registration have distinct validation path', 'ValidateCore(request, false)' in service and 'ValidateCore(request, true)' in service)
check('target validation still requires existing layout or empty New target', all(x in service for x in ('WORKSPACE_NOT_EMPTY', 'client/src', 'client/package.json', 'server/ptsOffice.Api/ptsOffice.Api.csproj', 'ReadPortableIdentity(root)')))
local = read('Server/Workspace/Services/LocalWorkspaceSetupService.cs')
check('local API preserves three required properties and adds optional output storage', 'record LocalWorkspaceRequest(string Name, string RootPath, string Mode, string? OutputStorage = null)' in local and 'Mode is "New" or WorkspaceModes.GenerationOnly ? WorkspaceTargetContract.BaseProject : WorkspaceTargetContract.Current' in local)
check('validation does not register or activate', 'var validation = workspaces.ValidateLocal(request.ToRegistration());' in local and 'store.EnsureWritable();' in local and 'return validation;' in local)
check('save revalidates and activates; restore checks target availability', all(x in local for x in ('workspaces.RegisterLocal', 'return Select(workspace.WorkspaceId)', 'store.SaveActiveId(id)', 'active = ReadAvailable(id)', 'missing or has moved')))
store = read('Server/Workspace/Services/WorkspaceStore.cs')
check('local approval and active selection persist atomically', all(x in store for x in ('LocalApproval = true', 'active-workspace.txt', 'AtomicBytes(path, System.Text.Encoding.UTF8.GetBytes(id))')))
ui = read('src/workspace/WorkspaceConfigurationPage.tsx')
check('only approved visible inputs', all(x in ui for x in ('Code Generator', 'Project name', 'Project mode', 'Project location', 'Test Configuration', 'Save &amp; Continue')) and not any(x in ui for x in ('Target contract', 'Metadata scope', 'Git repositories root', 'DefaultConnection')))
check('edits invalidate test, save requires successful validation', 'setValidation(null)' in ui and 'disabled={busy || !validation}' in ui)
check('select registered targets through local API', 'workspaceApi.selectLocal(item.workspaceId)' in ui)
session = read('src/workspace/WorkspaceSession.tsx')
check('server startup restoration and navigation guard', 'workspaceApi.localStatus()' in session and 'setActive(status.activeWorkspace)' in session and 'setRestoreError(status.restoreError' in session and 'initialError={restoreError}' in session and 'guard.proceed' in session and 'localStorage' not in session)
check('one-click startup, no approved parent argument', 'ApprovedRoot' not in read('scripts/start-local-workspace.ps1') and 'npm.cmd run dev -- --open' in read('scripts/start-local-workspace.ps1') and 'start-local-workspace.ps1' in read('Start-CodeGenerator.cmd'))
check('local registration excluded from Git', 'Server/App_Data/' in read('.gitignore'))
check('fresh native test included', '--f04-local-setup' in read('tests/CodeGenerator.Generation.Tests/Program.cs'))
print('F04 static source checks complete; not a runtime or build certification.')
