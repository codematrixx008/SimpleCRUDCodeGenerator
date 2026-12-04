const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const root = resolve(__dirname, '../..');
const read = p => readFileSync(resolve(root, p), 'utf8');
const repo = read('server/ptsOffice.Api/Modules/AppChoices/Data/AppChoiceRepository.cs');
const sp = read('database/StoredProcedures/USP_AppChoice_IsUsed.sql');
const combined = read('database/Utilities/Combined_Setup.sql');
const usage = repo.slice(repo.indexOf('private async Task<bool?> IsUsed'), repo.indexOf('private sealed class ResolvedGroup'));
test('repository delegates both usage paths to the same stored procedure', () => {
  assert.match(repo, /IsUsed\(groupId, name, ct\)/);
  assert.match(repo, /IsUsed\(current.GroupId, current.ChoiceName, ct\) != false/);
  assert.match(usage, /ScalarAsync<bool\?>\(\s*"dbo.USP_AppChoice_IsUsed",\s*new \{ GroupId = groupId, Name = name \},\s*commandType: CommandType.StoredProcedure, ct: ct\);/);
  assert.match(usage, /commands.ExecuteScalarAsync<bool\?>/);
  assert.doesNotMatch(usage, /SELECT|dbo\.Employee|dbo\.Documents|catch\s*\(/);
});
test('nullable result and existing response contract are preserved', () => {
  assert.match(usage, /groupId is null or <= 0.*string.IsNullOrWhiteSpace\(name\)/);
  assert.match(repo, /status = used is null \? "unknown" : used.Value \? "used" : "unused"/);
  assert.match(repo, /complete = used.HasValue/);
  assert.match(sp, /SELECT CAST\(NULL AS BIT\)/i);
  assert.match(sp, /@GroupId INT,\s*@Name NVARCHAR\(MAX\)/);
});
test('existing reference query semantics retained', () => {
  assert.match(sp, /c.Id IN \(e.GenderChoiceId,e.StatusChoiceId,e.EmploymentTypeChoiceId,e.SourceChoiceId\)/);
  assert.match(sp, /c.Id=d.DocumentTypeChoiceId/);
  assert.equal((sp.match(/c.GroupId=@GroupId AND c.ChoiceName=@Name/g)||[]).length, 2);
  assert.match(sp, /AND d.IsDeleted=0/);
  assert.doesNotMatch(sp, /\b[ceg]\.Is(?:Deleted|Active)|sys\.foreign_key|AppColumnProperties|sp_executesql/i);
});
test('delete keeps transaction lock and fail-closed check before soft delete', () => {
  const d = repo.match(/public async Task<bool> DeleteAsync\([^]*?^    }/m)?.[0];
  assert.ok(d, 'DeleteAsync body exists');
  const positions = ['ExecuteMasterDataAsync','RequireUnused','UPDATE dbo.AppChoices SET IsDeleted=1'].map(x=>d.indexOf(x));
  assert.ok(positions.every((p,i)=>p>=0 && (i===0 || p>positions[i-1])));
  assert.match(repo, /throw new ApiProblem\(409, "Choice is referenced or usage could not be verified/);
  assert.doesNotMatch(sp, /\b(?:BEGIN TRAN|COMMIT|ROLLBACK|TRY|CATCH)\b/i);
});
test('fresh build includes SP once before final inventory', () => {
  assert.equal((combined.match(/CREATE OR ALTER PROCEDURE dbo\.USP_AppChoice_IsUsed\b/g)||[]).length,1);
  assert.ok(combined.indexOf('CREATE TABLE dbo.Documents') < combined.indexOf('CREATE OR ALTER PROCEDURE dbo.USP_AppChoice_IsUsed'));
  assert.ok(combined.indexOf('CREATE OR ALTER PROCEDURE dbo.USP_AppChoice_IsUsed') < combined.indexOf('Missing procedure: USP_AppChoice_IsUsed'));
  assert.ok(combined.includes(sp.trim()));
});
