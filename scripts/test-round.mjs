import test from 'node:test';
import assert from 'node:assert/strict';
import {persistRound,planRound} from '../supabase/functions/_shared/round.mjs';
const base={user_id:'golfer',played_on:'2026-01-02',course_id:'blue',holes:18,gross:82};
const personal={...base,source_key:'personal:request',putts:[2,1],scores:[4,3],penalties:[0,0]};
const mission={...base,source_key:'mission:player|v2:one',net:73,scores:[4,null,5]};
function fake(){
  let row;
  return {async rpc(name,p){
    assert.equal(name,'gr_write_round_v9');
    if(row){assert.equal(p.target_id,row.id);assert.equal(p.expected,row.updated_at)}
    row={...p.proposed,id:'fixed',import_id:'receipt',updated_at:(row?.updated_at||0)+1};
    return {data:row};
  }};
}
for(const first of ['mission','personal']){
  test(first+' first keeps one ID, both contributions and original receipt',async()=>{
    const db=fake(),a=first==='mission'?mission:personal;
    const r=await persistRound(db,null,a,first,{});
    const b=first==='mission'?personal:mission;
    const result=await persistRound(db,r,b,first==='mission'?'backfill':'mission');
    assert.equal(result.id,r.id);
    assert.equal(result.import_id,r.import_id);
    assert.equal(result.source_key,mission.source_key);
    assert.deepEqual(result.scores,[4,3,5]);
    assert.deepEqual(result.putts,[2,1]);
    assert.deepEqual(result.penalties,[0,0]);
    assert.equal(result.net,73);
    assert.deepEqual(planRound(result,mission,'mission'),result);
  });
}
test('score conflicts do not modify original data',()=>{
  const old=structuredClone(personal);
  for(const change of [{gross:84},{scores:[6]},{course_id:'green'},{played_on:'2026-01-03'},{holes:12},{user_id:'other'}])
    assert.throws(()=>planRound(old,{...mission,...change},'mission'));
  assert.deepEqual(old,personal);
});
test('correcting totals preserves manual detail and identity',()=>{
  const original={...personal,id:'A'};
  const next=planRound(original,{user_id:'golfer',gross:81},'edit');
  assert.equal(next.id,'A');assert.equal(next.gross,81);
  assert.deepEqual(next.scores,personal.scores);
});
test('a second Mission cannot steal a round',()=>{
  assert.throws(()=>planRound(mission,{...mission,source_key:'mission:two'},'mission'));
});
test('archive retains identity and blocks imports until restored',async()=>{
  const row={...personal,id:'A',archived_at:'2026-01-04'};
  assert.throws(()=>planRound(row,mission,'mission'));
  assert.equal(planRound(row,{user_id:'golfer'},'restore').id,'A');
});
test('a failed or mismatched acknowledgement never reports success',async()=>{
  for(const reply of [{data:null},{error:Error('failed')},{data:{id:'other'}}])
    await assert.rejects(persistRound({rpc:async()=>reply},{...personal,id:'A'},mission,'mission'));
});
