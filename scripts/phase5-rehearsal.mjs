// Node 24, offline only. No connection string, external inputs or persistent database.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const core=read('platoon-mission-core.js');
const edge=read('supabase/functions/platoon-import/index.ts');
const w={grCanonicalMember:(p,n)=>p.members.find(m=>m.name===n)};
vm.runInNewContext(core,{window:w,crypto});
// Read discriminator from code, never read historical fixtures.
const marker=core.match(/m.id==='(mission-2026-mytime-masters)'/);
if(marker)marker[2]='[[GR_SEED:mytime-masters-2026:';
assert.ok(marker);
const player={id:'p',name:'Alpha'}, rival={id:'q',name:'Beta'};
const event=(id,date,points,notes='')=>({id,date,notes,type:'battle',status:'completed',
  results:[player,rival].map((m,i)=>({player_name:m.name,hole_detail_canonical_id:m.id,
    raw_points:points[i],net:70+i}))});
const plaque=event(marker[1],'2099-01-01',[11,2]);
const war={type:'war',id:'series',format:'Points'};
const group={members:[player,rival],missions:[plaque,war,
  event('leg1','2099-02-01',[2,6],'[[GR_WAR:series]]'),
  event('leg2','2099-02-02',[3,4],'[[GR_WAR:series]]')]};
function standings(g){
  return JSON.parse(JSON.stringify([
    w.grMyTimePointsStandings(g).rows.map(r=>[r.name,r.totalPoints,r.played,r.points]),
    w.grWarStandings(g,war).rows.map(r=>[r.name,r.points,r.played,r.totalNet])
  ]));
}
const ranks=standings(group);
assert.deepEqual(ranks[0].map(r=>r.slice(0,3)),[['Alpha',16,3],['Beta',12,3]]);
assert.deepEqual(ranks[1],[['Beta',10,2,142],['Alpha',5,2,140]]);
const start=edge.indexOf('function mergeMissingRoundArray'), end=edge.indexOf('function mergeBlogPhotoBytes',start);
assert.ok(start>=0&&end>start);
let courses=0,writes=0;
const seed=vm.runInNewContext(stripTypeScriptTypes(edge.slice(start,end))+'\nseedLinkedPersonalRounds',{
  text:v=>String(v??'').trim(),
  ensureMissionCourse:async()=>{courses++;return {id:'test'}},
  persistRound:async()=>{writes++}
});
const mock={from:t=>({data:t==='golfrecon_platoon_members'?[{id:'p',user_id:'u'}]:[],
  select(){return this},eq(){return this},maybeSingle(){return {data:null}},limit(){return this}})};
for(const m of [structuredClone(plaque),event('copy',plaque.date,[11,2],marker[2]+'test]]'),
                event('ordinary','2099-05-01',[1,2],'[[GR_SINGLE_ROUND]]')]){
  m.results[0].scorecard_seed={fingerprint:'stale',member_id:'p',net:70,date:m.date};
  const result=await seed(mock,'g',{missions:[m]});
  assert.equal(result.errors.length,0);
  const expected=Number(m.id==='ordinary');
  assert.deepEqual([courses,writes,result.saved],[expected,expected,expected]);
  w.grAttachScorecardSeeds(m,group);
  assert.equal(Boolean(m.results[0].scorecard_seed),!!expected);
  assert.equal(m.results[0].raw_points,expected?1:11);
}
console.log('PASS browser and Edge guards by ID and tag; net-only control wrote once');

