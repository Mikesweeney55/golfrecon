/**
 * Locker photo sync helpers: desktop must be able to receive bytes from the server.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const failures=[],passes=[];
const assert=(c,l)=>{if(c)passes.push(l);else failures.push(l)};

const store=new Map();
const window={
  localStorage:{
    getItem:k=>store.has(k)?store.get(k):null,
    setItem:(k,v)=>store.set(k,String(v)),
    removeItem:k=>store.delete(k)
  },
  document:{
    documentElement:{dataset:{}},
    getElementById:()=>null,
    createElement:()=>({id:'',textContent:'',style:{},appendChild(){},setAttribute(){}}),
    head:{appendChild(){}},
    body:{appendChild(){},dataset:{},addEventListener(){}},
    querySelector:()=>null,
    querySelectorAll:()=>[],
    addEventListener(){}
  }
};
window.loadPlatoonLocal=()=>({id:'t',name:'My Time',members:[],missions:[],hqMeta:{blogPosts:[]}});
window.savePlatoonLocal=()=>{};
const ctx=vm.createContext({
  window,
  document:window.document,
  localStorage:window.localStorage,
  console,
  loadPlatoonLocal:window.loadPlatoonLocal,
  savePlatoonLocal:window.savePlatoonLocal,
  MutationObserver:class{observe(){}},
  requestAnimationFrame:f=>f(),
  setTimeout:()=>0
});
for(const f of ['platoon-recap-shared.js','platoon-mission-core.js','platoon-hq-records.js','platoons-v15-real.js']){
  vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
}

const photo='data:image/jpeg;base64,abc123';
const p={
  id:'my-time',
  name:'My Time',
  members:[],
  missions:[],
  hqMeta:{blogPosts:[{id:'bp1',authorName:'Mike',body:'pic',hasPhoto:true,photoId:'bp1'}]}
};
window.grHydrateBlogPhotos(p);
assert(!p.hqMeta.blogPosts[0].photoData,'hydrate without side bytes leaves photo empty');

window.grHydrateBlogPhotos({
  id:'my-time',
  hqMeta:{blogPosts:[{id:'bp1',photoData:photo,hasPhoto:true,photoId:'bp1'}]}
});
const hydrated={
  id:'my-time',
  hqMeta:{blogPosts:[{id:'bp1',authorName:'Mike',body:'pic',hasPhoto:true,photoId:'bp1'}]}
};
window.grHydrateBlogPhotos(hydrated);
assert(hydrated.hqMeta.blogPosts[0].photoData===photo,'side storage restores locker photo bytes');

const snap=window.grSnapshotPlatoonForServer(hydrated);
assert(snap.hqMeta.blogPosts[0].photoData===photo,'server snapshot includes locker photo bytes');

const thinServer={hqMeta:{blogPosts:[{id:'bp1',hasPhoto:true,photoId:'bp1'}]}};
assert(window.grLockerPhotosNeedServerPush(hydrated,thinServer)===true,'device re-pushes when server lacks photo bytes');
assert(window.grLockerPhotosNeedServerPush(hydrated,{hqMeta:{blogPosts:[{id:'bp1',photoData:photo}]}})==false,'no re-push when server already has bytes');

const summary={ok:failures.length===0,passed:passes.length,failed:failures.length,failures,passes};
console.log(JSON.stringify(summary,null,2));
if(failures.length){
  console.error('FAILED:',failures.join('; '));
  process.exit(1);
}
console.log(`All ${passes.length} locker photo checks passed.`);
