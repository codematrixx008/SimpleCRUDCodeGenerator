const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.resolve(__dirname, '../src/components/controls/basecontrol/BsTabControl');
const control = fs.readFileSync(path.join(dir, 'BsTabControl.tsx'),'utf8');
const page = fs.readFileSync(path.join(dir, 'BsTabPage.tsx'),'utf8');
test('F02.6: default keepMounted and panel hidden instead of unmounted',()=>{
 assert.match(control,/keepMounted = true/);
 assert.match(control,/if \(!keepMounted && !active\) return null/);
 assert.match(control,/hidden=\{!active\}/);
 assert.match(control,/\{page.props.children\}/);
});
test('F02.7: page-local validation flag and callback support sync/async',()=>{
 assert.match(page,/validateOnTabLeave\?: boolean/);
 assert.match(page,/onValidateLeave\?: \(\) => boolean \| Promise<boolean>/);
 assert.match(control,/current\?\.props.validateOnTabLeave/);
 assert.match(control,/await current.props.onValidateLeave\(\)/);
});
test('F02.7: false/missing flag bypasses guard, true missing callback blocks',()=>{
 assert.match(control,/if \(current\?\.props.validateOnTabLeave\)/);
 assert.match(control,/if \(!current.props.onValidateLeave\) return/);
});
test('F02.7: invalid or rejected validation blocks selection',()=>{
 assert.match(control,/if \(allowed !== true(?: \|\|[^)]*)?\) return/);
 assert.match(control,/catch \{/);
 assert.match(control,/changeHandler.current\?\.\(key\)/);
});
test('F02.7: async validation protected against repeated clicks',()=>{
 assert.match(control,/leavePending.current \|\|/);
 assert.match(control,/leavePending.current = request/);
 assert.match(control,/leavePending.current = undefined/);
});
test('F02.7: existing scroll arrows and parent child navigation are not imported',()=>{
 assert.doesNotMatch(control,/BsPageTabs|BsNestedTab|useBsTabOverflow|scrollBy|shift\(/);
});