const db=new DatabaseSync(':memory:');
const run=(s,...args)=>db.prepare(s).run(...args);
const all=(s,...args)=>db.prepare(s).all(...args).map(r=>({...r}));
const one=(s,...args)=>all(s,...args)[0];
db.exec(`
 pragma foreign_keys=on;
 create table league(payload text);
 create table receipt(id text primary key,owner text,day text,course text,tee text,
   gross int,net int,n int,origin text,detail text);
 create table card(id text primary key,primary_id text unique references receipt,
   source text unique,scores text);
 create table putting(receipt_id text references receipt,hole int,putts int,primary key(receipt_id,hole));
 create table secondary(receipt_id text primary key references receipt,card_id text references card);
 create table decision(card_id text primary key references card,action text,target text references card);
 create view cards as select c.*,r.owner,r.day,r.course,r.tee,r.gross,r.net,r.n,r.origin
   from card c join receipt r on c.primary_id=r.id;
 create view visible as select * from cards where id not in
   (select card_id from decision where action in ('exclude','redirect'));
`);
run('insert into league values (?)',JSON.stringify(group));
const json=JSON.stringify;
const scores=Array.from({length:18},(_,i)=>4+i%2);
function fixture(id,day,course,tee,values,gross=81,net=70,origin='mission',extra=false,owner='u'){
  const detail=values.map((score,i)=>({hole:i+1,score})).reverse();
  run('insert into receipt values(?,?,?,?,?,?,?,?,?,?)',id,owner,'2099-'+day,course,tee,gross,net,18,origin,json(detail));
  if(!extra)run('insert into card values(?,?,?,?)','r-'+id,id,origin+':'+id,json(values));
  else for(const h of detail)run('insert into putting values(?,?,?)',id,h.hole,1+h.hole%2);
}
fixture('plaque','01-01','Trophy','-',[],null,250,'aggregate');
for(const [key,day,venue,alias,tee] of [['alias','01-02','Dunes','Dunes GC','A'],['tee','01-03','Pines','Pines','B']]){
  fixture(key+'-full',day,venue,'A',scores,81,70,'personal');
  fixture(key+'-short',day,alias,tee,[]);
}
fixture('first','02-01','East','A',scores);
fixture('second','02-02','West','A',scores);
fixture('empty','02-02','Final','-',[],null,null);
for(let i=1;i<=6;i++){
  const day='03-0'+i;
  fixture('base'+i,day,'Lake','A',scores);
  fixture('extra'+i,day,'Lake','A',scores,81,70,'personal',true);
}
// Same totals with swapped scores, wrong tee, another owner and ambiguous exact cards.
for(const [id,tee,vals,owner] of [['swap','A',[...scores].reverse(),'u'],['wrong','B',scores,'u'],['other','A',scores,'v']])
  fixture(id,'03-01','Lake',tee,vals,81,70,'personal',true,owner);
for(const id of ['tie1','tie2','tie-extra'])fixture(id,'04-01','Hill','A',scores,81,70,'mission',id==='tie-extra');
const dump=()=>json(['league','receipt','card','putting','secondary','decision'].map(t=>all('select * from '+t+' order by rowid')));
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
const stats=()=>Object.values(one('select count(*),count(gross),sum(gross),sum(net),sum(json_array_length(scores)) from visible'));
const base=dump();
const originals=()=>json([all('select * from cards order by id'),all('select * from receipt order by id'),all('select * from putting order by 1,2')]);
const immutable=originals();
const resolve=id=>one(`select coalesce(d.target,c.id) as dest, d.action from card c
 left join decision d on d.card_id=c.id where c.primary_id=?
 union all select card_id,null from secondary where receipt_id=?`,id,id);
