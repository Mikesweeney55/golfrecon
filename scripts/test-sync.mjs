import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('index.html'),edge=read('supabase/functions/platoon-import/index.ts');
function part(s,a,b){
  const i=s.indexOf(a),j=s.indexOf(b,i+1);
  assert.ok(i>=0&&j>i);
  return s.slice(i,j);
}
test('all inline and auxiliary scripts parse and both edge files strip',()=>{
  new vm.Script(part(html,'<script>','</script>').slice(8));
  for(const [,f] of html.matchAll(/<script src="([\w.-]+\.js)/g))new vm.Script(read(f),{filename:f});
  for(const f of [edge,read('supabase/functions/golfiq-import/index.ts')])stripTypeScriptTypes(f);
});
const row=(syncRevision='one',title='initial')=>({id:'g',serverId:'g',syncRevision,title});
function device(call){
  const storage=new Map();
  let cache=row();
  const ctx={window:{},structuredClone,render(){},state:{view:'groups'},PLATOON_LOCAL_KEY:'local',
    localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},
    loadPlatoonLocal:()=>cache,writePlatoonLocal:p=>{cache=structuredClone(p)},callPlatoonFunction:call};
  const script=part(html,'let platoonEpoch','function platoonRoleLabel');
  return {...vm.runInNewContext("let platoonSyncBusy=false,platoonSyncError='';"+script+
    ';({save:savePlatoonLocal,refresh:syncPlatoonFromServer,error:()=>platoonSyncError})',ctx),cache:()=>cache};
}
test('two queued edits wait for acknowledgement and preserve the latest snapshot',async()=>{
  const gate=Promise.withResolvers(),sent=[];
  const d=device(async({snapshot})=>{
    sent.push(snapshot.syncRevision);
    if(sent.length===1)await gate.promise;
    return {platoon:row(String(sent.length),snapshot.title)};
  });
  const a=d.save(row('one','old')),b=d.save(row('one','new'));
  assert.deepEqual(sent,['one']);
  assert.equal(d.cache().title,'new');
  gate.resolve();await Promise.all([a,b]);
  assert.deepEqual(sent,['one','1']);
  assert.equal(d.cache().title,'new');
  assert.equal(d.cache().syncRevision,'2');
});
test('a late refresh cannot overwrite a newer edit',async()=>{
  const gate=Promise.withResolvers();
  const d=device(({action})=>action==='bootstrap'?gate.promise:{platoon:row('two','new')});
  const refresh=d.refresh();
  await d.save(row('one','new'));
  gate.resolve({platoon:row()});await refresh;
  assert.equal(d.cache().title,'new');
});
test('failed save blocks automatic refresh and subsequent stale writes',async()=>{
  let calls=0;
  const d=device(async()=>{calls++;throw Error('PLATOON_STALE')});
  assert.match((await d.save(row())).error,/unconfirmed/);
  await d.refresh();
  assert.ok((await d.save(row())).error);
  assert.equal(calls,1);
});
test('personal update failure is visible despite successful group write',async()=>{
  const d=device(async()=>({platoon:row('two'),personalRounds:{errors:['failed']}}));
  assert.equal((await d.save(row())).partial,1);
  assert.match(d.error(),/review/);
});
function server(){
  let rev='one';
  const db={from:()=>({select(){return this},update(v){this.next=v.sync_revision;return this},eq(k,v){if(k==='sync_revision')this.expected=v;return this},
    maybeSingle(){if(this.expected!==rev)return {data:null};rev=this.next;return {data:{id:'g'}}}})};
  const fn=vm.runInNewContext(stripTypeScriptTypes(part(edge,'async function withRevision','async function deleteMission'))+
    ';withRevision',{crypto,readPlatoonState:async()=>row(rev)});
  return {write:(token,work)=>fn(db,'g',token,work),revision:()=>rev};
}
test('simultaneous writers and replay after deletion cannot both commit',async()=>{
  const s=server(),gate=Promise.withResolvers();
  let writes=0;
  const a=s.write('one',async()=>{writes++;await gate.promise});
  await assert.rejects(s.write('one',()=>writes++),/STALE/);
  gate.resolve();await a;
  await assert.rejects(s.write('one',()=>writes++),/STALE/);
  assert.equal(writes,1);
});
test('an interrupted write advances the revision and releases the lock',async()=>{
  const s=server();
  await assert.rejects(s.write('one',()=>{throw Error('partial')}),/partial/);
  assert.notEqual(s.revision(),'one');
  assert.ok(!s.revision().startsWith('busy:'));
  await s.write(s.revision(),async()=>1);
});
test('history load contains no automatic round deletion',()=>{
  const src=read('supabase/functions/golfiq-import/index.ts');
  assert.doesNotMatch(part(src,'async function bootstrapCore','const puttingDetails = view.putting'),/\.delete\(/);
});
