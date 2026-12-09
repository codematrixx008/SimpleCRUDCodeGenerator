const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const api = 'server/ptsOffice.Api/';
const logging = api + 'Services/Logging/';
const viewer = api + 'Modules/ApplicationLogs/';

test('one application identity is configured and startup validation precedes maintenance', () => {
  const settings = JSON.parse(read(api + 'appsettings.json'));
  assert.deepEqual(settings.Application, { Code: 'PTS_OFFICE_EMPLOYEE', Name: 'PTS Office Employee' });
  assert.equal(settings.ApplicationLogViewer.Application, undefined);
  assert.equal(settings.Notifications.ApplicationTitle, undefined);
  const program = read(api + 'Program.cs');
  assert.ok(program.indexOf('ApplicationIdentity.FromConfiguration') < program.indexOf('builder.Build()'));
  assert.ok(program.indexOf('ApplicationIdentity.FromConfiguration') < program.indexOf('().Cleanup()'));
  assert.match(program, /AddSingleton\(applicationIdentity\)/);
  assert.match(read(api + 'Configuration/ApplicationIdentity.cs'), /StringComparison.Ordinal/);
});
test('logger stamps all event paths and both sinks override caller-supplied identity', () => {
  const logger = read(logging + 'UtilLog.cs');
  assert.equal((logger.match(/Application = identity.Code/g) || []).length, 3);
  assert.match(logger, /WriteAsync\(\(\) => Enrich\(entry\)\)/);
  const writer = read(logging + 'ApplicationLogWriter.cs');
  assert.equal((writer.match(/entry with \{ Application = identity.Code \}/g) || []).length, 2);
  assert.match(read(logging + 'FallbackFileLogWriter.cs'), /applicationLog = entry with \{ Application = identity.Code \}/);
  assert.doesNotMatch(read(logging + 'ApplicationLog.cs'), /BTS Office Employee/);
});
test('fallback cleanup and writes resolve the same application directory', () => {
  const file = read(logging + 'FallbackFileLogWriter.cs');
  assert.match(file, /Path.Combine\(environment.ContentRootPath, options.Value.FallbackDirectory\), identity.Code\)/);
  assert.equal((file.match(/var directory = scopedDirectory.Value/g) || []).length, 2);
  assert.match(file, /EnumerateFiles\("fallback-application-log-\*\.jsonl"\)/);
});
test('viewer token is bound to local application and repository watermark is scoped', () => {
  const contexts = read(viewer + 'Services/ApplicationLogContexts.cs');
  assert.match(contexts, /CreateProtector\("PTS.ApplicationLogViewer.Query.v2", identity.Code\)/);
  assert.match(contexts, /string.Equals\(scope.Application, identity.Code, StringComparison.Ordinal\)/);
  assert.match(contexts, /scope.UserId != userId/);
  assert.match(contexts, /context.EnumerateObject\(\).Count\(\) != 1/);
  const controller = read(viewer + 'Controllers/ApplicationLogsController.cs');
  assert.match(controller, /private string Application => identity.Code/);
  assert.equal((controller.match(/HighWatermark\(Application, ct\)/g) || []).length, 2);
  assert.match(read(viewer + 'Data/ApplicationLogRepository.cs'), /MAX\(ApplicationLogId\),0\) FROM dbo.ApplicationLogs WHERE Application=@application/);
});
test('retention requires application parameter in canonical and combined SQL', () => {
  const purge = read('database/StoredProcedures/USP_ApplicationLogs_Purge.sql');
  assert.match(purge, /@Application NVARCHAR\(128\), @RetentionDays/);
  assert.match(purge, /@Application IS NULL/);
  assert.match(purge, /DELETE TOP \(@BatchSize\) FROM dbo.ApplicationLogs WHERE Application=@Application AND CreatedUtc<@Cutoff/);
  assert.ok(read('database/Utilities/Combined_Setup.sql').includes(purge.trim()));
  assert.match(read(api + 'Program.cs'), /new \{ Application = applicationIdentity.Code, RetentionDays = settings.DatabaseRetentionDays \}/);
});
test('notification fallback and viewer security stay in existing architecture', () => {
  assert.match(read(api + 'Modules/Notifications/Data/NotificationSubscriptions.cs'), /\? title : identity.Name/);
  assert.match(read(viewer + 'Services/ApplicationLogsAccess.cs'), /IsAllowedOperator\(configuration, "ApplicationLogViewer"\)/);
  const sql = read('database/TableFunctions/001_fn_ApplicationLogViewerRows.sql');
  assert.match(sql, /l.Application=@Application/);
  assert.doesNotMatch(read('database/Tables/ApplicationLogs.sql'), /REFERENCES dbo.Employee/i);
});
