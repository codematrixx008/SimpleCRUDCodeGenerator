/* Static regression guards for critical contracts. Does not compile C# or execute SQL. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
const read = path => readFileSync(join(root, path), 'utf8');
const repo = name => read(name === "MetadataTransactionLock" ? "Server/Infrastructure/Database/MetadataTransactionLock.cs" : name === "MetadataWriteRepository" ? "Server/Metadata/Persistence/MetadataWriteRepository.cs" : `Server/Designer/Persistence/${name}.cs`);
const test = (label, predicate) => {
  assert(predicate, label);
  console.log(`PASS: ${label}`);
};
const writer = repo('DesignerRepository');
const hierarchy = repo('DesignerHierarchyWriter');
const grids = repo('DesignerGridWriter');
const lock = repo('MetadataTransactionLock');
const receipt = repo('DesignerSaveReceipt');
const validator = read('Server/Designer/Validation/DesignerSchemaValidator.cs');
const migration = read('database/58_Designer_Layout_Extensions.sql');
test('single serializable transaction and metadata application lock',
  writer.includes('IsolationLevel.Serializable') && writer.includes('SET XACT_ABORT ON;') &&
  writer.includes('MetadataTransactionLock.AcquireAsync') && repo('MetadataWriteRepository').includes('MetadataTransactionLock.AcquireAsync') &&
  lock.includes("@LockOwner = N'Transaction'"));
test('all writer calls precede relational verification and final commit',
  ['DesignerGridWriter.WriteAsync', 'DesignerHierarchyWriter.WriteAsync', 'DesignerToolbarWriter.WriteAsync', 'RemoveUnusedDefinitionsAsync']
    .every(name => writer.indexOf(name) > 0 && writer.indexOf(name) < writer.indexOf('DesignerReadbackVerifier.Verify')) &&
  writer.indexOf('DesignerReadbackVerifier.Verify') < writer.lastIndexOf('transaction.CommitAsync'));
test('designer does not write registered column or table metadata',
  ![writer, hierarchy, grids, repo('DesignerToolbarWriter')].some(source => /\b(?:INSERT(?:\s+INTO)?|UPDATE|DELETE\s+FROM)\s+dbo\.App(?:Tables|Columns|ColumnProperties)\b/i.test(source)));
test('layout graph and grid source graph write parent-first and remove child-first',
  hierarchy.includes('OrderBy(item => Depth(item, layoutMap))') && hierarchy.includes('OrderByDescending(item => Depth(item, oldLayouts))') &&
  grids.includes('OrderBy(row => SourceDepth(row, sourceById))') && grids.includes('OrderByDescending(row => SourceDepth(row, oldSourceById))'));
test('SQL parameterized operations bind the common connection and transaction',
  repo('DesignerWriteContext').includes('new CommandDefinition(sql, parameters, transaction, cancellationToken: cancellationToken)'));
test('grid membership and shared grid safeguards remain enabled',
  grids.includes('s.SourceID IN @SourceIds') && grids.includes('This grid is shared by another design') &&
  hierarchy.includes('!externalGrids.Contains(grid.GridID)'));
test('committed state fingerprint and original request identity protect replay',
  receipt.includes('StateFingerprint(stored)') && receipt.includes('Fingerprint(request)') &&
  writer.indexOf('TryReplayAsync') < writer.indexOf('AllocateAsync(db, request)'));
test('revision and explicit page deletion scope enforced',
  writer.includes('request.Revisions.TryGetValue') && writer.includes('request.DeletedPageIDs') &&
  writer.includes('NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE PageID = @PageID)'));
test('validator enforces two tab levels, grid scope and non-overlapping positions',
  ['parents.Contains(t)', 'children.Contains(t)', 'Duplicate sibling layout order', 'Overlapping sibling layouts',
    'Unreferenced grid definitions', 'Invalid or cyclic grid source ancestry'].every(text => validator.includes(text)));
test('approved extension has layout FK, JSON validation and custom control identity',
  migration.includes('REFERENCES dbo.AppLayoutMappings (LayoutID)') && migration.includes('ISJSON') && migration.includes('CustomControl'));

test('each Page requires a parent independent of visibility; other roots retain direct sections',
  validator.includes('A Page requires at least one Parent Tab.') &&
  validator.includes('parents.Contains(parentTabId)') &&
  read('src/model/designerLayoutSerializer.ts').includes("kind === 'Page' && !page.tabs.length") &&
  read('src/App.tsx').includes("found.page.tabs.length === 1") &&
  validator.includes('DesignerRootRules.IsComponent(parent?.LayoutType)'));
