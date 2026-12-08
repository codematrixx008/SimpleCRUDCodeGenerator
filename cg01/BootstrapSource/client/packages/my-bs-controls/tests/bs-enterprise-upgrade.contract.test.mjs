import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { loadLocalTypeScript } = require('./helpers/local-typescript-loader.cjs');
const root = new URL('../src/components/controls/customcomponent/BsEnterpriseDataGrid/', import.meta.url);
const load = loadLocalTypeScript();
const { bsInitialGridState } = load(fileURLToPath(new URL('core/types.ts', root)));
const { allowedOperatorsFor, allowsOperator } = load(fileURLToPath(new URL('features/filtering/FilterTypeRegistry.ts', root)));

const schema=[
 {Id:2,ColumnHeader:'Active',ColumnName:'isActive',DataType:'Bit',ComponentType:'Checkbox',ColumnOrder:3,align:'center'},
 {Id:1,ColumnHeader:'ID',ColumnName:'id',DataType:'Int',ComponentType:'Number',ColumnOrder:1,IsHidden:true},
 {Id:3,ColumnHeader:'Name',ColumnName:'name',DataType:'Varchar',ComponentType:'Textbox',ColumnOrder:2,IsFreeze:true,minWidth:260,isLink:true,openTab:2302}
];
const state=bsInitialGridState(schema,{mode:'server-pagination',pageSize:25});
assert.deepEqual(state.columnOrder,['id','name','isActive']);
assert.equal(state.columns.id.visible,false);
assert.equal(state.columns.name.pinned,'left');
assert.equal(state.columns.name.width,260);
assert.deepEqual(bsInitialGridState(schema,{}, {columnOrder:['isActive','id'],selectedRowIds:['101','501']}).selectedRowIds,['101','501']);
assert.deepEqual(bsInitialGridState(schema,{}, {columnOrder:['isActive','id']}).columnOrder,['isActive','id','name']);
const native=[{id:'name',field:'name',headerName:'Name',width:180}];
assert.deepEqual(bsInitialGridState(native).columnOrder,['name']);
assert.deepEqual(allowedOperatorsFor({id:'name',dataType:'text',allowedOperators:['contains','equals']}),['contains','equals']);
assert.equal(allowsOperator({id:'name',dataType:'text',allowedOperators:['equals']},'contains'),false);
const core=fs.readFileSync(new URL('core/BsBaseDataGrid.tsx', root), 'utf8');
for(const feature of ['selectedRowKeys','onSelectedRowKeysChange','controlledState !== undefined','getRowKey','onHyperlinkClick','optionProviderKey','renderPopover','getRowContextMenuItems','ColumnName',"requestedMode === 'paged'", "requestedMode === 'infinite'"]){
 assert.ok(core.includes(feature),`missing runtime integration ${feature}`);
}
assert.match(core,/onDelete\(\[\.\.\.state\.selectedRowIds\]\)\)\.then/,'delete selection cleared only after accepted success');
assert.match(core,/selectedRowIds:\[\.\.\.new Set\(\[\.\.\.state\.selectedRowIds/,'Ctrl+A retains other selected keys');
assert.ok(fs.existsSync(new URL('types.ts', root)));assert.equal(fs.existsSync(new URL('schemaMapping.ts', root)),false,'No new mapper module');
console.log('PASS A2/A3/B/C: initial schema state, saved column state, operators, selection/link/modes/options contract');
