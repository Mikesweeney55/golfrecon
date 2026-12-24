// Offline contract checks. Execute real importer functions against synthetic storage.
// Run with node --test scripts/phase4.mjs. No HTTP, authentication or SQL.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {persistRound} from '../supabase/functions/_shared/round.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('index.html'),p=read('supabase/functions/platoon-import/index.ts'),g=read('supabase/functions/golfiq-import/index.ts');
function part(s,a,b){
  const i=s.indexOf(a),j=s.indexOf(b,i+1);
  assert.ok(i>=0&&j>i,a);
  return s.slice(i,j);
}
const parse=vm.runInNewContext(part(html,'function missionRoundHoleCount','function padRoundHoleArrays')+part(html,'function missionSeedToParsed','function parsedFromMissionSeed')+';missionSeedToParsed',{window:{}});
const fan=vm.runInNewContext(stripTypeScriptTypes(p.match(/function text\(v:any\).*/)[0]+'\n'+part(p,'function cleanParsedCourseName','async function parseHoleDetails')+part(p,'function courseSlug','function mergeBlogPhotoBytes')+';seedLinkedPersonalRounds'),{persistRound});
const personal=vm.runInNewContext(stripTypeScriptTypes(part(g,'function coreNormName','async function requireGolfIQUser')+part(g,'function intOrNull','async function ensureUserProfile')+part(g,'async function createPersonalRound','function cleanImportedCourseName')+';createPersonalRound'),{persistRound});
function fixture(n){
  const color=n===12?'Green':'Blue',name='Calusa Country Club — '+color,id='calusa-country-club-'+color.toLowerCase()+'-iii-'+n+'-holes';
  const holes=Array.from({length:n},(_,i)=>({hole:i+1,score:4,par:4}));
  const seed={date:'2026-12-20',member_id:'m',fingerprint:'test',course_id:id,course_name:name,holes,gross:n*4};
  const tables={golfrecon_missions:[],golfiq_courses:[{id,name,base_name:name,hole_numbers:holes.map(h=>h.hole),par:n*4}],golfiq_rounds:[],golfrecon_platoon_members:[{user_id:'u',client_key:'m',platoon_id:'p',status:'active'}]};
  const rows=tables.golfiq_rounds;
  const db={
    from(table){
      let data=tables[table];assert.ok(data,table);
      return {select(){return this},eq(k,v){data=data.filter(r=>r[k]===v);return this},maybeSingle(){return {data:data[0]}},limit(n){return {data:data.slice(0,n)}},then(resolve){resolve({data})},upsert(row){data.push(row);return {}}};
    },
    rpc(name,args){
      assert.equal(name,'gr_write_round_v9');
      const old=rows.find(r=>r.id===args.target_id);
      const data={...args.proposed,id:old?.id??'r'+rows.length,import_id:old?.import_id??'i'+rows.length,updated_at:(old?.updated_at||0)+1};
      if(old)rows[rows.indexOf(old)]=data;else rows.push(data);
      return {data};
    }
  };
  const mission=()=>fan(db,'p',{missions:[{id:'test',status:'completed',courseId:id,results:[{scorecard_seed:seed}]}]});
  const add=()=>personal(db,{parsed:{round:{date:seed.date,course_id:id,holes:n,gross_score:n*4,holes_detail:holes}}},'u','request',false);
  return {rows,db,mission,add,seed,id};
}
for(const n of [12,18]){
  test(n+' browser Mission projection',()=>{
    const {seed}=fixture(n);
    assert.equal(parse(seed).round.holes,n);
  });
  test(n+' personal first, then Mission',async()=>{
    const {rows,add,mission}=fixture(n);
    const first=await add();
    const out=await mission();
    assert.equal(out.linked,1,JSON.stringify(out));
    assert.equal(rows.length,1);
    assert.equal(rows[0].id,first.id);
    assert.equal(rows[0].import_id,first.import_id);
    assert.equal(rows[0].scores.length,n);
  });
  test(n+' Mission first, then personal enrichment',async()=>{
    const {rows,mission,id,db,seed}=fixture(n);
    const out=await mission();
    assert.equal(out.saved,1,JSON.stringify(out));
    const first=rows[0];
    console.log(n,first.course_id,first.scores.length,first.scores.filter(v=>v===null).length,'blank');
    const result=await persistRound(db,first,{course_id:id,user_id:'u',played_on:seed.date,holes:n,putts:Array(n).fill(2)},'backfill');
    assert.equal(result.id,first.id);
    assert.equal(result.import_id,first.import_id);
    assert.equal(result.scores.length,n);
    assert.equal(result.putts.length,n);
    assert.equal((await mission()).saved,1);
    assert.equal(rows.length,1);
  });
  test(n+' conflicting score preserves personal card',async()=>{
    const {seed,add,mission,rows}=fixture(n);
    await add();
    const before=JSON.stringify(rows);
    seed.holes[4].score=5;
    seed.holes[5].score=3;
    assert.match((await mission()).errors.join(' '),/conflicting score on hole 5/);
    assert.equal(JSON.stringify(rows),before);
  });
}
for(const n of [12,18])test(n+' Mission with explicit tee III via personal importer',async()=>{
  const {db,seed,id}=fixture(n);
  const round={...parse(seed).round,holes:n,tees:'III'};
  const saved=await personal(db,{parsed:{round}},'u','explicit',false);
  assert.equal(saved.course_id,id);
  assert.equal(saved.holes,n);
});
test('partial Blue scorecard keeps all 18 positions',async()=>{
  const {rows,mission,seed}=fixture(18);
  seed.holes=seed.holes.slice(0,12);
  assert.equal((await mission()).saved,1);
  assert.equal(rows[0].scores.length,18);
  assert.ok(rows[0].scores.slice(12).every(x=>x===null));
});
test('explicit 12-hole assignment rejects excess scores before a write',async()=>{
  const {seed,mission,rows}=fixture(12);
  seed.holes.push({hole:13,score:4});
  assert.match((await mission()).errors.join(' '),/beyond the assigned/);
  assert.equal(rows.length,0);
});
