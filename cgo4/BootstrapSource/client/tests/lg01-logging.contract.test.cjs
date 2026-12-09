const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const api = file => fs.readFileSync(path.join(root, 'server/ptsOffice.Api', file), 'utf8');
const logger = api('Services/Logging/UtilLog.cs');
const safety = api('Services/Logging/LogSafety.cs');
const origin = api('Services/Logging/ExceptionOrigin.cs');
const scope = api('Services/Logging/IUtilLog.cs');
const route = api('Services/Logging/LogRequestContext.cs');
const handler = api('Infrastructure/Http/ApiExceptionHandler.cs');
const middleware = api('Infrastructure/Http/ApiRequestLoggingMiddleware.cs');

test('LG-01 contracts expose optional params and keep failure capture independent of method tracking', () => {
  assert.match(scope, /Track\(string className, string methodName, params object\?\[\] context\)/);
  assert.match(scope, /TrackAsync\(string className, string methodName, params object\?\[\] context\)/);
  assert.match(logger, /public void SetExitContext\(params object\?\[\] context\)/);
  assert.match(logger, /public void Failed\(Exception exception, params object\?\[\] context\)[\s\S]*?log\.CaptureFailure\(exception, className, methodName, context\)/);
  assert.match(logger, /if \(Tracking\) await DebugStartAsync\(c, m, context\)/);
  assert.match(logger, /if \(enabled\) exitContext = log\.Context\(context\)/);
});
test('LG-01 structured context is centralized, type-preserving and bounded', () => {
  assert.match(safety, /ITuple tuple && tuple.Length == 2 && tuple\[0\] is string key/);
  assert.match(safety, /\$"Param\{\+\+position\}"/);
  assert.match(safety, /target.ContainsKey\(name\)/);
  assert.match(safety, /JsonValueKind.Number: return element.Clone\(\)/);
  assert.match(safety, /EnumerateArray\(\).Take\(40\)/);
  assert.match(safety, /SensitiveKey\(\).IsMatch\(key\)/);
  assert.match(safety, /ExcludedContextConverterFactory/);
  assert.match(logger, /LogSafety.Parameters\(context, options.Value.MaxContextCharacters\)/);
});
test('LG-01 origin is correlated to request/operation, not a singleton mutable last exception', () => {
  assert.match(logger, /ConditionalWeakTable<HttpContext, RequestTracking>/);
  assert.match(logger, /AsyncLocal<OperationTracking\?>/);
  assert.match(origin, /ConditionalWeakTable<Exception, State>/);
  assert.match(origin, /state.Origin \?\?=/);
  assert.match(origin, /chain.Any\(s => s.Emitted\)/);
  assert.match(logger, /Origins.Claim\(exception, out var origin\)/);
  assert.match(logger, /\["FailureContext"\]/);
  assert.match(logger, /\["SqlErrorNumber"\]/);
  assert.match(logger, /Exception = type >= ELogType.Error \? exception.ToString\(\) : null/);
});
test('LG-01 request logging uses original endpoint template and explicit failure status', () => {
  assert.match(route, /failure\?\.Endpoint \?\? context.GetEndpoint\(\)/);
  assert.match(route, /\["Countries"\] = "Country"/);
  assert.match(middleware, /LogRequestContext.Capture\(context\);[\s\S]*?await next\(context\)/);
  assert.match(middleware, /Route = original.Route \?\? "\/api\/\[unmatched\]"/);
  assert.match(handler, /WriteFailureAsync\(nameof\(ApiExceptionHandler\), nameof\(TryHandleAsync\), exception,[\s\S]*?statusCode/);
  assert.match(logger, /Outcome = "Failed", StatusCode = status/);
  assert.match(api('Modules/ApplicationLogs/Controllers/ApplicationLogsController.cs'), /otherInfo = LogSafety.DisplayContext/);
});
test('LG-01 Country reference adds only explicit safe diagnostic values, no SQL changes', () => {
  const country = api('Modules/Countries/Data/CountryRepository.cs');
  assert.match(country, /nameof\(Save\), \("Id", id\), \("Operation", id.HasValue \? "Update" : "Insert"\)/);
  assert.match(country, /SetExitContext\(\("SavedId", saved.Id\)\)/);
  assert.match(country, /Failed\(_methodException, \("Id", id\), \("Operation", id.HasValue \? "Update" : "Insert"\)\);\s*throw;/);
});
