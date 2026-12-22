// Node 24+. Offline. Load production functions without starting Deno or connecting to Supabase.
import {persistRound} from '../supabase/functions/_shared/round.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
const src=read('supabase/functions/platoon-import/index.ts');
function section(start,end){
  const i=src.indexOf(start), j=src.indexOf(end,i+1);
  assert.ok(i>=0 && j>i,'Check function boundaries after refactoring');
  return src.slice(i,j);
}
const code=section('async function upsertMissions','async function deleteMission')+
  section('function mergeMissingRoundArray','function mergeBlogPhotoBytes');
const api=vm.runInNewContext(stripTypeScriptTypes(code)+'\n;({upsertMissions,seedLinkedPersonalRounds})',{
  persistRound,text:v=>String(v??'').trim(),keyFor:(v,d)=>v||d,crypto,
  ensureMissionCourse:async()=>({id:'blue'})
});
function database({prior,fail=false,existing=true}={}){
  const writes=[];
  const tables={
    golfrecon_platoon_members:[{id:'p',user_id:'u',platoon_id:'group',status:'active'}],
    golfrecon_missions:[{id:'1',platoon_id:'group',client_key:'first'},{id:'2',platoon_id:'group',client_key:'later'}],
    golfrecon_mission_participants:[],golfiq_round_imports:[],golfiq_rounds:prior?[prior]:[]
  };
  return {writes,async rpc(name,args){
    assert.equal(name,'gr_write_round_v9');
    writes.push({table:'golfiq_rounds',values:args.proposed,where:{id:args.target_id}});
    if(fail)return {error:new Error('simulated write failure')};
    return {data:{...args.proposed,id:args.target_id||'added'}};
  },from(table){
    assert.ok(table in tables,table);
    return {
      data:tables[table],select(){return this},eq(k,v){
        if(this.op)this.op.where[k]=v;
        else this.data=this.data.filter(row=>row[k]===v);
        return this;
      },
      neq(k,v){this.data=this.data.filter(row=>row[k]!==v);return this},
      limit(){return this},
      maybeSingle(){if(this.op)return this.error?{error:this.error}:{data:{id:"r"}};return {data:existing?{id:'r',user_id:'u',scores:[]}:null}},
      update(values){
        this.op={table,values,where:{}};
        writes.push(this.op);
        if(fail)this.error=new Error('simulated write failure');
        this.data=fail?null:[{id:'r'}];
        return this;
      },
      insert(values){writes.push({table,values,where:{}});return this},
      single(){return {data:{id:'import'}}},
      upsert(values){writes.push({table,values,where:{}});return {}},
      delete(){this.update(null);this.op.delete=true;return this}
    };
  }};
}
async function seed(options={},holes=[{hole:10,score:5}]){
  const db=database(options);
  const scorecard_seed={member_id:'p',fingerprint:'test',gross:82,holes};
  const result=await api.seedLinkedPersonalRounds(db,'group',{missions:[
    {date:'2026-06-01',results:[{scorecard_seed}]}
  ]});
  return {result,writes:db.writes};
}
test('saving an older device snapshot must preserve a later Mission',async()=>{
  const db=database();
  await api.upsertMissions(db,{id:'u'},'group',{missions:[{id:'first'}]},true);
  assert.ok(db.writes.some(w=>w.where.id==='1'));
  assert.ok(!db.writes.some(w=>w.delete && w.where.id==='2'));
});
test('a sparse back nine must never populate the front nine',async()=>{
  const {writes}=await seed();
  const scores=writes[0].values.scores;
  assert.equal(scores[9],5);
  assert.equal(scores.filter(s=>s!=null).length,1);
});
test('failed personal update cannot count as saved',async()=>{
  const {result}=await seed({fail:true});
  assert.equal(result.saved,0);
  assert.match(result.errors.join(),/simulated write failure/);
});
const prior={id:'old',user_id:'u',played_on:'2026-06-01',gross:82,course_id:'green',scores:[4]};
test('same score at a different course must not reassign the prior round',async()=>{
  const {writes,result}=await seed({existing:false,prior});
  assert.match(result.errors.join(),/review course/i);
  assert.ok(!writes.some(w=>w.where.id==='old'));
});
test('same course link preserves previous detail and respects hole numbers',async()=>{
  const {writes,result}=await seed({existing:false,prior:{...prior,course_id:'blue'}},[{hole:10,score:5},{hole:11,score:6}]);
  assert.equal(result.linked,1);
  const scores=writes[0].values.scores;
  assert.equal(scores[0],4);
  assert.equal(scores[9],5);
  assert.equal(scores[10],6);
  assert.equal(scores.filter(s=>s!=null).length,3);
});
const document={getElementById:()=>null,createElement:()=>({}),head:{appendChild(){}},body:{appendChild(){}}};
const w={document},ctx=vm.createContext({window:w,document,console});
for(const f of ['platoon-recap-shared.js','platoon-mission-core.js'])vm.runInContext(read(f),ctx);
function replay(change){
  const p={id:'group',members:[{id:'p',name:'Player One',aliases:[]}],missions:[]};
  const m={id:'first',date:'2026-06-01',courseId:'blue',locationName:'Blue',teeTime:'08:00',
    type:'battle',status:'completed',league_points:true,
    results:[{player_name:'Player One',gross:82,net:74,finish_position:1,raw_points:16}]};
  w.grUpsertMission(p,structuredClone(m));
  change(m);
  w.grUpsertMission(p,m);
  return {p,cup:w.grMyTimePointsStandings(p)};
}
test('same ID correction counts once',()=>{
  const {cup}=replay(m=>m.results[0].gross++);
  assert.equal(cup.rows[0].totalPoints,16);
});
test('correction under a fresh ID must not silently double points',()=>{
  const {cup}=replay(m=>{m.id='fresh';m.results[0].gross++});
  assert.equal(cup.rows[0].totalPoints,16);
});
test('different courses and tee times with identical results remain separate',()=>{
  const {p,cup}=replay(m=>Object.assign(m,{id:'second',courseId:'green',locationName:'Green',teeTime:'14:00'}));
  assert.equal(p.missions.length,2);
  assert.equal(cup.cupRounds,2);
});

