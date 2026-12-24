import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../supabase/functions/golfiq-import/index.ts',import.meta.url),'utf8');
const view=vm.runInNewContext(code.slice(code.indexOf('const summaryCourse='),code.indexOf('async function receiptLinks'))+'\nroundView');
const card={id:'r',course_id:'blue',import_id:'a',source_key:'mission:1',played_on:'2026-06-01'};
const alias={source:'import:b',canonical:'r',receipt_id:'b'};
const detail={import_id:'b',hole:1,putts:2,distance:10};
test('secondary details follow the live round and primary wins for the same hole',()=>{
  const v=view([card],[alias]);
  const rows=v.putting([detail,{...detail,import_id:'a',distance:8},{...detail,hole:2}]);
  assert.equal(rows.length,2);
  assert.equal(rows[0].distance,8);
  assert.ok(rows.every(p=>p.roundId==='r'&&p.course_id==='blue'&&p.round_date===card.played_on));
  assert.equal(detail.roundId,undefined);
});
test('archived, excluded and redirected cards cannot inflate totals',()=>{
  const prior={...card,id:'old',import_id:'b',source_key:'old-key'};
  const v=view([card,prior],[alias]);
  assert.equal(v.visible.length,1);
  assert.equal(v.putting([detail])[0].roundId,'r');
  assert.equal(view([card],[{...alias,canonical:null}]).putting([detail]).length,0);
  assert.equal(view([{...card,archived_at:'today'}],[alias]).putting([detail,{source_key:'backfill:r:putt:2'}]).length,0);
  assert.throws(()=>view([card],[{...alias,canonical:'foreign'}]),/Incomplete/);
});
test('only empty records from the known summary course get filtered',()=>{
  const plaque={...card,course_id:'mytime-masters-tees-18-holes',net:91,gross:0};
  assert.equal(view([plaque],[]).visible.length,0);
  assert.equal(view([{...plaque,scores:[4]}],[]).visible.length,1);
  assert.equal(view([card],[]).visible.length,1);
});
