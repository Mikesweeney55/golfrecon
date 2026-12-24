import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {persistRound} from '../supabase/functions/_shared/round.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const group=read('supabase/functions/platoon-import/index.ts');
const personal=read('supabase/functions/golfiq-import/index.ts');
function section(s,a,b){
  const i=s.indexOf(a),j=s.indexOf(b,i+1);
  assert.ok(i>=0&&j>i);
  return s.slice(i,j);
}
const w={};
vm.runInNewContext(read('platoon-mission-core.js'),{window:w,crypto});
const guard=section(personal,'function resultsOnly','async function ensureCoreCourse');
const create=section(personal,'async function createPersonalRound','function cleanImportedCourseName');
function personalHarness(){
  let courses=0;
  const calls=[];
  const fn=vm.runInNewContext(guard+create+'\ncreatePersonalRound',{
    ensureCoreCourse:async()=>{courses++;return {id:'blue',par:72}},
    persistRound,intOrNull:v=>v??null,intArrOrNulls:v=>v
  });
  return {calls,courses:()=>courses,save:r=>fn({async rpc(name,args){
    calls.push({name,args});return {data:{id:'r',import_id:'i'}};
  }},{parsed:{round:r}},'u','request',false)};
}
async function seed(m,stored=[]){
  let courses=0,writes=0;
  const fn=vm.runInNewContext(stripTypeScriptTypes(section(group,'function mergeMissingRoundArray','function mergeBlogPhotoBytes'))+'\nseedLinkedPersonalRounds',{
    text:v=>String(v??'').trim(),ensureMissionCourse:async()=>{courses++;return {id:'blue'}},
    persistRound:async()=>{writes++}
  });
  const db={from(t){return {data:({golfrecon_platoon_members:[{id:'p',user_id:'u'}],golfrecon_missions:stored})[t]||[],
    select(){return this},eq(){return this},limit(){return this},maybeSingle(){return {data:null}}}}};
  const result=await fn(db,'group',{missions:[m]});
  return {courses,writes,result};
}
const mission=()=>({id:'copy',date:'2099-01-01',courseId:'blue',type:'battle',status:'completed',
  results:[{hole_detail_canonical_id:'p',net:71,raw_points:12,scorecard_seed:{fingerprint:'x',net:71,member_id:'p'}}]});
for(const flag of [{notes:'[[GR_RESULTS_ONLY]]'},{results_only:true},{result_scope:'results_only'},{format:'Final 4-Round Results'}]){
  test('renamed summary blocked before course lookup '+JSON.stringify(flag),async()=>{
    const m={...mission(),...flag};
    const out=await seed(m);
    assert.equal(out.courses+out.writes,0);
    w.grAttachScorecardSeeds(m,{members:[{id:'p'}]});
    assert.equal(m.results[0].scorecard_seed,undefined);
    assert.equal(m.results[0].raw_points,12);
    const h=personalHarness();
    await assert.rejects(h.save({...flag,holes_detail:[{hole:1,score:4}]}),/standings/);
    assert.equal(h.courses(),0);
  });
}
test('stored classification overrides stale device',async()=>{
  const out=await seed(mission(),[{client_key:'copy',rules_notes:'[[GR_RESULTS_ONLY]]'}]);
  assert.equal(out.courses+out.writes,0);
});
test('totals without course or confirmation stay pending',async()=>{
  const m=mission();delete m.courseId;
  assert.equal((await seed(m)).courses,0);
  m.notes='[[GR_SINGLE_ROUND]]';
  assert.equal((await seed(m)).writes,1);
  const h=personalHarness();
  await assert.rejects(h.save({net_score:71}),/single round/);
  assert.equal(h.courses(),0);
  await h.save({net_score:71,result_scope:'single',holes:18});
  assert.equal(h.calls.length,1);
});
test('repeated hole numbers stop both writers',async()=>{
  const holes=[{hole:1,score:4},{hole:1,score:5}];
  const m=mission();m.results[0].scorecard_seed.holes=holes;
  const out=await seed(m);assert.equal(out.courses,0);assert.equal(out.result.errors.length,1);
  const h=personalHarness();await assert.rejects(h.save({holes_detail:holes}),/repeated/);
  assert.equal(h.courses(),0);
});
test('one RPC contains card and putting rows, with no independent save',async()=>{
  const h=personalHarness();
  await h.save({date:'2099-01-01',holes:18,holes_detail:[{hole:7,score:5,putts:2,first_putt_distance_ft:12}]});
  assert.equal(h.calls.length,1);
  const [{name,args}]=h.calls;
  assert.equal(name,'gr_write_round_v9');
  assert.equal(args.owner_id,'u');assert.equal(args.proposed.scores[6],5);
  assert.equal(args.receipt.putting_rows[0].hole,7);
  assert.equal(args.receipt.putting_rows[0].distance,12);
});