function replay(id){
  const prior=resolve(id);
  if(prior)return prior.action==='exclude'?'blocked':prior.action==='review'?'review':prior.dest;
  const r=one('select * from receipt where id=?',id);
  const h=JSON.parse(r.detail).sort((a,b)=>a.hole-b.hole);
  if(r.n!==18||h.length!==18||!h.every((v,i)=>v.hole===i+1&&Number.isInteger(v.score)&&v.score>0)
      ||h.reduce((s,v)=>s+v.score,0)!==r.gross)return 'review';
  const matches=all(`select id from visible where owner=? and day=? and course=? and tee=?
    and gross=? and net=? and n=? and scores=? and origin='mission'`,
    r.owner,r.day,r.course,r.tee,r.gross,r.net,r.n,json(h.map(v=>v.score)));
  if(matches.length!==1)return 'review';
  run('insert into secondary values(?,?)',id,matches[0].id);
  return matches[0].id;
}
function decide(id,action,target=null){
  const prev=one('select action,target from decision where card_id=?',id);
  if(prev)assert.deepEqual(prev,{action,target});
  else run('insert into decision values(?,?,?)',id,action,target);
}
function reconcile(approved=false){
  const p=one("select * from cards where source='aggregate:plaque'");
  assert.ok(p.origin==='aggregate'&&p.primary_id==='plaque'&&p.day===plaque.date&&p.gross===null&&p.scores==='[]');
  assert.equal(one('select count(*) n from putting where receipt_id=?',p.primary_id).n,0);
  decide(p.id,'exclude');
  for(const k of ['alias','tee']){
    const [full,short]=all('select * from cards where id in (?,?) order by id','r-'+k+'-full','r-'+k+'-short');
    for(const field of ['owner','day','gross','net','n'])assert.equal(full[field],short[field]);
    assert.ok(full.scores===json(scores)&&short.scores==='[]');
    assert.equal(full.course!==short.course,k==='alias');
    assert.equal(full.tee!==short.tee,k==='tee');
    // Only a separate, hypothetical approval permits these two exact redirects.
    decide(short.id,approved?'redirect':'review',approved?full.id:null);
  }
  for(const c of all("select * from cards where gross is null and scores='[]' and origin<>'aggregate'"))decide(c.id,'review');
  const pending=all('select id from receipt where id not in (select primary_id from card) order by id')
    .filter(r=>replay(r.id)==='review').map(r=>r.id);
  assert.deepEqual(pending,['other','swap','tie-extra','wrong']);
}
assert.deepEqual(stats(),[16,14,1134,1230,216]);
for(const approved of [false,true]){
  db.exec('begin immediate');
  try{
    reconcile(approved);
    const after=dump();
    assert.deepEqual(stats(),approved?[13,12,972,840,216]:[15,14,1134,980,216]);
    assert.equal(one("select count(*) n from visible where course='Trophy'").n,0);
    assert.deepEqual(all("select id,day from visible where day like '2099-02-%' order by id"),[
      {id:'r-empty',day:'2099-02-02'},{id:'r-first',day:'2099-02-01'},{id:'r-second',day:'2099-02-02'}]);
    assert.deepEqual(standings(JSON.parse(one('select payload from league').payload)),ranks);
    assert.equal(one('select count(*) n from secondary').n,6);
    assert.equal(one('select sum(json_array_length(detail)) n from secondary s join receipt r on r.id=s.receipt_id').n,108);
    assert.equal(one('select count(*) n from secondary join putting using(receipt_id)').n,108);
    const changes=one('select total_changes() n').n;
    for(let i=1;i<=6;i++){
      assert.equal(replay('extra'+i),'r-base'+i);
      assert.equal(replay('base'+i),'r-base'+i);
    }
    assert.equal(replay('plaque'),'blocked');
    assert.equal(replay('empty'),'review');
    for(const k of ['alias','tee']){
      assert.equal(replay(k+'-short'),approved?'r-'+k+'-full':'review');
      assert.equal(replay(k+'-full'),'r-'+k+'-full');
    }
    reconcile(approved);
    assert.equal(one('select total_changes() n').n,changes);
    assert.equal(dump(),after);
    assert.equal(originals(),immutable);
    assert.deepEqual(all('pragma foreign_key_check'),[]);
    console.log(approved?'Hypothetical approvals':'Review only',stats(),hash(after),
      'PASS IDs, standings, 6 links, 108 scores + 108 putting rows, replay + rerun zero writes');
  }finally{db.exec('rollback')}
  assert.equal(dump(),base);
  console.log('PASS rollback',hash(base));
}
db.exec('begin');
assert.throws(()=>{
  reconcile();
  run("insert into secondary values('wrong','missing')");
},/FOREIGN KEY/);
db.exec('rollback');
assert.equal(dump(),base);
console.log('PASS injected failure rollback',hash(base));
// After commit, undo only this batch's new associations and decisions.
// The synthetic database starts with both overlay tables empty.
db.exec('begin');
reconcile(true);
const links=all('select * from secondary'), actions=all('select * from decision');
const committed=dump();
db.exec('commit');
function undo(){
  db.exec('begin immediate');
  try{
    assert.ok(dump()===committed,'state changed; review before undo');
    for(const r of links)assert.equal(run('delete from secondary where receipt_id=? and card_id=?',r.receipt_id,r.card_id).changes,1);
    for(const r of actions)assert.equal(run('delete from decision where card_id=? and action=? and target is ?',r.card_id,r.action,r.target).changes,1);
    assert.equal(dump(),base);
    db.exec('commit');
  }catch(e){db.exec('rollback');throw e}
}
run("update decision set action='hold' where card_id='r-empty'");
assert.throws(undo,/state changed/);
run("update decision set action='review' where card_id='r-empty'");
undo();
assert.equal(dump(),base);
console.log('PASS guarded post-commit undo and drift refusal',hash(base));
db.close();