function imported(id){
  const r=w.grBuildCompletedMissionFromImport({id,date:'2026-06-01',courseId:'blue',locationName:'Blue',
    title:'Blue round',teeTime:'08:00',participants:['p'],
    results:[{player_name:'Player One',gross:82,net:74,finish_position:1,raw_points:16}]});
  assert.equal(r.ok,true);
  return r.mission;
}
const group=()=>({id:'group',members:[{id:'p',name:'Player One',aliases:[]}],missions:[]});
test('correct a reloaded Mission without changing its personal link',()=>{
  const p=group(),m=imported('a');
  w.grUpsertMission(p,m);
  w.grAttachScorecardSeeds(m,p);
  const original=m.results[0].scorecard_seed.fingerprint;
  const copy=structuredClone(m);
  delete copy.outing_key;
  w.grSetOfficialResults(copy,[{...copy.results[0],gross:83}],{platoon:p});
  w.grAttachScorecardSeeds(copy,p);
  assert.equal(copy.results[0].scorecard_seed.fingerprint,original);
  assert.ok(w.grUpsertMission(p,copy).ok);
  assert.equal(p.missions.length,1);
  assert.equal(p.missions[0].results[0].gross,83);
  assert.equal(w.grMyTimePointsStandings(p).rows[0].totalPoints,16);
});
test('explicit second round on the same course has a separate personal key and points',()=>{
  const p=group();
  for(const id of ['a','b']){
    const m=imported(id);
    assert.ok(w.grUpsertMission(p,m).ok);
    w.grAttachScorecardSeeds(m,p);
  }
  assert.equal(p.missions.length,2);
  assert.equal(new Set(p.missions.map(m=>m.results[0].scorecard_seed.fingerprint)).size,2);
  assert.equal(w.grMyTimePointsStandings(p).rows[0].totalPoints,32);
});
test('a changed legacy upload with a fresh ID requires review before mutating standings',()=>{
  const p=group();
  for(const id of ['a','b']){
    const m=imported(id);
    delete m.outing_key;
    m.notes='';
    if(id==='b')m.results[0].gross++;
    const r=w.grUpsertMission(p,m);
    if(id==='b')assert.equal(r.needsReview,true);
  }
  assert.equal(p.missions.length,1);
  assert.equal(p.missions[0].results[0].gross,82);
});

test('a different Mission with identical totals keeps its personal round',async()=>{
  const {writes,result}=await seed({existing:false,prior:{...prior,course_id:'blue',source_key:'mission:first'}});
  assert.equal(result.saved,1);
  assert.equal(result.linked,0);
  assert.ok(!writes.some(w=>w.where.id==='old'));
  const row=writes.find(w=>w.table==='golfiq_rounds').values;
  assert.equal(row.source_key,'mission:test');
  assert.equal(row.scores[0],null);
  assert.equal(row.scores[9],5);
});

test('archived Masters plaque keeps Cup points without generating a course or personal Round',async()=>{
  const window={};
  for(const file of ['platoon-mission-core.js','mytime-masters-2026-seed.js'])
    vm.runInNewContext(read(file),{window,crypto});
  const group={name:'My Time',members:[{id:'p',name:'Mike Sweeney'}],missions:[]};
  window.grEnsureMyTimeMasters2026(group);
  const event=group.missions.find(m=>m.id===window.grMyTimeMasters2026Id);
  const row=event.results.find(r=>r.hole_detail_canonical_id==='p');
  assert.equal(row.raw_points,18);
  const stale={member_id:'p',fingerprint:'old',date:event.date,net:row.net,course_name:event.locationName};
  const db=database({existing:false});
  row.scorecard_seed=stale;
  await api.seedLinkedPersonalRounds(db,'group',group);
  assert.equal(db.writes.length,0,'old browser payload must not create a personal record');
  window.grEnsurePlatoonScorecardSeeds(group);
  assert.equal(row.scorecard_seed,undefined);
  assert.equal(row.raw_points,18);
  assert.equal(event.photos.length,1);
  const real={id:'real-play',type:'battle',status:'completed',date:event.date,locationName:'Real course',
    results:[{hole_detail_canonical_id:'p',net:70}]};
  window.grAttachScorecardSeeds(real,group);
  assert.equal(real.results[0].scorecard_seed.course_name,'Real course');
});
