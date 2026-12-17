import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultFilters, defaultWorkspace, parseWorkspace, saveView, toggleColumn } from '../src/features/market/workspace.ts';
test('invalid and oversized storage falls back safely', () => {
  for (const value of [null, '{', 'null', '{"version":2}', 'x'.repeat(33000)]) assert.deepEqual(parseWorkspace(value), defaultWorkspace);
});
test('preferences sanitize unknown columns, invalid saved filters, and duplicate names', () => {
  const valid={name:'  Morning ',filters:defaultFilters,table:{density:'compact',columns:['bids','bids','unknown']}};
  const parsed=parseWorkspace(JSON.stringify({version:1,table:{density:'invalid',columns:['category','category','unknown']},views:[valid,{...valid,name:'morning'},{...valid,name:'bad',filters:{...defaultFilters,sort:'unknown'}}]}));
  assert.deepEqual(parsed.table,{density:'comfortable',columns:['category']});
  assert.equal(parsed.views.length,1);
  assert.equal(parsed.views[0].name,'Morning');
  assert.deepEqual(parsed.views[0].table,{density:'compact',columns:['bids']});
});
test('named views copy filters and table preferences, overwrite case-insensitively, and cap at eight', () => {
  const table=toggleColumn(defaultWorkspace.table,'category');
  const filters={...defaultFilters,search:'camera'};
  const first=saveView({...defaultWorkspace,table},' Cameras ',filters)!;
  assert.deepEqual(first.views[0].table.columns,['bids']);
  assert.equal(first.views[0].filters.search,'camera');
  assert.notEqual(first.views[0].filters,filters);
  assert.notEqual(first.views[0].table.columns,table.columns);
  const replaced=saveView(first,'cameras',{...filters,search:'lens'})!;
  assert.equal(replaced.views.length,1);
  assert.equal(replaced.views[0].filters.search,'lens');
  let current=replaced;
  for(let i=0;i<7;i++)current=saveView(current,'View '+i,defaultFilters)!;
  assert.equal(current.views.length,8);
  assert.equal(saveView(current,'One more',defaultFilters),undefined);
  assert.deepEqual(parseWorkspace(JSON.stringify(current)),current);
});
