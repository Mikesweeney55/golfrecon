(()=>{
'use strict';
const E=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
let platoonSubpage='home',calendarCursor=null;
function renderGroups(){try{if(typeof render==='function')render()}catch{}}
function goSubpage(name){platoonSubpage=name||'home';renderGroups()}
function subNav(){const tabs=[{id:'home',label:'Home'},{id:'calendar',label:'Calendar'},{id:'blog',label:'Locker'}];return `<nav class="gr-platoon-subnav" aria-label="Platoons sections">${tabs.map(t=>`<button type="button" class="gr-platoon-subtab ${platoonSubpage===t.id?'active':''}" data-gr-subnav="${t.id}">${E(t.label)}</button>`).join('')}</nav>`}
function withSubNav(html){return `<div class="gr-platoons-shell">${platoonSyncError?`<div role="status" class="platoon-notice">${E(platoonSyncError)} ${!platoonPending&&(platoonBlocked||hasPendingPlatoon())?'<button class="button secondary" onclick="reviewPlatoonCopy()">Review server copy</button>':''}</div>`:''}${html||''}${subNav()}</div>`}
function subHead(title,sub){
  const p=typeof loadPlatoonLocal==='function'?loadPlatoonLocal():null;
  const name=p?.name||'My Time';
  const logo=p?.logoData
    ?`<img class="gr-subhead-logo-img" src="${E(p.logoData)}" alt="${E(name)} logo">`
    :`<span class="gr-subhead-logo-fallback" aria-hidden="true">${E(String(name).replace(/[^A-Za-z0-9]/g,'').slice(0,2).toUpperCase()||'MT')}</span>`;
  return `<div class="gr-subhead"><div><div class="eyebrow">PLATOONS</div><h2 style="margin:4px 0 0">${E(title)}</h2>${sub?`<div class="muted" style="font-size:var(--fs-data);margin-top:4px">${E(sub)}</div>`:''}</div><button class="gr-subhead-logo-btn" type="button" data-platoon-home title="${E(name)} Clubhouse" aria-label="${E(name)} Clubhouse">${logo}</button></div>`;
}
function monthStart(){if(calendarCursor)return new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),1);const now=new Date(),rows=(loadPlatoonLocal().missions||[]).filter(m=>m.date&&m.type!=='war').map(m=>new Date(m.date+'T12:00:00')).filter(d=>!isNaN(d));const next=rows.filter(d=>d>=new Date(now.getFullYear(),now.getMonth(),now.getDate())).sort((a,b)=>a-b)[0];calendarCursor=new Date((next||now).getFullYear(),(next||now).getMonth(),1);return calendarCursor}
const MISSION_FORMATS=[
  'Stroke play (gross)',
  'Stroke play (net)',
  'Stableford',
  'Match play',
  'Best Ball / Fourball',
  'Scramble',
  'Alternate Shot / Foursomes',
  'Skins',
  'Nassau',
  'Points',
  'Wolf',
  'Other'
];
const TEE_HOURS=['05','06','07','08','09','10','11','12','13','14','15','16','17','18'];
const TEE_MINS=['00','10','20','30','40','50'];
function parseTeeParts(t){
  const m=String(t||'').match(/^(\d{1,2}):(\d{2})/);
  if(!m)return {h:'07',min:'00'};
  let h=Math.min(18,Math.max(5,Number(m[1])));
  let min=Math.round(Number(m[2])/10)*10;
  if(min===60){min=0;h=Math.min(18,h+1)}
  if(min<0)min=0;
  return {h:String(h).padStart(2,'0'),min:String(min).padStart(2,'0')};
}
function teeHourLabel(h){
  const n=Number(h);const ampm=n>=12?'PM':'AM';const twelve=((n+11)%12)+1;
  return `${twelve} ${ampm}`;
}
function teeTimeWheelMarkup(id,value){
  const {h,min}=parseTeeParts(value);
  return `<div class="gr-tee-wheel" data-tee-for="${E(id)}">
    <input type="hidden" id="${E(id)}" value="${E(h+':'+min)}">
    <div class="gr-tee-wheel-cols">
      <label class="gr-tee-wheel-col"><span>Hour</span><select id="${E(id)}H" class="gr-tee-select" aria-label="Tee hour">${TEE_HOURS.map(x=>`<option value="${x}" ${x===h?'selected':''}>${teeHourLabel(x)}</option>`).join('')}</select></label>
      <label class="gr-tee-wheel-col"><span>Min (10)</span><select id="${E(id)}M" class="gr-tee-select" aria-label="Tee minutes">${TEE_MINS.map(x=>`<option value="${x}" ${x===min?'selected':''}>:${x}</option>`).join('')}</select></label>
    </div>
  </div>`;
}
function wireTeeTimeWheel(root,id,onChange){
  const sync=()=>{
    const hh=root.querySelector('#'+id+'H')?.value||'07';
    const mm=root.querySelector('#'+id+'M')?.value||'00';
    const el=root.querySelector('#'+id);
    if(el)el.value=`${hh}:${mm}`;
    onChange?.(el?.value||'');
  };
  root.querySelector('#'+id+'H')?.addEventListener('change',sync);
  root.querySelector('#'+id+'M')?.addEventListener('change',sync);
  sync();
}
window.grTeeTimeWheelMarkup=teeTimeWheelMarkup;
window.grWireTeeTimeWheel=wireTeeTimeWheel;
function isoDate(y,m,d){return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
function calendarView(){
  const p=loadPlatoonLocal(),cur=monthStart(),y=cur.getFullYear(),m=cur.getMonth(),first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
  if(typeof runMyTimeCupRepair==='function')runMyTimeCupRepair(p,{push:false});
  const missions=(p.missions||[]).filter(x=>x.type!=='war'&&x.date&&!(typeof window.grIsCupDuplicateMission==='function'&&window.grIsCupDuplicateMission(x))),map={};
  missions.forEach(x=>{const d=new Date(x.date+'T12:00:00');if(d.getFullYear()===y&&d.getMonth()===m)(map[d.getDate()]||=[]).push(x)});
  let cells='';
  for(let i=0;i<first;i++)cells+='<div class="gr-cal-pad" aria-hidden="true"></div>';
  for(let d=1;d<=days;d++){
    const items=map[d]||[],iso=isoDate(y,m,d),busy=items.length>0;
    const shown=items.slice(0,2);
    const extra=items.length-shown.length;
    const missionBits=shown.map(x=>{
      const label=String(x.title||x.locationName||'Mission').trim()||'Mission';
      return `<span class="gr-cal-mission" data-mission="${E(x.id)}" title="${E(label)}"><span class="gr-cal-mission-ico" aria-hidden="true">⛳</span><span class="gr-cal-mission-txt">${E(label)}</span></span>`;
    }).join('')+(extra>0?`<span class="gr-cal-more">+${extra}</span>`:'');
    cells+=`<button type="button" class="gr-cal-day ${busy?'has-missions':''}" data-cal-iso="${E(iso)}" aria-label="${busy?`${items.length} mission${items.length===1?'':'s'} on ${E(iso)}`:`Schedule mission on ${E(iso)}`}"><div class="gr-cal-daynum">${d}</div>${missionBits}${busy?'':`<span class="gr-cal-add" aria-hidden="true"><span class="gr-cal-add-full">+ Mission</span><span class="gr-cal-add-short">+</span></span>`}</button>`;
  }
  const label=cur.toLocaleString(undefined,{month:'long',year:'numeric'});
  return `${subHead('Calendar',p.name||'My Time')}<div class="card gr-cal-card"><div class="gr-cal-nav"><button class="icon-button" type="button" data-cal-prev aria-label="Previous month">‹</button><strong>${E(label)}</strong><button class="icon-button" type="button" data-cal-next aria-label="Next month">›</button></div><p class="muted gr-cal-hint">Tap a day to schedule a Mission. Tap an existing Mission to open it.</p><div class="gr-cal-dows">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<div>${x}</div>`).join('')}</div><div class="gr-cal-grid">${cells}</div></div>`;
}
const BLOG_PROMPTS=[
  'That chip was 90% luck and 10% denial.',
  'Buying drinks for the first birdie of the day.',
  'Prop: someone three-putts 14 before noon.',
  'Post your "this is fine" face after the last tee shot.',
  'Who owed who a beer after last Mission?',
  'Hottest take in the platoon — go.'
];
const BLOG_TONES=[
  {id:'trash',label:'Trash'},
  {id:'flex',label:'Flex'},
  {id:'prop',label:'Prop'},
  {id:'recap',label:'Recap'},
  {id:'chatter',label:'Chatter'}
];
const BLOG_REACTS=[
  {id:'fire',label:'🔥'},
  {id:'dead',label:'💀'},
  {id:'salute',label:'🫡'},
  {id:'cap',label:'🧢'}
];
const BLOG_PHOTOS_KEY='golfreconPlatoonBlogPhotosV1';
let blogComposerTone='trash';
let blogPendingPhoto=null;
let blogPendingBody='';
let blogPhotoBusy=false;
let blogReplyOpenId=''; // only one reply box open — keeps a single clear place to compose
function blogPhotosStorageKey(p){return BLOG_PHOTOS_KEY+':'+String(p?.id||p?.serverId||'local')}
function readBlogPhotosSide(p){
  const merged={};
  const keys=new Set([blogPhotosStorageKey(p),BLOG_PHOTOS_KEY+':local']);
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k&&k.startsWith(BLOG_PHOTOS_KEY+':'))keys.add(k);
    }
  }catch{}
  for(const key of keys){
    try{
      const raw=localStorage.getItem(key);
      const obj=raw?JSON.parse(raw):{};
      if(obj&&typeof obj==='object')Object.assign(merged,obj);
    }catch{}
  }
  return merged;
}
function writeBlogPhotosSide(p,map){
  try{
    const clean={};
    for(const [id,dataUrl] of Object.entries(map||{})){
      if(id&&typeof dataUrl==='string'&&dataUrl.startsWith('data:'))clean[id]=dataUrl;
    }
    const payload=JSON.stringify(clean);
    localStorage.setItem(blogPhotosStorageKey(p),payload);
    // Mirror under :local so id/serverId flips after sync cannot orphan photos.
    localStorage.setItem(BLOG_PHOTOS_KEY+':local',payload);
  }catch(err){
    console.warn('Locker photo storage failed',err);
    throw new Error('Could not save that photo on this device (storage full?). Try a smaller image.');
  }
}
function blogPhotoOf(p,post){
  if(!post)return '';
  if(post.photoData&&String(post.photoData).startsWith('data:'))return post.photoData;
  if(!post.hasPhoto)return '';
  const map=readBlogPhotosSide(p);
  return map[post.photoId||post.id]||'';
}
function rememberBlogPhoto(p,postId,dataUrl){
  if(!postId||!dataUrl)return;
  const map=readBlogPhotosSide(p);
  map[postId]=dataUrl;
  writeBlogPhotosSide(p,map);
}
/** Re-attach locker photo bytes after sync (server hq_meta never keeps reliable data-URLs). */
function hydrateBlogPhotos(p){
  if(!p)return p;
  p.hqMeta=p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{};
  if(!Array.isArray(p.hqMeta.blogPosts))p.hqMeta.blogPosts=[];
  const map=readBlogPhotosSide(p);
  let sideDirty=false;
  for(const post of p.hqMeta.blogPosts){
    if(!post||typeof post!=='object')continue;
    const id=String(post.photoId||post.id||'');
    if(post.photoData&&String(post.photoData).startsWith('data:')){
      if(id&&map[id]!==post.photoData){map[id]=post.photoData;sideDirty=true}
      post.hasPhoto=true;
      if(id)post.photoId=id;
      continue;
    }
    if(id&&map[id]){
      post.photoData=map[id];
      post.hasPhoto=true;
      post.photoId=id;
    }
  }
  if(sideDirty){
    try{writeBlogPhotosSide(p,map)}catch(e){console.warn('Locker photo hydrate save failed',e)}
  }
  return p;
}
function blogPostsWithoutPhotoBytes(posts){
  return (Array.isArray(posts)?posts:[]).map(post=>{
    if(!post||typeof post!=='object')return post;
    const photoData=post.photoData;
    const rest={...post};
    delete rest.photoData;
    if(photoData&&String(photoData).startsWith('data:')){
      rest.hasPhoto=true;
      if(!rest.photoId)rest.photoId=rest.id;
    }
    return rest;
  });
}
/** Persist photo bytes to side storage and strip them from the object we stringify into the main platoon key. */
function preparePlatoonForLocalWrite(p){
  if(!p)return p;
  // Move any in-memory bytes to side storage first — do NOT JSON.stringify posts while they still hold data-URLs.
  const livePosts=p.hqMeta?.blogPosts;
  if(Array.isArray(livePosts)){
    for(const post of livePosts){
      if(post?.photoData&&String(post.photoData).startsWith('data:')){
        try{rememberBlogPhoto(p,post.photoId||post.id,post.photoData)}catch(e){console.warn(e)}
      }
    }
  }
  const slim={
    ...p,
    hqMeta:{
      ...(p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{}),
      blogPosts:blogPostsWithoutPhotoBytes(p.hqMeta?.blogPosts)
    }
  };
  try{return JSON.parse(JSON.stringify(slim))}
  catch(e){
    console.warn('preparePlatoonForLocalWrite clone failed',e);
    return slim;
  }
}
/** True when this device has locker photo bytes the server snapshot is still missing. */
function lockerPhotosNeedServerPush(hydrated,serverRaw){
  const serverPosts=Array.isArray(serverRaw?.hqMeta?.blogPosts)?serverRaw.hqMeta.blogPosts:[];
  const serverHasPhoto=new Set(
    serverPosts
      .filter(p=>p&&p.photoData&&String(p.photoData).startsWith('data:'))
      .map(p=>String(p.photoId||p.id||''))
      .filter(Boolean)
  );
  for(const post of (hydrated?.hqMeta?.blogPosts||[])){
    if(!post?.photoData||!String(post.photoData).startsWith('data:'))continue;
    const id=String(post.photoId||post.id||'');
    if(id&&!serverHasPhoto.has(id))return true;
  }
  return false;
}
/**
 * Server snapshot must include locker photo bytes so desktop and other phones
 * can show them. Local writes still strip bytes into side storage.
 */
function snapshotPlatoonForServer(p){
  if(!p)return p;
  const clone={
    ...p,
    hqMeta:{
      ...(p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{}),
      blogPosts:Array.isArray(p.hqMeta?.blogPosts)?p.hqMeta.blogPosts.map(post=>({...post})):[]
    }
  };
  hydrateBlogPhotos(clone);
  try{return JSON.parse(JSON.stringify(clone))}
  catch(e){
    console.warn('snapshotPlatoonForServer with photos failed; falling back without bytes',e);
    return preparePlatoonForLocalWrite(p);
  }
}
window.grHydrateBlogPhotos=hydrateBlogPhotos;
window.grPreparePlatoonForLocalWrite=preparePlatoonForLocalWrite;
window.grSnapshotPlatoonForServer=snapshotPlatoonForServer;
window.grLockerPhotosNeedServerPush=lockerPhotosNeedServerPush;
function relativeBlogTime(iso){
  const t=Date.parse(iso||'');
  if(!Number.isFinite(t))return '';
  const mins=Math.round((Date.now()-t)/60000);
  if(mins<1)return 'just now';
  if(mins<60)return `${mins}m ago`;
  const hrs=Math.round(mins/60);
  if(hrs<24)return `${hrs}h ago`;
  const days=Math.round(hrs/24);
  if(days<14)return `${days}d ago`;
  try{return new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})}catch{return ''}
}
function blogAuthorInitials(name){
  const parts=String(name||'C').trim().split(/\s+/).filter(Boolean);
  if(!parts.length)return 'C';
  if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
  return (parts[0][0]+parts[parts.length-1][0]).toUpperCase();
}
function currentBlogAuthor(p){
  const meId=typeof window.grResolveCurrentPlatoonMemberId==='function'
    ?window.grResolveCurrentPlatoonMemberId(p)
    :(typeof resolveCurrentPlatoonMemberId==='function'?resolveCurrentPlatoonMemberId(p):null);
  const me=(p.members||[]).find(m=>m&&String(m.id)===String(meId))||(p.members||[]).find(m=>m&&m.role==='chief')||null;
  const name=me?memberLabel(me):(typeof db!=='undefined'?(db.player?.username||db.player?.name||'Cadet'):'Cadet');
  return {id:me?.id||'local',name};
}
function canModerateBlog(p,post){
  const me=currentBlogAuthor(p);
  if(post&&String(post.authorId)===String(me.id))return true;
  const member=(p.members||[]).find(m=>m&&String(m.id)===String(me.id));
  return member&&(member.role==='chief'||member.role==='co_chief');
}
function blogToneLabel(tone){return (BLOG_TONES.find(t=>t.id===tone)||BLOG_TONES[4]).label}
function blogPostsSorted(p){
  hydrateBlogPhotos(p);
  const posts=typeof window.grBlogPostsOf==='function'?window.grBlogPostsOf(p):(p?.hqMeta?.blogPosts||[]);
  // Latest first — pinned keeps its badge but does not jump the stack.
  return (posts||[]).slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||Number(!!b.pinned)-Number(!!a.pinned));
}
function saveBlogPosts(p,posts,{push=true}={}){
  p.hqMeta=p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{};
  // Persist any new bytes, but never abort the whole post if an old photo rewrite fails.
  for(const post of (posts||[])){
    if(post?.photoData&&String(post.photoData).startsWith('data:')){
      try{rememberBlogPhoto(p,post.photoId||post.id,post.photoData)}catch(e){console.warn('Locker photo side-save',e)}
    }
  }
  // Keep flags in hqMeta; bytes stay in side storage so localStorage / sync stay small.
  p.hqMeta.blogPosts=blogPostsWithoutPhotoBytes(posts);
  if(typeof window.grHqMetaNormalize==='function')p.hqMeta=window.grHqMetaNormalize(p.hqMeta);
  if(typeof savePlatoonLocal==='function')savePlatoonLocal(p,push);
  else if(typeof writePlatoonLocal==='function'){writePlatoonLocal(p);renderGroups()}
  else renderGroups();
}
function blogReactionCount(post,key){return (post?.reactions?.[key]||[]).length}
function blogReactedByMe(post,key,meId){return (post?.reactions?.[key]||[]).some(id=>String(id)===String(meId))}
function blogPostCard(p,post,me){
  const photo=blogPhotoOf(p,post);
  const tone=blogToneLabel(post.tone);
  const reacts=BLOG_REACTS.map(r=>{
    const n=blogReactionCount(post,r.id);
    const on=blogReactedByMe(post,r.id,me.id);
    return `<button type="button" class="gr-blog-react ${on?'is-on':''}" data-blog-react="${E(r.id)}" data-blog-post="${E(post.id)}" aria-pressed="${on?'true':'false'}" title="${E(r.id)}">${r.label}${n?`<span>${n}</span>`:''}</button>`;
  }).join('');
  const replies=(post.replies||[]).map(r=>`<div class="gr-blog-reply"><div class="gr-blog-reply-meta"><strong>${E(r.authorName)}</strong><span>${E(relativeBlogTime(r.createdAt))}</span></div><p>${E(r.body)}</p></div>`).join('');
  const canDelete=canModerateBlog(p,post);
  const canPin=canModerateBlog(p); // chief / co-chief only
  const tools=(canPin||canDelete)?`<div class="gr-blog-post-tools">
      ${canPin?`<button type="button" class="gr-blog-tool" data-blog-pin="${E(post.id)}" title="${post.pinned?'Unpin':'Pin'}">${post.pinned?'Unpin':'Pin'}</button>`:''}
      ${canDelete?`<button type="button" class="gr-blog-tool danger" data-blog-delete="${E(post.id)}" title="Delete">Delete</button>`:''}
    </div>`:'';
  return `<article class="gr-blog-post ${post.pinned?'is-pinned':''} gr-blog-tone-${E(post.tone||'chatter')}" data-blog-post-id="${E(post.id)}">
    <div class="gr-blog-post-head">
      <div class="gr-blog-avatar" aria-hidden="true">${E(blogAuthorInitials(post.authorName))}</div>
      <div class="gr-blog-post-meta">
        <div class="gr-blog-post-by"><strong>${E(post.authorName)}</strong>${post.pinned?'<span class="gr-blog-pin-badge">Pinned</span>':''}<span class="gr-blog-tone-badge">${E(tone)}</span></div>
        <div class="gr-blog-post-time">${E(relativeBlogTime(post.createdAt))}</div>
      </div>
      ${tools}
    </div>
    ${post.body?`<p class="gr-blog-body">${E(post.body)}</p>`:''}
    ${photo?`<button type="button" class="gr-blog-photo" data-blog-open-photo="${E(post.id)}"><img src="${photo.replace(/"/g,'')}" alt="Locker photo from ${E(post.authorName)}"></button>`:(post.hasPhoto?`<div class="gr-blog-photo-missing muted">Photo is still syncing from the device that posted it.</div>`:'')}
    <div class="gr-blog-reacts">${reacts}<button type="button" class="gr-blog-react gr-blog-reply-toggle ${blogReplyOpenId===post.id?'is-on':''}" data-blog-reply-toggle="${E(post.id)}" aria-expanded="${blogReplyOpenId===post.id?'true':'false'}">Reply${(post.replies||[]).length?`<span>${(post.replies||[]).length}</span>`:''}</button></div>
    ${replies?`<div class="gr-blog-replies">${replies}</div>`:''}
    ${blogReplyOpenId===post.id?`<form class="gr-blog-reply-form" data-blog-reply-form="${E(post.id)}">
      <input name="reply" maxlength="400" placeholder="Reply with heat…" autocomplete="off">
      <button class="button secondary" type="submit">Send</button>
      <button class="button secondary" type="button" data-blog-reply-cancel="${E(post.id)}">Cancel</button>
    </form>`:''}
  </article>`;
}
function blogComposerMarkup(me){
  const prompts=BLOG_PROMPTS.map(t=>`<button type="button" class="gr-blog-prompt" data-blog-prompt="${E(t)}">${E(t)}</button>`).join('');
  const tones=BLOG_TONES.map(t=>`<button type="button" class="gr-blog-tone ${blogComposerTone===t.id?'active':''}" data-blog-tone="${E(t.id)}">${E(t.label)}</button>`).join('');
  const preview=blogPendingPhoto
    ?`<div class="gr-blog-pending"><img src="${String(blogPendingPhoto).replace(/"/g,'')}" alt="Pending upload"><button type="button" class="gr-blog-tool danger" data-blog-clear-photo>Remove photo</button></div>`
    :(blogPhotoBusy?`<div class="gr-blog-pending is-busy"><span class="muted">Attaching photo…</span></div>`:'');
  const draft=blogPendingBody||'';
  return `<div class="gr-blog-composer-top">
      <div class="gr-blog-avatar is-me" aria-hidden="true">${E(blogAuthorInitials(me.name))}</div>
      <div>
        <div class="eyebrow">POST TO THE LOCKER</div>
        <div class="gr-blog-composer-as">as <strong>${E(me.name)}</strong></div>
      </div>
    </div>
    <div class="gr-blog-tones" role="group" aria-label="Post tone">${tones}</div>
    <form id="grBlogComposer">
      <textarea id="grBlogBody" name="body" rows="4" maxlength="800" placeholder="Talk trash, drop a flex, or float a prop…">${E(draft)}</textarea>
      ${preview}
      <div class="gr-blog-composer-actions">
        <label for="grBlogPhoto" class="button secondary gr-blog-photo-btn ${blogPhotoBusy?'is-busy':''}">📷 ${blogPhotoBusy?'Working…':'Photo'}</label>
        <input id="grBlogPhoto" class="gr-blog-photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" ${blogPhotoBusy?'disabled':''}>
        <button class="button primary" type="submit" ${blogPhotoBusy?'disabled':''}>${blogPhotoBusy?'Wait…':'Post'}</button>
      </div>
    </form>
    <div class="gr-blog-prompts-wrap">
      <div class="gr-blog-prompts-label">Spark it</div>
      <div class="gr-blog-prompts">${prompts}</div>
    </div>`;
}
let blogComposerOpen=false;
function openBlogComposer(){
  const p=loadPlatoonLocal();
  const me=currentBlogAuthor(p);
  const d=modal(`<div class="dialog-head"><div><div class="eyebrow">LOCKER</div><h2>Add a post</h2></div><button class="icon-button" type="button" data-blog-composer-close aria-label="Close">✕</button></div>
    <div class="gr-blog-composer gr-blog-composer-dialog">${blogComposerMarkup(me)}</div>`);
  // Set after modal() — modal clears the flag for other dialogs.
  blogComposerOpen=true;
  d.dataset.blogComposer='1';
  queueMicrotask(()=>document.getElementById('grBlogBody')?.focus());
}
function refreshBlogComposerDialog(){
  if(!blogComposerOpen)return;
  const d=document.getElementById('grPlatoonDialog');
  if(!d||!d.open||d.dataset.blogComposer!=='1'){blogComposerOpen=false;return}
  openBlogComposer();
}
function blogView(){
  const p=loadPlatoonLocal();
  const me=currentBlogAuthor(p);
  const posts=blogPostsSorted(p);
  const feed=posts.length
    ? posts.map(post=>blogPostCard(p,post,me)).join('')
    : `<div class="gr-blog-empty card"><strong>Locker’s quiet.</strong><span class="muted">Hit Add post for the first take — trash talk, a flex photo, or a prop bet.</span></div>`;
  return `${subHead('Locker Room',(p.name||'My Time')+' · trash talk · photos · props')}
  <div class="gr-blog">
    <div class="gr-blog-toolbar">
      <button class="button primary" type="button" data-blog-open-composer>+ Add post</button>
    </div>
    <section class="gr-blog-feed" aria-live="polite">
      <div class="gr-section-head"><div><div class="eyebrow">THE BOARD</div><h2>${posts.length?`${posts.length} post${posts.length===1?'':'s'}`:'Waiting on a take'}</h2></div></div>
      <div class="gr-blog-feed-list">${feed}</div>
    </section>
  </div>`;
}
function ensureBlogLightbox(){
  let box=document.getElementById('grBlogLightbox');
  if(box)return box;
  box=document.createElement('dialog');
  box.id='grBlogLightbox';
  box.className='gr-blog-lightbox';
  box.innerHTML=`<form method="dialog"><button class="gr-blog-lightbox-close" value="close" aria-label="Close">✕</button></form><img alt="Locker photo">`;
  document.body.appendChild(box);
  box.addEventListener('click',e=>{if(e.target===box)box.close()});
  return box;
}
function courseMenuName(c){
  if(typeof courseMenuLabel==='function')return courseMenuLabel(c);
  const n=c?.baseName||c?.name||'Course';
  return c?.tees?`${n} · ${c.tees}`:n;
}
function courseSelectMarkup(currentName,currentId,selectId='grMCourse'){
  const curName=String(currentName||'').trim();
  const curId=String(currentId||'').trim();
  const opts=[];
  try{
    if(typeof db!=='undefined'&&Array.isArray(db.courses)){
      const list=typeof sortedCourses==='function'?sortedCourses():db.courses.slice().sort((a,b)=>courseMenuName(a).localeCompare(courseMenuName(b)));
      for(const c of list){
        const selected=curId?String(c.id)===curId:(curName&&(c.name===curName||c.baseName===curName||courseMenuName(c)===curName));
        opts.push(`<option value="id:${E(c.id)}" ${selected?'selected':''}>${E(courseMenuName(c))}</option>`);
      }
    }
  }catch{}
  try{
    (loadPlatoonLocal().missions||[]).forEach(m=>{
      if(window.grResultsOnly?.(m))return;
      const n=String(m?.locationName||'').trim();
      if(!n||n==='Course TBD'||n==='Multi-course')return;
      if(opts.some(o=>o.includes(`>${E(n)}<`)||o.includes(`value="name:${E(n)}"`)))return;
      if(typeof db!=='undefined'&&Array.isArray(db.courses)&&db.courses.some(c=>c.name===n||c.baseName===n||courseMenuName(c)===n))return;
      opts.push(`<option value="name:${E(n)}" ${(!curId&&curName===n)?'selected':''}>${E(n)}</option>`);
    });
  }catch{}
  return `<select id="${E(selectId)}" class="gr-mission-select"><option value="">Select course…</option>${opts.join('')}<option value="__gr_add_course__">＋ Add new course…</option></select>`;
}
function mapImportFormat(raw){
  const s=String(raw||'').trim();
  if(!s)return 'Stroke play (net)';
  if(MISSION_FORMATS.includes(s))return s;
  const n=s.toLowerCase().replace(/\s+/g,' ');
  if(/stroke/.test(n)&&(/\bgross\b|\(g\)/.test(n)))return 'Stroke play (gross)';
  if(/stroke/.test(n)&&(/\bnet\b|\(n\)/.test(n)))return 'Stroke play (net)';
  if(/^stroke\s*play$/.test(n)||n==='stroke')return 'Stroke play (net)';
  if(/stableford/.test(n))return 'Stableford';
  if(/match/.test(n))return 'Match play';
  if(/best.?ball|fourball|four.?ball/.test(n))return 'Best Ball / Fourball';
  if(/scramble/.test(n))return 'Scramble';
  if(/alternate|foursome/.test(n))return 'Alternate Shot / Foursomes';
  if(/skins/.test(n))return 'Skins';
  if(/nassau/.test(n))return 'Nassau';
  if(/wolf/.test(n))return 'Wolf';
  if(/\bpoints\b/.test(n))return 'Points';
  return s;
}
function formatSelectMarkup(current,ids={}){
  const pickId=ids.pickId||'grMFormatPick';
  const otherId=ids.otherId||'grMFormatOther';
  const cur=mapImportFormat(current||'Stroke play (net)');
  const known=MISSION_FORMATS.includes(cur);
  const opts=MISSION_FORMATS.map(f=>`<option value="${E(f)}" ${(known?cur===f:(f==='Other'))?'selected':''}>${E(f)}</option>`).join('');
  return `<select id="${E(pickId)}" class="gr-mission-select">${opts}</select><input id="${E(otherId)}" class="gr-format-other" style="${known?'display:none':''}" value="${E(known?'':cur)}" placeholder="Custom format">`;
}
function resolveCourseSelection(raw){
  const v=String(raw||'').trim();
  if(!v||v==='__gr_add_course__')return {courseId:'',locationName:''};
  if(v.startsWith('id:')){
    const id=v.slice(3);
    try{
      const c=(typeof db!=='undefined'?db.courses:[]).find(x=>String(x.id)===id);
      if(c)return {courseId:c.id,locationName:courseMenuName(c)};
    }catch{}
    return {courseId:id,locationName:id};
  }
  if(v.startsWith('name:'))return {courseId:'',locationName:v.slice(5)};
  return {courseId:'',locationName:v};
}
function readMissionFormat(root,ids={}){
  const pickId=ids.pickId||'grMFormatPick';
  const otherId=ids.otherId||'grMFormatOther';
  const pick=root.querySelector('#'+pickId)?.value||'';
  if(pick==='Other')return String(root.querySelector('#'+otherId)?.value||'').trim()||'Other';
  return pick;
}
function wireFormatSelect(root,ids={},onChange){
  const pickId=ids.pickId||'grMFormatPick';
  const otherId=ids.otherId||'grMFormatOther';
  const pick=root.querySelector('#'+pickId);
  const other=root.querySelector('#'+otherId);
  const sync=()=>{
    if(other)other.style.display=pick?.value==='Other'?'block':'none';
    onChange?.(readMissionFormat(root,ids));
  };
  pick?.addEventListener('change',sync);
  other?.addEventListener('input',()=>onChange?.(readMissionFormat(root,ids)));
  sync();
}
window.grMissionFormats=MISSION_FORMATS;
window.grMapImportFormat=mapImportFormat;
window.grFormatSelectMarkup=formatSelectMarkup;
window.grReadMissionFormat=readMissionFormat;
window.grWireFormatSelect=wireFormatSelect;
function slugifyCourse(s){return String(s||'course').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'course'}
function ensureCourseInDb({name,tees,holes,par,rating,slope}){
  if(typeof db==='undefined'||!Array.isArray(db.courses))return null;
  const expanded=typeof expandTeeOnlyCourseName==='function'
    ? expandTeeOnlyCourseName(name,tees)
    : {course_name:name,baseName:name,tees:tees||'Unknown'};
  const club=expanded.baseName||expanded.course_name||name;
  const holesN=Number(holes)||18;
  const segment=holesN===18?'18 holes':'9 holes';
  // Reuse same club + tee (Butter Brook White ≠ Blue; naming variants collapse).
  if(typeof findCourseForImport==='function'){
    const hit=findCourseForImport({course_name:club,tees:expanded.tees||tees,holes:holesN});
    if(hit)return hit;
  }
  const wantTee=typeof teeIdentityKey==='function'?teeIdentityKey(expanded.tees||tees):String(expanded.tees||tees||'').trim().toLowerCase();
  const wantClub=typeof clubIdentityKey==='function'?clubIdentityKey(club):(typeof normalizeCourseName==='function'?normalizeCourseName(club):String(club||'').toLowerCase());
  const existing=db.courses.find(c=>{
    if(!c)return false;
    const cClub=typeof clubIdentityKey==='function'?clubIdentityKey(c.baseName||c.name):(typeof normalizeCourseName==='function'?normalizeCourseName(c.baseName||c.name):String(c.baseName||c.name||'').toLowerCase());
    const cTee=typeof teeIdentityKey==='function'?teeIdentityKey(c.tees):String(c.tees||'').trim().toLowerCase();
    const cHoles=typeof courseHoleCount==='function'?courseHoleCount(c):(Number((String(c.segment||'').match(/\d+/)||[])[0])||(c.holeNumbers||c.pars||[]).length||18);
    return cClub===wantClub&&cHoles===holesN&&(wantTee==='unknown'||!wantTee||cTee===wantTee);
  });
  if(existing)return existing;
  const teeSlug=wantTee||'tees';
  let id=slugifyCourse(`${club}-${teeSlug}-${segment}`);
  let n=2,base=id;
  while(db.courses.some(c=>c.id===id))id=`${base}-${n++}`;
  const pars=Array(holesN).fill(null);
  const holeNumbers=Array.from({length:holesN},(_,i)=>i+1);
  const c={
    id,
    name:club,
    baseName:club,
    tees:expanded.tees||tees||'Unknown',
    yardage:0,
    slope:Number.isFinite(Number(slope))?Number(slope):null,
    rating:Number.isFinite(Number(rating))?Number(rating):null,
    par:Number.isFinite(Number(par))?Number(par):null,
    pars,holeNumbers,handicaps:Array(holesN).fill(null),segment,imported:false,manual:true
  };
  db.courses.push(c);
  // Keep in-session course memory; server course catalog sync is a later pass.
  try{if(typeof state!=='undefined'&&!state.selectedCourseId)state.selectedCourseId=c.id}catch{}
  return c;
}
const uid=p=>`${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const fmtTime=v=>{if(!v)return 'TBD';const [h,m]=String(v).slice(0,5).split(':').map(Number),d=new Date();d.setHours(h,m||0,0,0);return d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
const fmtDate=v=>v?new Date(v+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}):'Date TBD';
function dateTile(v){if(!v)return '<div class="gr-date"><div class="d">—</div><div class="w">TBD</div></div>';const d=new Date(v+'T12:00:00');return `<div class="gr-date"><div class="m">${d.toLocaleString(undefined,{month:'short'}).toUpperCase()}</div><div class="d">${d.getDate()}</div><div class="w">${d.toLocaleString(undefined,{weekday:'short'}).toUpperCase()}</div></div>`}
function cleanNotes(v){return String(v||'').replace(/\n?\[\[GR_GUESTS:[\s\S]*?\]\]/g,'').replace(/\n?\[\[GR_WAR:[^\]]+\]\]/g,'').replace(/\n?\[\[GR_WAR_END:[^\]]*\]\]/g,'').replace(/\n?\[\[GR_PREVIEW:[\s\S]*?\]\]/g,'').replace(/\n?\[\[GR_LIVE:[^\]]*\]\]/g,'').replace(/\n?\[\[GR_IMPORT_FP:[^\]]*\]\]/g,'').trim()}
function guestsFromNotes(notes){
  const x=String(notes||'').match(/\[\[GR_GUESTS:([\s\S]*?)\]\]/);
  if(!x)return [];
  try{return (JSON.parse(x[1])||[]).map(g=>String(g||'').trim()).filter(Boolean)}catch{return []}
}
function guestsOf(m){
  const fromArr=Array.isArray(m?.guests)?m.guests.map(g=>String(g||'').trim()).filter(Boolean):null;
  const fromNotes=guestsFromNotes(m?.notes);
  // Prefer a non-empty guests array; otherwise fall back to notes tag (legacy / sync).
  if(fromArr&&fromArr.length)return fromArr;
  if(fromNotes.length)return fromNotes;
  return fromArr||[];
}
function warIdOf(m){const x=String(m.notes||'').match(/\[\[GR_WAR:([^\]]+)\]\]/);return x?x[1]:''}
function warEndOf(m){const x=String(m.notes||'').match(/\[\[GR_WAR_END:([^\]]*)\]\]/);return x?x[1]:''}
function composeNotes(base,guests=[],warId='',warEnd=''){let s=cleanNotes(base);if(guests.length)s+=`${s?'\n':''}[[GR_GUESTS:${JSON.stringify(guests)}]]`;if(warId)s+=`${s?'\n':''}[[GR_WAR:${warId}]]`;if(warEnd)s+=`${s?'\n':''}[[GR_WAR_END:${warEnd}]]`;return s}
function membersOf(p){return (p.members||[]).filter(m=>m&&typeof m==='object'&&m.status!=='inactive')}
function memberLabel(m){
  // Do NOT call window.grMemberLabel here — this function is assigned to it below.
  // Delegating caused infinite recursion and broke every nav click after display-name work shipped.
  const show=String(m?.displayName||'').trim();
  return show||String(m?.name||'').trim()||'Player';
}
function playersOf(p,m){const map=new Map(membersOf(p).map(x=>[x.id,memberLabel(x)]));return (m.participants||[]).map(id=>map.get(id)).filter(Boolean)}
function hydrateRosterProfiles(p){
  const profiles=(p?.hqMeta&&typeof p.hqMeta==='object'&&p.hqMeta.rosterProfiles&&typeof p.hqMeta.rosterProfiles==='object')
    ?p.hqMeta.rosterProfiles:{};
  for(const m of (p?.members||[])){
    const prof=profiles[m.id];
    if(!prof)continue;
    if(prof.fullName)m.name=prof.fullName;
    if(prof.displayName)m.displayName=prof.displayName;
  }
  return p;
}
function rosterProfilesFromMembers(members){
  const out={};
  for(const m of (members||[])){
    if(!m?.id)continue;
    const fullName=String(m.name||'').trim();
    const displayName=String(m.displayName||'').trim();
    if(fullName||displayName)out[m.id]={fullName,displayName};
  }
  return out;
}
function peopleOf(p,m){return [...playersOf(p,m).map(name=>({name,guest:false})),...guestsOf(m).map(name=>({name,guest:true}))]}
function isGuestPlayer(p,m,raw){
  const rawName=String(raw||'').trim();
  if(!rawName)return false;
  if(typeof window.grCanonicalMember==='function'&&window.grCanonicalMember(p,rawName))return false;
  const n=rawName.toLowerCase();
  if(guestsOf(m).some(g=>String(g||'').trim().toLowerCase()===n))return true;
  const pool=typeof window.grGuestPoolOf==='function'?window.grGuestPoolOf(p):[];
  for(const g of pool){
    const vals=[g?.name,...(Array.isArray(g?.aliases)?g.aliases:[])].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
    if(vals.includes(n))return true;
  }
  return false;
}
function formatPlayerLabel(p,m,raw){
  const base=typeof window.grDisplayName==='function'?window.grDisplayName(p,raw):(raw||'Player');
  return isGuestPlayer(p,m,raw)?`${base} (Guest)`:base;
}
window.grGuestsOf=guestsOf;
window.grIsGuestPlayer=isGuestPlayer;
window.grFormatPlayerLabel=formatPlayerLabel;
function courseLabel(v){return typeof window.grCleanCourseName==='function'?window.grCleanCourseName(v):(v||'Course TBD')}
function phaseOf(m){return typeof window.grMissionPhase==='function'?window.grMissionPhase(m):(m.status==='completed'?'completed':m.status==='ready'?'ready':'draft')}
function statusTag(m){
  const phase=phaseOf(m);
  const cls=phase==='completed'?'gr-complete':phase==='in_progress'?'gr-live':phase==='ready'?'gr-ready':'';
  const label=phase==='completed'?'COMPLETED':phase==='in_progress'?'IN PROGRESS':phase==='ready'?'READY':'DRAFT';
  return `<span class="gr-tag ${cls}">${label}</span>`;
}
function previewFor(p,m){
  // Rebuild from current field and official history so the brief stays specific.
  if(typeof window.grBuildMissionPreview==='function')return window.grBuildMissionPreview(p,m);
  const stored=typeof window.grPreviewFromMission==='function'?window.grPreviewFromMission(m):null;
  if(stored&&(stored.brief||stored.narrative))return stored;
  const same=(p.missions||[]).filter(x=>x.id!==m.id&&x.type!=='war'&&courseLabel(x.locationName)===courseLabel(m.locationName)&&x.status==='completed');
  const names=peopleOf(p,m).map(x=>x.name);
  const guests=guestsOf(m);
  const open=names.length
    ? `Tee sheet at ${courseLabel(m.locationName)} features ${names.length} hopeful${names.length===1?'':'s'} who somehow all swear this is "just a friendly."`
    : `Tee sheet at ${courseLabel(m.locationName)} is somehow empty — bold strategy.`;
  const cast=names.length?`On the card: ${names.join(', ')}.`:`Nobody checked in.`;
  const hist=same.length?`${same.length} prior Platoon round${same.length===1?'':'s'} here, and the lessons remain optional.`:`First Platoon Mission at ${courseLabel(m.locationName)} — legends loading.`;
  const jab=guests.length?`Guests (${guests.join(', ')}) are here as witnesses / scapegoats.`:`Expect early bravado and a late debate about conditions.`;
  const narrative=`${open} ${cast} ${hist} ${jab} Lock it, laugh first, and remember My Time Points don't care about your warm-up.`;
  return {
    battlefield:same.length?`${same.length} prior Platoon round${same.length===1?'':'s'} at ${courseLabel(m.locationName)}.`:`First Platoon Mission at ${courseLabel(m.locationName)}.`,
    watch:names.length?names.slice(0,4).join(' · '):'Field TBD',
    intel:[],
    brief:narrative,
    narrative
  };
}
function previewMarkup(pre){
  const intel=Array.isArray(pre?.intel)?pre.intel:[];
  const graph=String(pre?.brief||pre?.narrative||'').trim();
  const body=graph
    ? `<p class="gr-preview-brief">${E(graph)}</p>`
    : (intel.length?intel.map(x=>`<p>${E(x)}</p>`).join(''):`<p>${E(pre?.battlefield||'')}</p><p>${E(pre?.watch||'')}</p>`);
  return `<div class="gr-preview"><h4>Pre-Mission Intel</h4>${body}</div>`;
}
function resultRows(m){return Array.isArray(m.results)?m.results:[]}
function netStandings(m){return resultRows(m).filter(r=>Number.isFinite(Number(r.net))).map(r=>({...r,net:Number(r.net)})).sort((a,b)=>a.net-b.net||Number(a.finish_position??999)-Number(b.finish_position??999))}
function platoonStandings(p){
  if(typeof window.grMyTimePointsStandings==='function'){
    return window.grMyTimePointsStandings(p).rows
      .filter(r=>Number(r.played||0)>0)
      .map(r=>({name:r.name,points:r.points,played:r.played,totalPoints:r.totalPoints}));
  }
  const members=membersOf(p),score=new Map();
  for(const m of members){
    const entry={name:memberLabel(m),points:0,played:0,totalPoints:0};
    const keys=[memberLabel(m),m.name,m.displayName,...setupAliasesOf(m)].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
    for(const k of keys)if(!score.has(k))score.set(k,entry);
  }
  const cupMissions=typeof window.grUniqueCupMissions==='function'
    ?window.grUniqueCupMissions(p)
    :(p.missions||[]).filter(m=>m&&m.type!=='war'&&m.status==='completed'&&m.league_points!==false);
  for(const m of cupMissions){
    const rows=typeof window.grDedupeOfficialResults==='function'
      ?window.grDedupeOfficialResults(resultRows(m),p)
      :resultRows(m);
    const seen=new Set();
    for(const r of rows){
      const mem=typeof window.grCanonicalMember==='function'?window.grCanonicalMember(p,r.player_name):null;
      const keys=mem
        ?[memberLabel(mem),mem.name,mem.displayName,...setupAliasesOf(mem)].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean)
        :[String(r.player_name||'').trim().toLowerCase()].filter(Boolean);
      const hit=keys.find(k=>score.has(k));
      if(!hit||seen.has(hit))continue;
      seen.add(hit);
      const x=score.get(hit);
      x.played+=1;
      x.totalPoints+=Number(r.raw_points||0);
    }
  }
  return [...score.values()].map(r=>({...r,points:r.played?Math.round((r.totalPoints/r.played)*10)/10:0})).filter(r=>r.played>0).sort((a,b)=>b.points-a.points||b.played-a.played||a.name.localeCompare(b.name));
}
function missionHighlights(m){const rows=resultRows(m),net=netStandings(m),gross=rows.filter(r=>Number.isFinite(Number(r.gross))).map(r=>({...r,gross:Number(r.gross)})).sort((a,b)=>a.gross-b.gross),pts=rows.filter(r=>Number.isFinite(Number(r.raw_points))).map(r=>({...r,raw_points:Number(r.raw_points)})).sort((a,b)=>b.raw_points-a.raw_points),eagles=rows.filter(r=>Number(r.eagle_count)>0).sort((a,b)=>Number(b.eagle_count)-Number(a.eagle_count));return {lowNet:net[0]||null,lowGross:gross[0]||null,points:pts[0]||null,eagles:eagles[0]||null}}
function summaryText(m){const net=netStandings(m),h=missionHighlights(m);if(!net.length){const rows=resultRows(m);if(!rows.length)return 'Mission complete.';const ranked=[...rows].sort((a,b)=>(a.finish_position??999)-(b.finish_position??999));const w=ranked[0];return w?`${w.player_name} led the field${w.gross!=null?` with ${w.gross} gross`:''}.`:'Mission complete.'}const w=net[0],runner=net[1];let s=`${w.player_name} took low net at ${w.net}`;if(runner){const margin=runner.net-w.net;s+=margin>0?`, ${margin} shot${margin===1?'':'s'} clear of ${runner.player_name}`:` in a tie with ${runner.player_name}`}if(h.lowGross&&h.lowGross.player_name!==w.player_name)s+=`. ${h.lowGross.player_name} posted the low gross at ${h.lowGross.gross}`;if(h.points&&Number(h.points.raw_points)>0)s+=`. ${h.points.player_name} earned ${h.points.raw_points} point${Number(h.points.raw_points)===1?'':'s'}`;return s+'.'}
function missionSummaryMarkup(m){const p=loadPlatoonLocal();if(typeof window.grMissionRecapMarkup==='function')return window.grMissionRecapMarkup(p,m);const net=netStandings(m).slice(0,6),h=missionHighlights(m);const netRows=net.length?net.map((r,i)=>`<div class="gr-net-row"><span><b>${i+1}</b> ${E(r.player_name||'Player')}</span><strong>${r.net}</strong></div>`).join(''):'<div class="gr-after-empty">No net scores</div>';const highlights=[h.lowGross?`<div><span>Low Gross</span><strong>${E(h.lowGross.player_name)} · ${h.lowGross.gross}</strong></div>`:'',h.points&&Number(h.points.raw_points)>0?`<div><span>Points</span><strong>${E(h.points.player_name)} · ${h.points.raw_points}</strong></div>`:'',h.eagles?`<div><span>Eagles</span><strong>${E(h.eagles.player_name)} · ${h.eagles.eagle_count}</strong></div>`:''].filter(Boolean).join('')||'<div class="gr-after-empty">No extra highlights</div>';return `<div class="gr-after-grid"><section class="gr-after-panel"><h4>Net Standings</h4>${netRows}</section><section class="gr-after-panel gr-highlights"><h4>Highlights</h4>${highlights}</section></div><div class="gr-after-narrative">${E(summaryText(m))}</div>`}
function platoonStandingsMarkup(p){
  if(typeof window.grPlatoonRecapMarkup==='function')return window.grPlatoonRecapMarkup(p);
  const rows=platoonStandings(p);
  const season=p.season||new Date().getFullYear();
  return `<div class="gr-platoon-standings"><div class="gr-standings-title">${E(season)} My Time ⛳ Points</div>${rows.map((r,i)=>`<div class="gr-platoon-standing-row"><span><b>${i+1}</b> ${E(r.name)}${r.played!=null?`<small class="gr-standings-meta"> · ${Number(r.totalPoints||0)} pts · ${Number(r.played||0)} rnd</small>`:''}</span><strong>${Number(r.points||0)}</strong></div>`).join('')}</div>`;
}

function missionActions(m,warId){
  const phase=phaseOf(m),bits=[];
  if(phase==='draft')bits.push(`<button class="button primary" onclick="grLockMission('${E(m.id)}')">Create Preview / Lock</button>`);
  if(phase==='ready')bits.push(`<button class="button primary" onclick="grStartMission('${E(m.id)}')">Start Round</button>`);
  if(phase==='draft'||phase==='ready'||phase==='in_progress')bits.push(`<button class="button secondary" onclick="grViewMission('${E(m.id)}')">Preview</button>`);
  if(phase==='completed')bits.push(`<button class="button secondary" onclick="grViewMission('${E(m.id)}')">Standings / AAR</button>`);
  bits.push(`<button class="button secondary" onclick="grOpenMissionEditor('${E(m.id)}','${E(warId||'')}')">Edit</button>`);
  if(phase!=='completed')bits.push(`<button class="button secondary" onclick="grUploadScores('${E(m.id)}')">Import Scores</button>`);
  if(phase==='completed')bits.push(`<button class="button secondary" data-gr-add-results="${E(m.id)}" onclick="grUploadScores('${E(m.id)}')">📸 Add Results</button>`);
  if(phase==='ready'||phase==='in_progress')bits.push(`<button class="button secondary" onclick="grReopenMission('${E(m.id)}')">Back to Draft</button>`);
  bits.push(`<button class="button secondary" data-gr-delete-mission="${E(m.id)}" onclick="grDeleteMission('${E(m.id)}')" style="border-color:rgba(255,110,110,.45);color:#ffaaaa">🗑 Delete</button>`);
  return `<div class="gr-mini-actions">${bits.join('')}</div>`;
}

function leagueTag(m){
  if(m?.status!=='completed')return'';
  const counts=typeof window.grCountsForLeaguePoints==='function'?window.grCountsForLeaguePoints(m):m.league_points!==false;
  return counts
    ? `<span class="gr-tag gr-league-on" title="Counts toward My Time ⛳ Points">⛳ Cup</span>`
    : `<span class="gr-tag gr-league-off" title="Excluded from My Time ⛳ Points">No cup</span>`;
}
/** Collapsed-card line: top My Time points winner(s). */
function missionWinnerLine(m){
  if(phaseOf(m)!=='completed')return'';
  const rows=resultRows(m)
    .filter(r=>Number.isFinite(Number(r.raw_points)))
    .map(r=>({name:String(r.player_name||'Player').trim()||'Player',pts:Number(r.raw_points)}));
  if(!rows.length)return'';
  const top=Math.max(...rows.map(r=>r.pts));
  if(!(top>0))return'';
  const names=[...new Set(rows.filter(r=>r.pts===top).map(r=>r.name))];
  if(!names.length)return'';
  return `<div class="gr-mission-winner">winner: ${E(names.join(' & '))}</div>`;
}
function missionCard(p,m,featured=false){
  const people=peopleOf(p,m),pre=previewFor(p,m),warId=warIdOf(m),phase=phaseOf(m);
  const showPrev=phase==='ready'||phase==='in_progress'||phase==='draft';
  const war=warId?(p.missions||[]).find(x=>x&&x.type==='war'&&String(x.id)===String(warId)):null;
  const warBit=war?`<div class="muted" style="font-size:var(--fs-data)">War · ${E(war.title||'War')}</div>`:'';
  return `<div class="gr-mission ${featured?'featured':''}" data-mission-id="${E(m.id)}" data-mission-phase="${E(phase)}"><div class="gr-mission-head">${dateTile(m.date)}<div><div class="gr-mission-title">${E(m.title||'Mission')}</div><div class="gr-mission-course">${E(courseLabel(m.locationName))}</div>${warBit}${missionWinnerLine(m)}</div><div class="gr-status"><span class="gr-tag gr-time-tag">⏱ ${E(fmtTime(m.teeTime))}</span>${statusTag(m)}${leagueTag(m)}</div></div><div class="gr-meta"><div class="gr-meta-cell"><span>Format</span><strong>${E(m.format||'TBD')}</strong></div><div class="gr-meta-cell"><span>My Time Players</span><strong>${people.length}</strong></div></div><div class="gr-players">${people.map(x=>`<span class="gr-player ${x.guest?'guest':''}">${E(x.name)}${x.guest?' (Guest)':''}</span>`).join('')}</div>${showPrev?previewMarkup(pre):''}${phase==='completed'?`<div class="gr-summary gr-summary-compact">${missionSummaryMarkup(m)}</div>`:''}${missionActions(m,warId)}</div>`;
}

/** Remember which completed Mission accordions the user opened/closed across sync re-renders. */
const completedAccordionOpen=new Map();
function completedAccordionShouldOpen(id,preferOpen=false){
  const key=String(id||'');
  if(!key)return !!preferOpen;
  if(completedAccordionOpen.has(key))return !!completedAccordionOpen.get(key);
  return !!preferOpen;
}
function rememberCompletedAccordion(id,open){
  const key=String(id||'');
  if(!key)return;
  completedAccordionOpen.set(key,!!open);
}
function completedMissionAccordion(p,m,preferOpen=false){
  const people=peopleOf(p,m),warId=warIdOf(m),phase=phaseOf(m);
  const open=completedAccordionShouldOpen(m.id,preferOpen);
  return `<details class="gr-mission gr-mission-accordion ${open?'featured':''}" data-mission-id="${E(m.id)}" data-mission-phase="${E(phase)}" ${open?'open':''}><summary class="gr-mission-accordion-sum"><div class="gr-mission-head">${dateTile(m.date)}<div><div class="gr-mission-title">${E(m.title||'Mission')}</div><div class="gr-mission-course">${E(courseLabel(m.locationName))}</div>${missionWinnerLine(m)}</div><div class="gr-status"><span class="gr-tag gr-time-tag">⏱ ${E(fmtTime(m.teeTime))}</span>${statusTag(m)}${leagueTag(m)}</div></div></summary><div class="gr-mission-accordion-body"><div class="gr-meta"><div class="gr-meta-cell"><span>Format</span><strong>${E(m.format||'TBD')}</strong></div><div class="gr-meta-cell"><span>My Time Players</span><strong>${people.length}</strong></div></div><div class="gr-players">${people.map(x=>`<span class="gr-player ${x.guest?'guest':''}">${E(x.name)}${x.guest?' (Guest)':''}</span>`).join('')}</div><div class="gr-summary gr-after-action">${missionSummaryMarkup(m)}</div>${missionActions(m,warId)}</div></details>`;
}

function leaderboard(p,war){
  if(typeof window.grWarStandings==='function'){
    const ws=window.grWarStandings(p,war);
    return {mode:ws.mode,schedule:ws.schedule||[],rows:ws.rows};
  }
  const kids=(p.missions||[]).filter(m=>m.type!=='war'&&warIdOf(m)===war.id&&m.status==='completed');
  const map=new Map();
  for(const m of kids)for(const r of (m.results||[])){
    const k=r.player_name||'Player',guest=isGuestPlayer(p,m,r.player_name);
    const x=map.get(k)||{name:k,guest:false,played:0,points:0,net:0,gross:0,nc:0,gc:0};
    if(guest)x.guest=true;
    x.played++;x.points+=Number(r.raw_points||0);
    if(Number.isFinite(Number(r.net))){x.net+=Number(r.net);x.nc++}
    if(Number.isFinite(Number(r.gross))){x.gross+=Number(r.gross);x.gc++}
    map.set(k,x);
  }
  const mode=String(war.format||'Points').toLowerCase();
  const rows=[...map.values()].map(r=>({name:r.name,guest:!!r.guest,played:r.played,points:r.points,avgNet:r.nc?r.net/r.nc:null,avgGross:r.gc?r.gross/r.gc:null}));
  rows.sort((a,b)=>mode.includes('net')?(a.avgNet??999)-(b.avgNet??999):mode.includes('gross')?(a.avgGross??999)-(b.avgGross??999):b.points-a.points);
  return {mode,rows};
}

function childrenOfWar(p,w){
  const kids=typeof window.grWarChildMissions==='function'
    ? window.grWarChildMissions(p,w)
    : (p.missions||[]).filter(m=>m.type!=='war'&&warIdOf(m)===w.id).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  return kids;
}
function warCard(p,w,kids){
  const board=leaderboard(p,w);
  const done=kids.filter(m=>m.status==='completed').length;
  const scheduled=kids.filter(m=>m.status!=='completed');
  const pct=kids.length?Math.round(done/kids.length*100):0;
  const mode=String(w.format||'Points');
  const scoreMode=mode.toLowerCase();
  const rows=board.rows||[];
  const schedule=board.schedule||kids;
  const field=(w.participants||[]).map(id=>memberLabel((p.members||[]).find(x=>String(x.id)===String(id)))).filter(Boolean);
  const guests=guestsOf(w);
  const cellScore=cell=>{
    if(!cell||!cell.completed)return '—';
    const value=scoreMode.includes('gross')?cell.gross:scoreMode.includes('net')?cell.net:cell.points;
    return value==null?'—':value;
  };
  const table=rows.length?`<div class="gr-war-standings-label">Running tournament score</div><div class="gr-war-board-wrap"><table class="gr-leaderboard gr-war-board"><thead><tr><th>Player</th>${schedule.map((m,i)=>`<th>${E(m.title||('R'+(i+1)))}</th>`).join('')}<th>Total</th></tr></thead><tbody>${rows.map((r,i)=>{const guestBit=r.guest?' (Guest)':'';const cells=(r.rounds||schedule.map(()=>null)).map(cell=>`<td>${E(String(cellScore(cell)))}</td>`).join('');const total=r.running==null?'—':r.running;return `<tr><td>${i+1}. ${E(r.name)}${guestBit}</td>${cells}<td><strong>${E(String(total))}</strong></td></tr>`}).join('')}</tbody></table></div>`:'';
  const scheduleHtml=scheduled.length
    ? `<details class="gr-war-schedule" style="margin-top:10px"><summary style="cursor:pointer;padding:8px 0;font-weight:700">Scheduled rounds (${scheduled.length})</summary><div class="gr-stack">${scheduled.map(m=>missionCard(p,m,false)).join('')}</div></details>`
    : (kids.length?'':'<div class="muted">Edit the War to schedule rounds.</div>');
  const results=kids.filter(m=>m.status==='completed');
  return `<div class="card gr-war-card"><div class="gr-war-head"><div><div class="eyebrow">WAR</div><h3>${E(w.title||'War')}</h3><div class="muted" style="font-size:var(--fs-data)">${done} of ${kids.length} Missions complete${warEndOf(w)?` · through ${E(fmtDate(warEndOf(w)))}`:''} · ${E(mode)}</div>${field.length||guests.length?`<div class="muted" style="font-size:var(--fs-data);margin-top:4px">${E([...field,...guests.map(g=>g+' (Guest)')].join(' · '))}</div>`:''}</div><span class="gr-tag gr-war">${done===kids.length&&kids.length?'COMPLETE':'ACTIVE'}</span></div><div class="gr-progress"><span style="width:${pct}%"></span></div>${table}${scheduleHtml}<div class="gr-mini-actions"><button class="button primary" onclick="grOpenMissionEditor('','${E(w.id)}')">+ Mission</button><button class="button secondary" onclick="grOpenWarEditor('${E(w.id)}')">Edit War</button></div><div class="gr-stack" style="margin-top:9px"><div class="gr-war-standings-label">Mission Results</div>${results.map(m=>missionCard(p,m,false)).join('')||'<div class="muted" style="font-size:var(--fs-data)">No completed rounds yet.</div>'}</div></div>`;
}

/** Full cup rebuild from Mission uploads: dedupe rows, exclude twin Missions, recompute pts/rnd. */
function runMyTimeCupRepair(p,{push=true}={}){
  if(!p||typeof window.grAuditAndRepairMyTimeCup!=='function')return null;
  try{
    const audit=window.grAuditAndRepairMyTimeCup(p);
    if(audit?.ok){
      window.__grCupAudit=audit;
      if(audit.changed){
        console.info('[My Time Cup] rebuilt',{
          cupRounds:audit.cupRounds,
          repairedRows:audit.repairedRows,
          excludedDupes:audit.excludedDupes,
          removedDupes:audit.removedDupes,
          players:audit.players
        });
        // Persist without nested render (groupsV15 already rendering).
        if(typeof writePlatoonLocal==='function')writePlatoonLocal(p);
        if(push&&typeof queuePlatoonServerSave==='function'){
          try{queuePlatoonServerSave(p)}catch(e){console.warn('cup repair push',e)}
        }
        try{
          if(typeof window.grCollapseDuplicateMissionPersonalRounds==='function'){
            window.grCollapseDuplicateMissionPersonalRounds();
          }
        }catch(e){console.warn('mission personal-round collapse',e)}
      }
    }
    return audit;
  }catch(e){
    console.warn('My Time Cup repair failed',e);
    return null;
  }
}
window.grRunMyTimeCupRepair=runMyTimeCupRepair;

function homeSchedule(p){
  const isDup=m=>typeof window.grIsCupDuplicateMission==='function'&&window.grIsCupDuplicateMission(m);
  const wars=(p.missions||[]).filter(m=>m.type==='war').map(war=>({war,kids:childrenOfWar(p,war)}));
  const grouped=new Set(wars.flatMap(group=>group.kids));
  const standalone=(p.missions||[]).filter(m=>m.type!=='war'&&!isDup(m)&&!grouped.has(m));
  const upcoming=standalone.filter(m=>m.status!=='completed').sort((a,b)=>{
    const ad=String(a.date||'9999'),bd=String(b.date||'9999');
    if(ad!==bd)return ad.localeCompare(bd);
    return String(a.teeTime||'').localeCompare(String(b.teeTime||''));
  });
  const complete=standalone.filter(m=>m.status==='completed').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.teeTime||'').localeCompare(String(a.teeTime||'')));
  return {wars,upcoming,complete};
}

function groupsV15(){
  if(platoonSubpage==='calendar')return withSubNav(calendarView());
  if(platoonSubpage==='blog')return withSubNav(blogView());
  const p=loadPlatoonLocal();
  // Drop sparse/null slots — server or local merges can leave holes that crash standings on .id
  if(Array.isArray(p.members))p.members=p.members.filter(m=>m&&typeof m==='object');
  if(Array.isArray(p.missions))p.missions=p.missions.filter(m=>m&&typeof m==='object');
  // Repair course names that captured screenshot-reader scratch notes.
  if(typeof window.grCleanCourseName==='function'){
    let courseFixed=false;
    for(const m of (p.missions||[])){
      if(!m||m.type==='war')continue;
      const cleaned=window.grCleanCourseName(m.locationName||'');
      if(cleaned&&cleaned!=='Course TBD'&&cleaned!==String(m.locationName||'').trim()){
        m.locationName=cleaned;
        courseFixed=true;
      }
    }
    if(courseFixed){
      try{
        if(typeof writePlatoonLocal==='function')writePlatoonLocal(p);

      }catch(e){console.warn('course name repair save',e)}
    }
  }
  // Recover blank NET cells from handicap / hole nets / net_score already on the row.
  if(typeof window.grHydrateMissingOfficialNets==='function'){
    let netsFixed=false;
    for(const m of (p.missions||[])){
      if(m&&m.type!=='war'&&Array.isArray(m.results)&&m.results.length){
        if(window.grHydrateMissingOfficialNets(m))netsFixed=true;
      }
    }
    if(netsFixed&&typeof savePlatoonLocal==='function'){
      try{writePlatoonLocal(p)}catch(e){console.warn('net hydrate save',e)}
    }
  }
  // Recompute My Time Points from every completed Mission upload (fixes double-counts).
  runMyTimeCupRepair(p,{push:false});
  const {wars,upcoming,complete}=homeSchedule(p);
  const upcomingBody=upcoming.length
    ? `<div class="gr-stack">${upcoming.map((m,i)=>missionCard(p,m,i===0||phaseOf(m)==='in_progress')).join('')}</div>`
    : `<div class="card gr-empty-upcoming"><strong>No upcoming Missions</strong><span class="muted">Schedule the next round with + Mission, or tap a day on Calendar.</span></div>`;
  const completedBody=complete.length
    ? `<div class="gr-stack">${complete.map((m,i)=>completedMissionAccordion(p,m,i===0)).join('')}</div>`
    : `<div class="card gr-empty-upcoming"><strong>No completed Missions yet</strong><span class="muted">Finished rounds will stack here with standings and AAR.</span></div>`;
  const pastBtn=typeof window.grImportPastMission==='function'?`<button class="button secondary" data-gr-past-import="1" onclick="grImportPastMission()">📥 Import Past Mission</button>`:'';
  const home=`<div class="gr-platoons-home gr-clubhouse-landing">
    <section class="card gr-platoon-hq gr-clubhouse-hero">
      <div class="gr-clubhouse-brand">
        <div class="eyebrow">CLUBHOUSE</div>
        <div class="gr-platoon-name">${E(p.name||'My Time')}</div>
        <div class="gr-platoon-motto">${E(p.motto||'The flash board for the group.')}</div>
      </div>
      <div class="gr-clubhouse-logo-wrap">${p.logoData?`<img class="gr-platoon-logo" src="${E(p.logoData)}" alt="Platoon logo">`:'<div class="gr-logo-placeholder">PLATOON<br>LOGO</div>'}</div>
      <div class="gr-clubhouse-board-wrap">${platoonStandingsMarkup(p)}</div>
    </section>
    <section class="gr-section gr-hq-command" id="grHqCommand">
      <div class="gr-section-head"><div><div class="eyebrow">COMMAND</div><h2>Platoon tools</h2></div></div>
      <div class="card gr-hq-command-card">
        <div class="gr-hq-actions">
          <button class="button secondary" onclick="grOpenSetup()">⚙ Setup</button>
          ${pastBtn}
          <button class="button primary" onclick="grOpenOperation()">+ Mission</button>
        </div>
      </div>
    </section>
    ${wars.map(({war,kids})=>warCard(p,war,kids)).join('')}
    ${!upcoming.length&&wars.some(g=>g.kids.some(m=>m.status!=='completed'))?'':`<section class="gr-section gr-upcoming-flash" id="grUpcomingMissions">
      <div class="gr-section-head"><div><div class="eyebrow">NEXT UP</div><h2>Upcoming Missions</h2></div></div>
      ${upcomingBody}
    </section>`}
    <section class="gr-section" id="grCompletedMissions">
      <div class="gr-section-head"><div><div class="eyebrow">ARCHIVE</div><h2>Completed Missions</h2></div></div>
      ${completedBody}
    </section>
  </div>`;
  return withSubNav(home);
}

function modal(inner){
  // Any non-locker dialog must clear composer state so a late photo attach can't hijack the modal.
  blogComposerOpen=false;
  let d=document.getElementById('grPlatoonDialog');
  if(!d){
    d=document.createElement('dialog');
    d.id='grPlatoonDialog';
    document.body.appendChild(d);
    d.addEventListener('close',()=>{blogComposerOpen=false;delete d.dataset.blogComposer});
  }
  delete d.dataset.blogComposer;
  d.className='';
  d.innerHTML=`<div class="dialog-card">${inner}</div>`;
  if(!d.open){try{d.showModal()}catch{}}
  return d;
}
function closeModal(){blogComposerOpen=false;const d=document.getElementById('grPlatoonDialog');if(d){delete d.dataset.blogComposer;d.close()}}
window.grOpenOperation=()=>{modal(`<div class="dialog-head"><div><div class="eyebrow">NEW MISSION</div><h2>What are you creating?</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div><div class="gr-choice-grid"><button class="card gr-choice" type="button" onclick="grCloseModal();grOpenMissionEditor()"><strong>Single Mission</strong><span class="muted">One competitive round — league night, Saturday game, outing</span></button><button class="card gr-choice" type="button" onclick="grCloseModal();grOpenWarEditor()"><strong>War</strong><span class="muted">Multiple Missions under one season / league series</span></button></div>`)};
window.grCloseModal=closeModal;
function looksLikeHeic(file){
  const name=String(file?.name||'').toLowerCase();
  const type=String(file?.type||'').toLowerCase();
  return type.includes('heic')||type.includes('heif')||/\.heic$|\.heif$/i.test(name);
}
async function sniffHeic(file){
  if(looksLikeHeic(file))return true;
  try{
    const buf=await file.slice(0,24).arrayBuffer();
    const bytes=new Uint8Array(buf);
    if(bytes.length<12)return false;
    const brand=String.fromCharCode(...bytes.slice(8,12)).toLowerCase();
    if(['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1','heif'].includes(brand))return true;
    // Some iPhone files put compatible brands a few bytes later.
    const ascii=String.fromCharCode(...bytes).toLowerCase();
    return /ftyp/.test(ascii)&&/(heic|heif|mif1|msf1)/.test(ascii);
  }catch{return false}
}
function unsupportedImageHint(file){
  return 'Could not read that photo. If it is an iPhone Live Photo / HEIC, export JPG from Photos and try again.';
}
function canvasFromSize(w,h,draw,quality){
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w));
  c.height=Math.max(1,Math.round(h));
  draw(c.getContext('2d'),c.width,c.height);
  return c.toDataURL('image/jpeg',quality);
}
let heicToLoader=null,heic2anyLoader=null;
function loadScriptOnce(src,flag){
  return new Promise((resolve,reject)=>{
    let existing=document.querySelector(`script[${flag}]`);
    if(existing?.dataset.loaded==='1'){resolve();return}
    // Failed tags must be removed or the next call waits forever on a dead script.
    if(existing?.dataset.failed==='1'){try{existing.remove()}catch{}existing=null}
    if(existing){
      let settled=false;
      const finish=(ok,err)=>{
        if(settled)return;settled=true;clearTimeout(watch);
        if(ok){existing.dataset.loaded='1';resolve()}
        else{existing.dataset.failed='1';try{existing.remove()}catch{};reject(err||new Error('Failed to load '+src))}
      };
      // Watchdog: if load/error already fired before we attached, don't hang.
      const watch=setTimeout(()=>finish(false,new Error('Timed out loading '+src)),20000);
      existing.addEventListener('load',()=>finish(true));
      existing.addEventListener('error',()=>finish(false,new Error('Failed to load '+src)));
      return;
    }
    const s=document.createElement('script');
    s.src=src;
    s.async=true;
    s.setAttribute(flag,'1');
    s.dataset.started=String(Date.now());
    s.onload=()=>{s.dataset.loaded='1';resolve()};
    s.onerror=()=>{s.dataset.failed='1';try{s.remove()}catch{};reject(new Error('Failed to load '+src))};
    document.head.appendChild(s);
  });
}
function loadHeicTo(){
  if(typeof window.HeicTo==='function')return Promise.resolve(window.HeicTo);
  if(heicToLoader)return heicToLoader;
  heicToLoader=loadScriptOnce('heic-to.js?v=1','data-gr-heic-to').then(()=>{
    if(typeof window.HeicTo!=='function')throw new Error('heic-to unavailable');
    return window.HeicTo;
  }).catch(err=>{heicToLoader=null;throw err});
  return heicToLoader;
}
function loadHeic2Any(){
  if(typeof window.heic2any==='function')return Promise.resolve(window.heic2any);
  if(heic2anyLoader)return heic2anyLoader;
  heic2anyLoader=loadScriptOnce('heic2any.min.js?v=3','data-gr-heic2any').then(()=>{
    if(typeof window.heic2any!=='function')throw new Error('heic2any unavailable');
    return window.heic2any;
  }).catch(err=>{heic2anyLoader=null;throw err});
  return heic2anyLoader;
}
function jpegFileFromBlob(blob,file){
  const base=String(file?.name||'photo').replace(/\.(heic|heif)$/i,'')||'photo';
  return new File([blob],`${base}.jpg`,{type:'image/jpeg',lastModified:file?.lastModified||Date.now()});
}
async function convertWithHeicTo(file){
  const heicTo=await loadHeicTo();
  // Newer libheif — handles many iOS 18 / Live Photo stills that heic2any misses.
  const out=await heicTo({blob:file,type:'image/jpeg',quality:0.82});
  const blob=Array.isArray(out)?out[0]:out;
  if(!blob)throw new Error('heic-to returned empty');
  return jpegFileFromBlob(blob,file);
}
async function convertWithHeic2Any(file){
  const heic2any=await loadHeic2Any();
  let lastErr=null;
  for(const multiple of [true,false]){
    for(const quality of [0.85,0.65]){
      try{
        const converted=await heic2any({blob:file,toType:'image/jpeg',quality,multiple});
        const blobs=(Array.isArray(converted)?converted:[converted]).filter(Boolean);
        if(!blobs.length)continue;
        blobs.sort((a,b)=>(b.size||0)-(a.size||0));
        return jpegFileFromBlob(blobs[0],file);
      }catch(err){
        lastErr=err;
        if(/already browser readable/i.test(String(err?.message||err||'')))throw err;
      }
    }
  }
  throw lastErr||new Error('HEIC conversion failed');
}
async function convertHeicToJpegFile(file){
  const errors=[];
  for(const step of [convertWithHeicTo,convertWithHeic2Any]){
    try{return await step(file)}
    catch(err){
      errors.push(err);
      if(/already browser readable/i.test(String(err?.message||err||'')))throw err;
    }
  }
  console.warn('All HEIC converters failed', errors);
  throw errors[errors.length-1]||new Error('HEIC conversion failed');
}

async function decodeImageToDataUrl(file,{max=1280,quality=.72,preferImg=false}={}){
  const paint=(srcW,srcH,draw)=>{
    const scale=Math.min(1,max/Math.max(srcW||1,srcH||1));
    return canvasFromSize((srcW||1)*scale,(srcH||1)*scale,draw,quality);
  };
  const fromUrl=url=>new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>{
      try{
        const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
        if(!w||!h){reject(new Error('decode-failed'));return}
        resolve(paint(w,h,(ctx,cw,ch)=>ctx.drawImage(img,0,0,cw,ch)));
      }catch(e){reject(e)}
    };
    img.onerror=()=>reject(new Error('decode-failed'));
    img.src=url;
  });
  const viaImg=async()=>{
    const objUrl=URL.createObjectURL(file);
    try{return await fromUrl(objUrl)}
    finally{try{URL.revokeObjectURL(objUrl)}catch{}}
  };
  const viaBitmap=async()=>{
    if(typeof createImageBitmap!=='function')throw new Error('no-bitmap');
    const bmp=await createImageBitmap(file);
    try{return paint(bmp.width,bmp.height,(ctx,w,h)=>ctx.drawImage(bmp,0,0,w,h))}
    finally{bmp.close?.()}
  };
  const viaFileReader=async()=>{
    const dataUrl=await new Promise((resolve,reject)=>{
      const r=new FileReader();
      r.onerror=()=>reject(r.error||new Error('Read failed'));
      r.onload=()=>resolve(String(r.result||''));
      r.readAsDataURL(file);
    });
    return fromUrl(dataUrl);
  };
  const order=preferImg?[viaImg,viaBitmap,viaFileReader]:[viaBitmap,viaImg,viaFileReader];
  let last=null;
  for(const step of order){
    try{return await step()}catch(e){last=e}
  }
  throw last||new Error('decode-failed');
}
function withDeadline(promise,ms,message){
  let timer=null;
  return Promise.race([
    Promise.resolve(promise).finally(()=>{if(timer)clearTimeout(timer)}),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message||'Timed out')),ms)})
  ]);
}
async function compressImageFile(file,{max=1280,quality=.72}={}){
  if(!file)throw new Error('No image selected');
  const heic=await sniffHeic(file);
  try{return await withDeadline(decodeImageToDataUrl(file,{max,quality,preferImg:heic}),20000,'decode-timeout')}catch{/* convert path */}
  // After native failure, always try HEIC converter — iPhone files are often mislabeled.
  try{
    const jpeg=await withDeadline(convertHeicToJpegFile(file),45000,'HEIC conversion timed out');
    return await withDeadline(decodeImageToDataUrl(jpeg,{max,quality,preferImg:false}),20000,'decode-timeout');
  }catch(err){
    console.warn('Photo convert failed', file?.name, err);
    throw new Error(unsupportedImageHint(file));
  }
}


const CLUBHOUSE_PHOTOS_KEY='golfreconClubhousePhotosV1';
function clubhousePhotosStorageKey(p){
  return CLUBHOUSE_PHOTOS_KEY+':'+String(p?.id||p?.serverId||'local');
}
function readClubhousePhotosSide(p){
  try{
    const raw=localStorage.getItem(clubhousePhotosStorageKey(p));
    const arr=raw?JSON.parse(raw):[];
    return Array.isArray(arr)?arr.filter(x=>x&&x.dataUrl).slice(0,8):[];
  }catch{return []}
}
function writeClubhousePhotosSide(p,photos){
  try{
    const clean=(Array.isArray(photos)?photos:[]).filter(x=>x&&x.dataUrl).slice(0,8);
    localStorage.setItem(clubhousePhotosStorageKey(p),JSON.stringify(clean));
    return true;
  }catch(e){
    console.warn('Clubhouse photo side-store failed',e);
    return false;
  }
}
const MISSION_PHOTOS_KEY='golfreconMissionPhotosV1';
const MISSION_PHOTOS_MAX=3;
function missionPhotosStorageKey(p,missionId){
  return `${MISSION_PHOTOS_KEY}:${String(p?.id||p?.serverId||'local')}:${String(missionId||'')}`;
}
function cleanMissionPhotos(photos){
  return (Array.isArray(photos)?photos:[]).filter(x=>x&&x.dataUrl).slice(0,MISSION_PHOTOS_MAX);
}
function readMissionPhotosSide(p,missionId){
  try{
    const raw=localStorage.getItem(missionPhotosStorageKey(p,missionId));
    const arr=raw?JSON.parse(raw):[];
    return cleanMissionPhotos(arr);
  }catch{return []}
}
function writeMissionPhotosSide(p,missionId,photos){
  try{
    const clean=cleanMissionPhotos(photos);
    const key=missionPhotosStorageKey(p,missionId);
    if(!clean.length){localStorage.removeItem(key);return true}
    localStorage.setItem(key,JSON.stringify(clean));
    return true;
  }catch(e){
    console.warn('Mission photo side-store failed',e);
    return false;
  }
}
function missionPhotosOf(p,m){
  let photos=cleanMissionPhotos(m?.photos);
  if(!photos.length&&m?.id){
    const side=readMissionPhotosSide(p,m.id);
    if(side.length){
      photos=side;
      if(m)m.photos=side;
    }
  }
  return photos;
}
function renderMissionPhotoThumbs(photos,{editable=false}={}){
  if(!photos.length)return editable?'<div class="muted" style="font-size:var(--fs-data)">No mission photos yet (max 3).</div>':'';
  return `<div class="gr-mission-photo-thumbs">${photos.map((ph,i)=>`<div class="gr-mission-photo-thumb" data-photo-id="${E(ph.id||i)}"><img src="${String(ph.dataUrl||'').replace(/"/g,'')}" alt="Mission photo ${i+1}">${editable?`<div class="gr-clubhouse-thumb-actions"><button type="button" class="gr-clubhouse-thumb-del" data-del-mission-photo="${E(ph.id||i)}" title="Remove">✕</button></div>`:''}</div>`).join('')}</div>`;
}
function preserveMissionPhotosOnSync(serverP,localP){
  const localMissions=Array.isArray(localP?.missions)?localP.missions:[];
  for(const sm of (serverP?.missions||[])){
    if(!sm||sm.type==='war'||!sm.id)continue;
    const lm=localMissions.find(x=>String(x.id)===String(sm.id));
    const localPhotos=cleanMissionPhotos(lm?.photos);
    const serverPhotos=cleanMissionPhotos(sm.photos);
    if(!serverPhotos.length&&localPhotos.length)sm.photos=localPhotos;
    else if(!serverPhotos.length){
      const side=readMissionPhotosSide(localP||serverP,sm.id);
      if(side.length)sm.photos=side;
    }
  }
}
/** Server snapshots do not include clubhousePhotos yet — never let sync wipe them. */
function preserveClientPlatoonFields(serverP,localP){
  if(!serverP)return localP||serverP;
  const localPhotos=Array.isArray(localP?.clubhousePhotos)?localP.clubhousePhotos.filter(x=>x&&x.dataUrl):[];
  const serverPhotos=Array.isArray(serverP.clubhousePhotos)?serverP.clubhousePhotos.filter(x=>x&&x.dataUrl):[];
  if(!serverPhotos.length&&localPhotos.length)serverP.clubhousePhotos=localPhotos.slice(0,8);
  else if(!serverPhotos.length){
    const side=readClubhousePhotosSide(localP||serverP);
    if(side.length)serverP.clubhousePhotos=side;
  }
  if(!serverP.logoData&&localP?.logoData)serverP.logoData=localP.logoData;
  // Keep locally entered roster emails / display names when the server row has none yet.
  const localMembers=Array.isArray(localP?.members)?localP.members:[];
  for(const sm of (serverP.members||[])){
    if(!sm)continue;
    const lm=localMembers.find(x=>String(x.id)===String(sm.id));
    if(!lm)continue;
    if(!sm.email&&lm.email)sm.email=String(lm.email).trim().toLowerCase();
    if(!sm.displayName&&lm.displayName)sm.displayName=lm.displayName;
    if(lm.name&&(!sm.name||sm.name===sm.displayName))sm.name=lm.name;
  }
  if(serverP.hqMeta&&typeof serverP.hqMeta==='object'){
    const localEmails=(localP?.hqMeta&&typeof localP.hqMeta==='object'&&localP.hqMeta.rosterEmails)||{};
    serverP.hqMeta.rosterEmails={...(localEmails||{}),...(serverP.hqMeta.rosterEmails||{})};
    const localProfiles=(localP?.hqMeta&&typeof localP.hqMeta==='object'&&localP.hqMeta.rosterProfiles)||{};
    serverP.hqMeta.rosterProfiles={...(localProfiles||{}),...(serverP.hqMeta.rosterProfiles||{})};
    const localBlog=(localP?.hqMeta&&typeof localP.hqMeta==='object'&&localP.hqMeta.blogPosts)||[];
    const serverBlog=Array.isArray(serverP.hqMeta.blogPosts)?serverP.hqMeta.blogPosts:[];
    serverP.hqMeta.blogPosts=typeof window.grMergeBlogPosts==='function'
      ?window.grMergeBlogPosts(serverBlog,localBlog)
      :[...serverBlog,...localBlog];
  }
  // Blog photo bytes live in side storage — keep local map across sync, then rehydrate posts.
  try{
    const localMap=readBlogPhotosSide(localP||serverP);
    const serverMap=readBlogPhotosSide(serverP);
    writeBlogPhotosSide(serverP,{...serverMap,...localMap});
  }catch{}
  try{
    // Also harvest any photoData still on the local posts before server snapshot wins.
    for(const post of (localP?.hqMeta?.blogPosts||[])){
      if(post?.photoData&&String(post.photoData).startsWith('data:')){
        try{rememberBlogPhoto(serverP,post.photoId||post.id,post.photoData)}catch{}
      }
    }
  }catch{}
  hydrateBlogPhotos(serverP);
  hydrateRosterProfiles(serverP);
  preserveMissionPhotosOnSync(serverP,localP);
  // Preserve outing_key / league_points when server rebuild is missing them (pre-tag rows).
  const localMissions=Array.isArray(localP?.missions)?localP.missions:[];
  for(const sm of (serverP.missions||[])){
    if(!sm||sm.type==='war')continue;
    const lm=localMissions.find(x=>String(x.id)===String(sm.id));
    if(lm){
      if(sm.league_points==null&&lm.league_points!=null)sm.league_points=lm.league_points;
      if(!sm.outing_key&&lm.outing_key)sm.outing_key=lm.outing_key;
    }
    if(typeof window.grOutingKeyOf==='function'&&!sm.outing_key){
      const key=window.grOutingKeyOf(sm);
      if(key)sm.outing_key=key;
    }
  }
  if(typeof window.grNormalizePlatoonMissions==='function'){
    try{window.grNormalizePlatoonMissions(serverP)}catch{}
  }
  if(typeof window.grPreserveMyTimeMasters2026==='function'){
    try{window.grPreserveMyTimeMasters2026(serverP,localP)}catch{}
  }
  return serverP;
}
window.grPreserveClientPlatoonFields=preserveClientPlatoonFields;
window.grWriteClubhousePhotosSide=writeClubhousePhotosSide;
window.grMissionPhotosMax=MISSION_PHOTOS_MAX;
window.grMissionPhotosOf=missionPhotosOf;
window.grWriteMissionPhotosSide=writeMissionPhotosSide;
window.grCleanMissionPhotos=cleanMissionPhotos;
window.grRenderMissionPhotoThumbs=renderMissionPhotoThumbs;

function clubhousePhotosOf(p){
  let photos=Array.isArray(p?.clubhousePhotos)?p.clubhousePhotos.filter(x=>x&&x.dataUrl).slice(0,8):[];
  if(!photos.length){
    const side=readClubhousePhotosSide(p);
    if(side.length){
      photos=side;
      if(p)p.clubhousePhotos=side;
    }
  }
  return photos;
}
function renderClubhousePhotoThumbs(photos){
  if(!photos.length)return '<div class="muted" style="font-size:var(--fs-data)">No platoon photos yet — stock course shots still rotate.</div>';
  return `<div class="gr-clubhouse-thumbs">${photos.map((ph,i)=>`<div class="gr-clubhouse-thumb" data-photo-id="${E(ph.id)}"><img src="${String(ph.dataUrl||'').replace(/"/g,'')}" alt="Clubhouse photo ${i+1}"><div class="gr-clubhouse-thumb-actions"><button type="button" class="gr-clubhouse-thumb-replace" data-replace-photo="${E(ph.id)}" title="Replace this photo">Replace</button><button type="button" class="gr-clubhouse-thumb-del" data-del-photo="${E(ph.id)}" title="Remove">✕</button></div></div>`).join('')}</div>`;
}
function setupAliasesOf(m){
  if(typeof window.grAliasesOf==='function')return window.grAliasesOf(m);
  let a=[];
  if(Array.isArray(m?.aliases))a=m.aliases;
  else if(typeof m?.aliases==='string')a=m.aliases.split(/[,|]/);
  else if(typeof m?.nickname==='string')a=m.nickname.split(/[,|]/);
  return [...new Set(a.map(x=>String(x||'').trim()).filter(Boolean))];
}

window.grOpenSetup=()=>{
  const p=hydrateRosterProfiles(loadPlatoonLocal());
  let photos=clubhousePhotosOf(p).map(x=>({...x}));
  let pendingLogo=p.logoData||'';
  let logoCleared=false;
  p.members=Array.isArray(p.members)?p.members:[];
  const hqEmails=(p.hqMeta&&typeof p.hqMeta==='object'&&p.hqMeta.rosterEmails&&typeof p.hqMeta.rosterEmails==='object')?p.hqMeta.rosterEmails:{};
  for(const m of p.members){
    if(!m.email&&hqEmails[m.id])m.email=String(hqEmails[m.id]||'').trim().toLowerCase();
  }
  const coOptions=['<option value="">No Co-Chief selected</option>',...(p.members||[]).filter(m=>m.role!=='chief').map(m=>`<option value="${E(m.id)}" ${String(p.coChief||'')===String(m.id)?'selected':''}>${E(memberLabel(m))}</option>`)].join('');
  const d=modal(`<div class="dialog-head"><div><div class="eyebrow">PLATOON</div><h2>Setup</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div>
    <label>Name<input id="grPName" value="${E(p.name||'')}"></label>
    <label>Motto<input id="grPMotto" value="${E(p.motto||'')}"></label>
    <label>My Time Constitution<textarea id="grPConstitution" rows="4" placeholder="House rules shown on the Clubhouse board">${E(typeof window.grConstitutionOf==='function'?window.grConstitutionOf(p):(p.hqMeta?.constitution||''))}</textarea></label>
    <div class="grid two">
      <label>Season<input id="grPSeason" type="number" value="${E(p.season||new Date().getFullYear())}"></label>
      <label>Visibility<select id="grPVis"><option ${p.visibility==='Private'?'selected':''}>Private</option><option ${p.visibility==='Invite only'?'selected':''}>Invite only</option></select></label>
    </div>
    <div class="grid two">
      <label>Platoon Chief<input value="${E(memberLabel((p.members||[]).find(m=>m.role==='chief'))||p.chief||'')}" disabled></label>
      <label>Co-Chief<select id="grPCoChief">${coOptions}</select></label>
    </div>
    <div class="gr-logo-setup-row" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px">
      <label class="gr-logo-upload" style="margin:0">${pendingLogo?'Change Platoon Logo':'Upload Platoon Logo'}<input id="grPLogo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"></label>
      <button class="button secondary" id="grPLogoRemove" type="button" ${pendingLogo?'':'hidden'}>Remove Logo</button>
    </div>
    <div class="gr-clubhouse-photos-setup">
      <div class="eyebrow" style="margin-top:14px">CLUBHOUSE PHOTOS</div>
      <p class="muted" style="font-size:var(--fs-data);margin:6px 0 8px">Add group shots for the background rotation (up to 8). Use <strong>Replace</strong> on a thumb to swap one, ✕ to remove, or Clear all. iPhone Live Photos / HEIC convert to JPG on this device (still frame only).</p>
      <div id="grClubhouseThumbs">${renderClubhousePhotoThumbs(photos)}</div>
      <input id="grPClubReplace" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" hidden>
      <div class="gr-clubhouse-photo-actions" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px">
        <label class="gr-logo-upload gr-clubhouse-photo-upload" style="margin:0;cursor:pointer"><strong>📷 Add photos</strong><input id="grPClubPhotos" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" multiple></label>
        <button class="button secondary" id="grPClubClear" type="button" ${photos.length?'':'hidden'}>Clear all</button>
      </div>
    </div>
    <div class="gr155-roster-head" style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:18px">
      <div><div class="eyebrow">GUEST POOL</div><div class="muted" style="font-size:var(--fs-data)">Returning non-members. Used on Missions &amp; past imports — not full My Time members.</div></div>
      <button class="button secondary" id="grAddGuestPool" type="button">+ Guest</button>
    </div>
    <div id="grGuestPoolRows" class="gr155-roster" style="display:grid;gap:8px;margin-top:8px"></div>
    <div class="gr155-roster-head" style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:18px">
      <div><div class="eyebrow">MASTER ROSTER</div><div class="muted" style="font-size:var(--fs-data)">Put each player's real email here, then Save. They create a Golf Recon account with that same email → claim this seat, join My Time, and pull their Mission rounds into their own Rounds history. Alias matches scorecards. Display name is what boards show (they can change it in Account).</div></div>
      <button class="button secondary" id="grAddRoster" type="button">+ Player</button>
    </div>
    <div id="grRosterRows" class="gr155-roster" style="display:grid;gap:8px;margin-top:8px"></div>
    <div class="dialog-actions sticky-actions"><button class="button secondary" onclick="grCloseModal()">Cancel</button><button class="button primary" id="grPSave">Save</button></div>`);
  d.classList.add('gr-setup-wide');
  const thumbs=d.querySelector('#grClubhouseThumbs');
  const roster=d.querySelector('#grRosterRows');
  const logoRemove=d.querySelector('#grPLogoRemove');
  const clearBtn=d.querySelector('#grPClubClear');
  const replaceInput=d.querySelector('#grPClubReplace');
  let replaceTargetId='';
  const refreshThumbs=()=>{
    thumbs.innerHTML=renderClubhousePhotoThumbs(photos);
    clearBtn.hidden=!photos.length;
  };
  const drawRoster=()=>{
    roster.innerHTML=(p.members||[]).map((m,i)=>{
      const linked=!!m.linked;
      const status=linked
        ? '<span class="linked-pill">Linked · can edit own Account</span>'
        : '<span class="muted" style="font-size:var(--fs-data)">Waiting to claim · same email + password signup</span>';
      return `<div class="gr155-roster-row is-player" data-i="${i}">
        <label style="margin-top:0">Full name<input data-name value="${E(m.name||'')}" placeholder="Ryan Sweeney" autocomplete="name"></label>
        <label style="margin-top:0">Email<input data-email type="email" value="${E(m.email||'')}" placeholder="ryan@email.com" autocomplete="off"></label>
        <label style="margin-top:0">Alias<input data-alias value="${E(setupAliasesOf(m).join(', '))}" placeholder="Kevin, Kevin C., Cunny"></label>
        <label style="margin-top:0">Display name<input data-display value="${E(m.displayName||'')}" placeholder="Sully" autocomplete="nickname"></label>
        <div class="gr-roster-status">${status}</div>
      </div>`;
    }).join('');
  };
  let guestPool=(typeof window.grGuestPoolOf==='function'?window.grGuestPoolOf(p):[]).map(g=>({...g,aliases:[...(g.aliases||[])]}));
  const guestRows=d.querySelector('#grGuestPoolRows');
  const drawGuestPool=()=>{
    guestRows.innerHTML=guestPool.map((g,i)=>`<div class="gr155-roster-row" data-gi="${i}" style="display:grid;grid-template-columns:minmax(120px,.8fr) minmax(140px,1.2fr) auto;gap:8px;align-items:end"><label style="margin-top:0">Name<input data-gname value="${E(g.name||'')}"></label><label style="margin-top:0">Also known as<input data-galias value="${E((g.aliases||[]).join(', '))}" placeholder="optional"></label><button type="button" class="button secondary" data-del-guest="${i}">Remove</button></div>`).join('')
      ||'<div class="muted" style="font-size:var(--fs-data)">No guests in the pool yet.</div>';
  };
  drawRoster();
  drawGuestPool();
  d.querySelector('#grAddRoster').onclick=()=>{
    p.members.push({id:'cadet-'+Date.now(),name:'New Player',role:'cadet',linked:false,aliases:[],email:'',displayName:''});
    drawRoster();
  };
  d.querySelector('#grAddGuestPool').onclick=()=>{
    guestPool.push({id:'gst-'+Date.now().toString(36),name:'New Guest',aliases:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
    drawGuestPool();
  };
  guestRows.onclick=e=>{
    const b=e.target.closest('[data-del-guest]');if(!b)return;
    guestPool.splice(Number(b.getAttribute('data-del-guest')),1);
    drawGuestPool();
  };
  d.querySelector('#grPLogo').onchange=async e=>{
    const f=e.target.files?.[0];if(!f)return;
    try{
      pendingLogo=await compressImageFile(f,{max:256,quality:.82});
      logoCleared=false;
      logoRemove.hidden=false;
    }catch(err){console.warn('Logo upload failed',err);alert(err.message||'Logo upload failed')}
  };
  logoRemove.onclick=()=>{
    pendingLogo='';
    logoCleared=true;
    logoRemove.hidden=true;
    d.querySelector('#grPLogo').value='';
  };
  const setUploadStatus=msg=>{
    let status=d.querySelector('#grClubhouseUploadStatus');
    if(!status){
      status=document.createElement('div');
      status.id='grClubhouseUploadStatus';
      status.className='muted';
      status.style.cssText='font-size:var(--fs-data);margin-top:6px;line-height:1.35';
      const actions=d.querySelector('.gr-clubhouse-photo-actions');
      (actions||thumbs).insertAdjacentElement('afterend',status);
    }
    status.textContent=msg||'';
  };
  d.querySelector('#grPClubPhotos').onchange=async e=>{
    const files=[...(e.target.files||[])];
    e.target.value='';
    if(!files.length)return;
    let added=0,failed=0,hitMax=false;
    const uploadLabel=d.querySelector('.gr-clubhouse-photo-upload strong');
    const prevLabel=uploadLabel?.textContent||'📷 Add photos';
    if(uploadLabel)uploadLabel.textContent='Adding photos…';
    setUploadStatus('Working through your photos…');
    for(const f of files){
      if(photos.length>=8){hitMax=true;break}
      try{
        const dataUrl=await compressImageFile(f,{max:960,quality:.62});
        photos.push({id:`ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`,dataUrl,createdAt:new Date().toISOString()});
        added++;
        refreshThumbs();
      }catch(err){
        failed++;
        console.warn('Clubhouse photo skipped', f?.name, err);
      }
    }
    if(uploadLabel)uploadLabel.textContent=prevLabel;
    refreshThumbs();
    if(added&&!failed&&!hitMax){setUploadStatus(`Added ${added} photo${added===1?'':'s'}.`);return}
    if(added&&failed){
      setUploadStatus(`Added ${added}. Skipped ${failed} (usually a Live Photo / odd HEIC). The ones below are ready — tap Save.`);
      return; // no alert when some succeeded
    }
    if(failed&&!added){
      setUploadStatus(`Couldn't read ${failed} photo${failed===1?'':'s'}. Export as JPG from Photos and try again.`);
      return;
    }
    if(hitMax)setUploadStatus('Max 8 clubhouse photos for now.');
  };
  clearBtn.onclick=()=>{
    if(!photos.length)return;
    if(!confirm(`Remove all ${photos.length} clubhouse photo${photos.length===1?'':'s'}?`))return;
    photos=[];
    refreshThumbs();
  };
  replaceInput.onchange=async e=>{
    const f=e.target.files?.[0];
    const id=replaceTargetId;
    e.target.value='';
    replaceTargetId='';
    if(!f||!id)return;
    try{
      const dataUrl=await compressImageFile(f,{max:960,quality:.62});
      const idx=photos.findIndex(x=>String(x.id)===String(id));
      if(idx<0)return;
      photos[idx]={...photos[idx],dataUrl,createdAt:new Date().toISOString()};
      refreshThumbs();
    }catch(err){alert(err.message||'Photo replace failed')}
  };
  thumbs.onclick=e=>{
    const del=e.target.closest('[data-del-photo]');
    if(del){
      photos=photos.filter(x=>String(x.id)!==String(del.getAttribute('data-del-photo')));
      refreshThumbs();
      return;
    }
    const rep=e.target.closest('[data-replace-photo]');
    if(!rep)return;
    replaceTargetId=rep.getAttribute('data-replace-photo')||'';
    replaceInput.click();
  };
  d.querySelector('#grPSave').onclick=()=>{
    p.name=d.querySelector('#grPName').value.trim()||'My Time';
    p.motto=d.querySelector('#grPMotto').value.trim();
    const constitutionText=d.querySelector('#grPConstitution')?.value||'';
    if(typeof window.grSetConstitution==='function')window.grSetConstitution(p,constitutionText);
    else{
      p.hqMeta=p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{};
      p.hqMeta.constitution=String(constitutionText||'').trim();
    }
    // rebuild guest pool from rows
    const nextPool=[];
    [...guestRows.querySelectorAll('.gr155-roster-row')].forEach(row=>{
      const name=row.querySelector('[data-gname]')?.value.trim();
      if(!name)return;
      const aliases=(row.querySelector('[data-galias]')?.value||'').split(',').map(x=>x.trim()).filter(Boolean);
      const prev=guestPool[Number(row.dataset.gi)]||{};
      nextPool.push({id:prev.id||('gst-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)),name,aliases,createdAt:prev.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()});
    });
    p.hqMeta=typeof window.grHqMetaNormalize==='function'?window.grHqMetaNormalize({...(p.hqMeta||{}),guestPool:nextPool,constitution:String(constitutionText||'').trim()}):{...(p.hqMeta||{}),guestPool:nextPool,constitution:String(constitutionText||'').trim()};
    p.season=Number(d.querySelector('#grPSeason').value)||new Date().getFullYear();
    p.visibility=d.querySelector('#grPVis').value;
    p.coChief=String(d.querySelector('#grPCoChief').value||'');
    p.members=(p.members||[]).map(m=>({...m,role:m.role==='chief'?'chief':(p.coChief===m.id?'co_chief':(m.linked?'member':'cadet'))}));
    if(logoCleared)p.logoData='';
    else if(pendingLogo)p.logoData=pendingLogo;
    p.clubhousePhotos=photos.slice(0,8);
    writeClubhousePhotosSide(p,p.clubhousePhotos);
    const emails=[];
    for(const row of [...roster.querySelectorAll('.gr155-roster-row.is-player')]){
      const m=p.members[Number(row.dataset.i)];if(!m)continue;
      m.name=row.querySelector('[data-name]').value.trim()||m.name;
      m.email=(row.querySelector('[data-email]')?.value||'').trim().toLowerCase();
      m.aliases=row.querySelector('[data-alias]').value.split(',').map(x=>x.trim()).filter(Boolean);
      m.nickname=m.aliases.join(', ');
      m.displayName=(row.querySelector('[data-display]')?.value||'').trim();
      if(m.email){
        if(!m.email.includes('@')){
          alert(`Check the email for ${m.name||'this player'}.`);
          return;
        }
        emails.push(m.email);
      }
    }
    if(emails.length&&new Set(emails).size!==emails.length){
      alert('Each player needs a unique email — the same address is on more than one roster seat.');
      return;
    }
    p.hqMeta=p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{};
    p.hqMeta.rosterEmails=Object.fromEntries((p.members||[]).filter(m=>m.id&&m.email).map(m=>[m.id,m.email]));
    p.hqMeta.rosterProfiles=rosterProfilesFromMembers(p.members);
    if(typeof window.grHqMetaNormalize==='function')p.hqMeta=window.grHqMetaNormalize(p.hqMeta);
    savePlatoonLocal(p);
    if(typeof window.grRefreshAtmos==='function')window.grRefreshAtmos();
    closeModal();
  };
};
function sessionEmailHint(){
  try{
    const session=typeof loadAuthSession==='function'?loadAuthSession():(typeof authSession!=='undefined'?authSession:null);
    const direct=String(session?.user?.email||'').trim().toLowerCase();
    if(direct.includes('@'))return direct;
    const token=session?.access_token||'';
    if(!token)return '';
    const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
    return String(payload.email||'').trim().toLowerCase();
  }catch{return ''}
}
function findMyRosterSeat(p){
  const email=sessionEmailHint();
  const members=Array.isArray(p?.members)?p.members:[];
  if(email){
    const byEmail=members.find(m=>String(m.email||'').trim().toLowerCase()===email);
    if(byEmail)return byEmail;
  }
  if(typeof window.grResolveCurrentPlatoonMemberId==='function'){
    const id=window.grResolveCurrentPlatoonMemberId(p);
    const hit=members.find(m=>String(m.id)===String(id));
    if(hit)return hit;
  }
  return members.find(m=>m.linked)||null;
}
window.grOpenAccountSettings=()=>{
  const p=hydrateRosterProfiles(loadPlatoonLocal());
  const me=findMyRosterSeat(p);
  const email=sessionEmailHint()||me?.email||'';
  if(!me){
    modal(`<div class="dialog-head"><div><div class="eyebrow">ACCOUNT</div><h2>My seat</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div>
      <p class="gr-account-note">No My Time roster seat is linked to this login yet. Ask your Chief to add your email in Platoon Setup, then sign up / sign in with that same email — Golf Recon claims the seat automatically.</p>
      <label>Signed-in email<input value="${E(email||'—')}" disabled></label>
      <div class="dialog-actions sticky-actions"><button class="button primary" onclick="grCloseModal()">Got it</button></div>`);
    return;
  }
  const d=modal(`<div class="dialog-head"><div><div class="eyebrow">ACCOUNT</div><h2>My seat</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div>
    <p class="gr-account-note">You can edit your own names. Email is your login — only the Chief can change roster emails in Setup.</p>
    <label>Full name<input id="grAccFull" value="${E(me.name||'')}" placeholder="Ryan Sweeney" autocomplete="name"></label>
    <label>Display name<input id="grAccDisplay" value="${E(me.displayName||'')}" placeholder="How you show on boards" autocomplete="nickname"></label>
    <label>Alias<input id="grAccAlias" value="${E(setupAliasesOf(me).join(', '))}" placeholder="Scorecard names, comma-separated"></label>
    <label>Email<input value="${E(email||me.email||'')}" disabled></label>
    <div class="dialog-actions sticky-actions"><button class="button secondary" onclick="grCloseModal()">Cancel</button><button class="button primary" id="grAccSave">Save</button></div>`);
  d.classList.add('gr-account-wide');
  d.querySelector('#grAccSave').onclick=async()=>{
    const full=d.querySelector('#grAccFull').value.trim()||me.name;
    const display=d.querySelector('#grAccDisplay').value.trim();
    const aliases=d.querySelector('#grAccAlias').value.split(',').map(x=>x.trim()).filter(Boolean);
    me.name=full;
    me.displayName=display;
    me.aliases=aliases;
    me.nickname=aliases.join(', ');
    p.hqMeta=p.hqMeta&&typeof p.hqMeta==='object'?p.hqMeta:{};
    p.hqMeta.rosterProfiles=rosterProfilesFromMembers(p.members);
    if(typeof window.grHqMetaNormalize==='function')p.hqMeta=window.grHqMetaNormalize(p.hqMeta);
    const btn=d.querySelector('#grAccSave');
    try{
      btn.disabled=true;btn.textContent='Saving…';
      let synced=false;
      if(typeof callPlatoonFunction==='function'){
        try{
          const out=await callPlatoonFunction({
            action:'update_my_seat',syncRevision:p.syncRevision,
            full_name:full,
            display_name:display,
            aliases
          });
          if(out?.platoon){
            const merged=typeof window.grPreserveClientPlatoonFields==='function'
              ?window.grPreserveClientPlatoonFields(out.platoon,p)
              :out.platoon;
            if(typeof writePlatoonLocal==='function')writePlatoonLocal(merged);
            else savePlatoonLocal(merged,false);
            synced=true;
          }
        }catch(err){
          const msg=String(err?.message||err||'');
          // Older edge builds reject update_my_seat — Chief can still push via save_state.
          if(/unsupported platoon action/i.test(msg)&&typeof savePlatoonLocal==='function'){
            const role=String(me.role||'');
            if(role==='chief'||role==='co_chief'){
              savePlatoonLocal(p,true);
              synced=true;
            }else{
              savePlatoonLocal(p,false);
            }
          }else throw err;
        }
      }
      if(!synced)savePlatoonLocal(p,false);
      if(typeof setTopbarDisplayName==='function')setTopbarDisplayName(display||full||me.name);
      closeModal();
      if(typeof render==='function')render();
    }catch(e){
      // Still keep the local edit so the player is not stuck.
      savePlatoonLocal(p,false);
      if(typeof setTopbarDisplayName==='function')setTopbarDisplayName(display||full||me.name);
      alert('Saved on this device. Server sync will catch up after the Platoon backend redeploys.');
      closeModal();
      if(typeof render==='function')render();
    }
  };
};

// Legacy index.html Setup/Mission entry points → canonical v15 dialogs (avoid dual UI wipe).
window.openPlatoonSetup=()=>window.grOpenSetup();
window.openMissionEditor=(date='',missionId='')=>window.grOpenMissionEditor(missionId||'','',date?{date}:{});
window.grCompressImageFile=compressImageFile;
window.grMemberLabel=memberLabel;
window.grHydrateRosterProfiles=hydrateRosterProfiles;

window.grOpenMissionEditor=(id='',warId='',opts={})=>{
  const p=loadPlatoonLocal();
  const m=id?(p.missions||[]).find(x=>x.id===id):null;
  const linkedWarId=warId||(m?warIdOf(m):'')||'';
  const war=linkedWarId?(p.missions||[]).find(x=>x.id===linkedWarId&&x.type==='war'):null;
  const wars=(p.missions||[]).filter(x=>x.type==='war');
  const gs=Array.isArray(opts.guests)?opts.guests:(m?guestsOf(m):[]);
  const memberIds=Array.isArray(opts.participants)?opts.participants:(m?.participants||[]);
  const baseNotes=opts.notes!=null?String(opts.notes):(m?cleanNotes(m.notes):'');
  const presetDate=opts.date||m?.date||today();
  const presetTime=String(opts.teeTime||m?.teeTime||'').slice(0,5);
  const presetFormat=opts.format||m?.format||'Stroke play (net)';
  const presetTitle=opts.title!=null?String(opts.title):(m?.title||'');
  const warOptions=`<option value="">None — standalone Mission</option>${wars.map(w=>`<option value="${E(w.id)}" ${String(w.id)===String(linkedWarId)?'selected':''}>${E(w.title||'War')}</option>`).join('')}`;
  const d=modal(`<div class="dialog-head"><div><div class="eyebrow">MISSION</div><h2>${m?'Edit Mission':'New Mission'}</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div>
    <div class="gr-event-banner"><div class="gr-event-name" id="grBannerTitle">${E(presetTitle||'Event name')}</div><div class="gr-event-course" id="grBannerCourse">${E(courseLabel(m?.locationName))}</div><div class="gr-event-facts"><span class="gr-event-fact" id="grBannerDate">📅 ${E(fmtDate(presetDate))}</span><span class="gr-event-fact" id="grBannerTime">⏱ ${E(fmtTime(presetTime))}</span><span class="gr-event-fact" id="grBannerFormat">${E(presetFormat||'Format TBD')}</span></div></div>
    <label>Event Name<input id="grMTitle" value="${E(presetTitle)}" placeholder="e.g. League Night 4"></label>
    <label>Course${courseSelectMarkup(m?.locationName,m?.courseId)}<span class="muted" style="font-size:var(--fs-data);font-weight:600">Add new course to save tees, rating, slope &amp; par.</span></label>
    <div id="grCourseMeta" class="gr-course-meta muted" hidden></div>
    <div class="grid two">
      <label>Date<input id="grMDate" class="gr-datetime gr-date-picker" type="date" value="${E(presetDate)}" inputmode="none" autocomplete="off"></label>
      <label>Tee Time <span class="muted" style="font-weight:600">(10 min)</span>${teeTimeWheelMarkup('grMTime',presetTime)}</label>
    </div>
    <div class="gr-date-quick"><button type="button" class="gr-time-chip" data-date-preset="today">Today</button><button type="button" class="gr-time-chip" data-date-preset="sat">Next Sat</button><button type="button" class="gr-time-chip" data-date-preset="sun">Next Sun</button></div>
    <label>Format${formatSelectMarkup(presetFormat)}</label>
    <label>Attach to War<select id="grMWar" class="gr-mission-select">${warOptions}</select></label>
    <label>Cadets Playing<div class="gr-check-grid">${membersOf(p).map(x=>`<label class="gr-check"><input type="checkbox" data-member="${E(x.id)}" ${memberIds.includes(x.id)?'checked':''}>${E(memberLabel(x))}</label>`).join('')}</div></label>
    <div class="gr-guest-editor">
      <div class="eyebrow">GUESTS</div>
      <p class="muted" style="font-size:var(--fs-data);margin:4px 0 8px">Add visiting players for this round. They stay in the guest pool for Match on results import.</p>
      <div id="grGuests" class="gr-guest-rows"></div>
      <div class="gr-guest-pool-picks" id="grGuestPoolPicks"></div>
      <div class="gr-guest-add"><input id="grGuestName" placeholder="Guest name" autocomplete="off" enterkeyhint="done"><button class="button secondary" id="grAddGuest" type="button">Add guest</button></div>
    </div>
    <label>Notes<textarea id="grMNotes" rows="2" placeholder="Optional">${E(baseNotes)}</textarea></label>
    <div class="gr-league-points-toggle" style="margin-top:12px">
      <div class="eyebrow">MY TIME ⛳ POINTS</div>
      <p class="muted" style="font-size:var(--fs-data);margin:4px 0 8px">Include this round’s 18Birdies points in the season cup average?</p>
      <div class="gr-league-toggle" role="group" aria-label="League points">
        <button type="button" class="button ${(m?.league_points===false)?'secondary':'primary'}" id="grMLeagueYes" data-league="1" aria-pressed="${m?.league_points===false?'false':'true'}">Include in total</button>
        <button type="button" class="button ${(m?.league_points===false)?'primary':'secondary'}" id="grMLeagueNo" data-league="0" aria-pressed="${m?.league_points===false?'true':'false'}">Don’t count</button>
      </div>
    </div>
    <div class="gr-mission-photos-setup">
      <div class="eyebrow" style="margin-top:10px">MISSION PHOTOS</div>
      <p class="muted" style="font-size:var(--fs-data);margin:4px 0 6px">Up to 3 shots for the Mission summary / After Action. HEIC converts on device.</p>
      <div id="grMPhotoThumbs"></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px">
        <label class="gr-logo-upload" style="margin:0;cursor:pointer"><strong>📷 Add photos</strong><input id="grMPhotos" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" multiple></label>
        <button class="button secondary" id="grMPhotoClear" type="button" hidden>Clear</button>
      </div>
      <div id="grMPhotoStatus" class="muted" style="font-size:var(--fs-data);margin-top:4px"></div>
    </div>
    <div class="dialog-actions sticky-actions"><button class="button secondary" onclick="grCloseModal()">Cancel</button><button class="button primary" id="grMSave">Save Mission</button></div>`);

  let guests=[...gs].map(g=>String(g||'').trim()).filter(Boolean);
  let leaguePoints=opts.league_points!=null?!!opts.league_points:(m?.league_points!==false);
  const syncLeagueToggle=()=>{
    const yes=d.querySelector('#grMLeagueYes');
    const no=d.querySelector('#grMLeagueNo');
    if(yes){yes.className=leaguePoints?'button primary':'button secondary';yes.setAttribute('aria-pressed',leaguePoints?'true':'false')}
    if(no){no.className=!leaguePoints?'button primary':'button secondary';no.setAttribute('aria-pressed',!leaguePoints?'true':'false')}
  };
  d.querySelector('#grMLeagueYes')?.addEventListener('click',()=>{leaguePoints=true;syncLeagueToggle()});
  d.querySelector('#grMLeagueNo')?.addEventListener('click',()=>{leaguePoints=false;syncLeagueToggle()});
  syncLeagueToggle();
  let missionPhotos=missionPhotosOf(p,m||{id:id||'',photos:opts.photos}).map(x=>({...x}));
  const photoThumbs=d.querySelector('#grMPhotoThumbs');
  const photoClear=d.querySelector('#grMPhotoClear');
  const photoStatus=d.querySelector('#grMPhotoStatus');
  const refreshMissionPhotos=()=>{
    if(photoThumbs)photoThumbs.innerHTML=renderMissionPhotoThumbs(missionPhotos,{editable:true});
    if(photoClear)photoClear.hidden=!missionPhotos.length;
  };
  refreshMissionPhotos();
  d.querySelector('#grMPhotos')?.addEventListener('change',async e=>{
    const files=[...(e.target.files||[])];
    e.target.value='';
    if(!files.length)return;
    let added=0,failed=0,hitMax=false;
    if(photoStatus)photoStatus.textContent='Adding photos…';
    for(const f of files){
      if(missionPhotos.length>=MISSION_PHOTOS_MAX){hitMax=true;break}
      try{
        const dataUrl=await compressImageFile(f,{max:960,quality:.62});
        missionPhotos.push({id:`mph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`,dataUrl,createdAt:new Date().toISOString()});
        added++;
        refreshMissionPhotos();
      }catch(err){
        failed++;
        console.warn('Mission photo skipped',f?.name,err);
      }
    }
    if(photoStatus){
      if(hitMax&&!added)photoStatus.textContent=`Max ${MISSION_PHOTOS_MAX} mission photos.`;
      else if(added&&failed)photoStatus.textContent=`Added ${added}. Skipped ${failed}.`;
      else if(failed&&!added)photoStatus.textContent=`Couldn't read ${failed} photo${failed===1?'':'s'}. Try JPG.`;
      else if(added)photoStatus.textContent=`Added ${added} photo${added===1?'':'s'}.`;
      else photoStatus.textContent='';
    }
  });
  photoClear?.addEventListener('click',()=>{
    if(!missionPhotos.length)return;
    if(!confirm(`Remove all ${missionPhotos.length} mission photo${missionPhotos.length===1?'':'s'}?`))return;
    missionPhotos=[];
    refreshMissionPhotos();
    if(photoStatus)photoStatus.textContent='';
  });
  photoThumbs?.addEventListener('click',e=>{
    const del=e.target.closest('[data-del-mission-photo]');
    if(!del)return;
    missionPhotos=missionPhotos.filter(x=>String(x.id)!==String(del.getAttribute('data-del-mission-photo')));
    refreshMissionPhotos();
  });
  const poolOf=()=>typeof window.grGuestPoolOf==='function'?window.grGuestPoolOf(p):[];
  let guestAddBusy=false;
  const drawGuests=()=>{
    const list=d.querySelector('#grGuests');
    if(list){
      list.innerHTML=guests.length
        ? guests.map((g,i)=>`<div class="gr-guest-row"><span class="gr-guest-row-name">${E(g)}</span><button type="button" class="button secondary gr-guest-remove" data-rmguest="${i}" aria-label="Remove ${E(g)}">Remove</button></div>`).join('')
        : `<div class="muted" style="font-size:var(--fs-data)">No guests on this round yet.</div>`;
    }
    const picks=d.querySelector('#grGuestPoolPicks');
    if(picks){
      const pool=poolOf().filter(g=>!guests.some(x=>x.toLowerCase()===String(g.name||'').toLowerCase()));
      picks.innerHTML=pool.length
        ? `<div class="muted" style="font-size:var(--fs-data);margin:4px 0 6px">From guest pool — tap once to add</div><div class="gr-guest-list">${pool.map(g=>`<button type="button" class="gr-guest-pill gr-guest-pool-chip" data-pool-guest="${E(g.name)}">${E(g.name)}</button>`).join('')}</div>`
        : '';
    }
  };
  drawGuests();
  const rememberGuest=name=>{
    if(typeof window.grUpsertGuestPool==='function')window.grUpsertGuestPool(p,name);
  };
  const addGuestName=v=>{
    if(guestAddBusy)return false;
    const name=String(v||'').trim();
    if(!name)return false;
    if(guests.some(g=>g.toLowerCase()===name.toLowerCase()))return false;
    guestAddBusy=true;
    guests.push(name);
    rememberGuest(name);
    // Defer redraw so a second touch on the same spot can't re-fire on a replaced control.
    requestAnimationFrame(()=>{
      drawGuests();
      guestAddBusy=false;
    });
    return true;
  };
  const addGuest=()=>{
    const input=d.querySelector('#grGuestName');
    const v=String(input?.value||'').trim();
    if(!v)return;
    if(addGuestName(v)&&input)input.value='';
  };
  d.querySelector('#grGuests')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-rmguest]');
    if(!btn)return;
    e.preventDefault();
    e.stopPropagation();
    const idx=Number(btn.getAttribute('data-rmguest'));
    if(!Number.isInteger(idx)||idx<0||idx>=guests.length)return;
    guests.splice(idx,1);
    drawGuests();
  });
  d.querySelector('#grGuestPoolPicks')?.addEventListener('click',e=>{
    const b=e.target.closest('[data-pool-guest]');
    if(!b||b.disabled)return;
    e.preventDefault();
    e.stopPropagation();
    b.disabled=true;
    addGuestName(b.getAttribute('data-pool-guest'));
  });
  d.querySelector('#grAddGuest')?.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();addGuest()});
  d.querySelector('#grGuestName')?.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();e.stopPropagation();addGuest()}
  });

  const courseEl=()=>d.querySelector('#grMCourse');
  const syncBanner=()=>{
    const resolved=resolveCourseSelection(courseEl()?.value);
    d.querySelector('#grBannerTitle').textContent=d.querySelector('#grMTitle').value||'Event name';
    d.querySelector('#grBannerCourse').textContent=resolved.locationName||'Course TBD';
    d.querySelector('#grBannerDate').textContent='📅 '+fmtDate(d.querySelector('#grMDate').value);
    d.querySelector('#grBannerTime').textContent='⏱ '+fmtTime(d.querySelector('#grMTime').value);
    d.querySelector('#grBannerFormat').textContent=readMissionFormat(d)||'Format TBD';
  };
  wireTeeTimeWheel(d,'grMTime',()=>syncBanner());
  const syncCourseMeta=()=>{
    const meta=d.querySelector('#grCourseMeta');
    const resolved=resolveCourseSelection(courseEl()?.value);
    let c=null;
    try{if(resolved.courseId&&typeof db!=='undefined')c=db.courses.find(x=>String(x.id)===String(resolved.courseId))}catch{}
    if(!c||!meta){if(meta)meta.hidden=true;return}
    const bits=[c.tees?`Tees ${c.tees}`:'',c.par!=null?`Par ${c.par}`:'',c.rating!=null?`Rating ${c.rating}`:'',c.slope!=null?`Slope ${c.slope}`:'',c.segment||''].filter(Boolean);
    meta.textContent=bits.join(' · ')||'Course on file';
    meta.hidden=!bits.length;
  };
  const syncFormatOther=()=>{
    const other=d.querySelector('#grMFormatOther');
    const pick=d.querySelector('#grMFormatPick')?.value;
    if(other)other.style.display=pick==='Other'?'block':'none';
    syncBanner();
  };

  ['grMTitle','grMDate','grMTime','grMFormatOther'].forEach(x=>d.querySelector('#'+x)?.addEventListener('input',syncBanner));
  d.querySelector('#grMFormatPick')?.addEventListener('change',syncFormatOther);
  d.querySelectorAll('[data-date-preset]').forEach(b=>b.addEventListener('click',()=>{
    const now=new Date();
    let target=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    if(b.dataset.datePreset==='sat'){const day=target.getDay();const add=((6-day)+7)%7||7;target.setDate(target.getDate()+add)}
    if(b.dataset.datePreset==='sun'){const day=target.getDay();const add=((0-day)+7)%7||7;target.setDate(target.getDate()+add)}
    d.querySelector('#grMDate').value=isoDate(target.getFullYear(),target.getMonth(),target.getDate());
    syncBanner();
  }));

  const openCourseWizard=()=>{
    const snap={
      date:d.querySelector('#grMDate')?.value||presetDate,
      teeTime:d.querySelector('#grMTime')?.value||presetTime,
      warId:String(d.querySelector('#grMWar')?.value||linkedWarId||''),
      title:d.querySelector('#grMTitle')?.value||'',
      format:readMissionFormat(d),
      notes:d.querySelector('#grMNotes')?.value||'',
      guests:[...guests],
      participants:[...d.querySelectorAll('[data-member]:checked')].map(x=>x.dataset.member)
    };
    const wiz=modal(`<div class="dialog-head"><div><div class="eyebrow">COURSE</div><h2>Add course</h2></div><button class="icon-button" id="grCourseCancel" type="button">✕</button></div>
      <p class="muted" style="font-size:var(--fs-data)">Saves into your Golf Recon course list with scorecard basics (par / rating / slope).</p>
      <label>Course name<input id="grCName" placeholder="Four Oaks Country Club" required></label>
      <div class="grid two"><label>Tees<input id="grCTees" placeholder="White / Blue" value="White"></label><label>Holes<select id="grCHoles"><option value="18">18</option><option value="9">9</option></select></label></div>
      <div class="grid three"><label>Par<input id="grCPar" type="number" inputmode="numeric" placeholder="72"></label><label>Rating<input id="grCRating" type="number" inputmode="decimal" step="0.1" placeholder="71.2"></label><label>Slope<input id="grCSlope" type="number" inputmode="numeric" placeholder="128"></label></div>
      <div class="dialog-actions sticky-actions"><button class="button secondary" id="grCourseCancel2" type="button">Cancel</button><button class="button primary" id="grCourseSave" type="button">Save course</button></div>`);
    const reopen=(extra={})=>{closeModal();window.grOpenMissionEditor(id,snap.warId,{
      date:snap.date,teeTime:snap.teeTime,title:snap.title,format:snap.format,notes:snap.notes,
      guests:snap.guests,participants:snap.participants,...extra
    })};
    wiz.querySelector('#grCourseCancel').onclick=()=>reopen();
    wiz.querySelector('#grCourseCancel2').onclick=()=>reopen();
    wiz.querySelector('#grCourseSave').onclick=()=>{
      const name=String(wiz.querySelector('#grCName').value||'').trim();
      if(!name){alert('Enter a course name.');return}
      const payload={
        name,
        tees:String(wiz.querySelector('#grCTees').value||'').trim()||'Unknown',
        holes:Number(wiz.querySelector('#grCHoles').value)||18,
        par:wiz.querySelector('#grCPar').value,
        rating:wiz.querySelector('#grCRating').value,
        slope:wiz.querySelector('#grCSlope').value
      };
      const created=ensureCourseInDb(payload);
      reopen({
        selectCourseId:created?.id||'',
        selectCourseName:created?courseMenuName(created):name
      });
    };
  };

  const sel=courseEl();
  if(sel){
    if(opts.selectCourseId){
      const val=`id:${opts.selectCourseId}`;
      if(![...sel.options].some(o=>o.value===val)){
        const o=document.createElement('option');o.value=val;o.textContent=opts.selectCourseName||opts.selectCourseId;sel.insertBefore(o,sel.querySelector('option[value="__gr_add_course__"]'));
      }
      sel.value=val;
    }else if(opts.selectCourseName){
      const val=`name:${opts.selectCourseName}`;
      if(![...sel.options].some(o=>o.value===val)){
        const o=document.createElement('option');o.value=val;o.textContent=opts.selectCourseName;sel.insertBefore(o,sel.querySelector('option[value="__gr_add_course__"]'));
      }
      sel.value=val;
    }
    sel.addEventListener('change',()=>{
      if(sel.value==='__gr_add_course__'){openCourseWizard();return}
      syncCourseMeta();syncBanner();
    });
  }
  syncFormatOther();syncCourseMeta();syncBanner();

  d.querySelector('#grMSave').onclick=()=>{
    const resolved=resolveCourseSelection(courseEl()?.value);
    const chosenWar=String(d.querySelector('#grMWar')?.value||'');
    const guestList=guests.map(g=>String(g||'').trim()).filter(Boolean);
    guestList.forEach(name=>{if(typeof window.grUpsertGuestPool==='function')window.grUpsertGuestPool(p,name)});
    const composed=composeNotes(d.querySelector('#grMNotes').value,guestList,chosenWar);
    const draftInput={
      title:d.querySelector('#grMTitle').value.trim()||'Mission',
      locationName:resolved.locationName||'Course TBD',
      courseId:resolved.courseId||'',
      date:d.querySelector('#grMDate').value,
      teeTime:d.querySelector('#grMTime').value,
      format:readMissionFormat(d),
      participants:[...d.querySelectorAll('[data-member]:checked')].map(x=>x.dataset.member),
      guests:guestList,
      notes:composed,
      type:m?.type||'battle',
      league_points:leaguePoints
    };
    const prepared=typeof window.grPrepareMissionDraft==='function'?window.grPrepareMissionDraft(draftInput,{existing:m}):{ok:true,mission:Object.assign(m||{id:uid('mission'),type:'battle',status:'planned',results:[]},draftInput)};
    if(!prepared.ok){alert(prepared.error||'Could not save Mission.');return}
    const obj=prepared.mission;
    obj.guests=guestList;
    if(m?.notes){
      const keep=[];
      for(const re of [/\[\[GR_PREVIEW:[\s\S]*?\]\]/,/\[\[GR_LIVE:[^\]]*\]\]/,/\[\[GR_IMPORT_FP:[^\]]*\]\]/]){
        const hit=String(m.notes).match(re);if(hit)keep.push(hit[0]);
      }
      obj.notes=composed;
      if(keep.length)obj.notes+=`${obj.notes?'\n':''}${keep.join('\n')}`;
    }else obj.notes=composed;
    obj.courseId=resolved.courseId||obj.courseId||'';
    obj.photos=cleanMissionPhotos(missionPhotos);
    obj.league_points=leaguePoints;
    if(typeof window.grUpsertMission==='function')window.grUpsertMission(p,obj);else if(!m)p.missions.push(obj);else Object.assign(m,obj);
    writeMissionPhotosSide(p,obj.id,obj.photos);
    savePlatoonLocal(p);closeModal();
  };
};

window.grOpenWarEditor=(id='')=>{
  const p=loadPlatoonLocal(),w=id?(p.missions||[]).find(x=>x.id===id&&x.type==='war'):null;
  const kids=w?(typeof window.grWarChildMissions==='function'?window.grWarChildMissions(p,w):(p.missions||[]).filter(m=>m.type!=='war'&&warIdOf(m)===w.id)):[];
  const memberIds=Array.isArray(w?.participants)?w.participants:[];
  let guests=[...guestsOf(w||{})];
  const roundRows=(kids.length?kids:[{}]).map((round,i)=>warRoundEditorHtml(round,i)).join('');
  const d=modal(`<div class="dialog-head"><div><div class="eyebrow">WAR</div><h2>${w?'Edit War':'New War'}</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div>
    <label>War Name<input id="grWTitle" value="${E(w?.title||'')}"></label>
    <div class="grid two">
      <label>Start<input id="grWStart" class="gr-datetime gr-date-picker" type="date" value="${E(w?.date||'')}" inputmode="none" autocomplete="off"><div class="gr-date-quick"><button type="button" class="gr-time-chip" data-war-date="grWStart" data-date-preset="today">Today</button><button type="button" class="gr-time-chip" data-war-date="grWStart" data-date-preset="sat">Next Sat</button><button type="button" class="gr-time-chip" data-war-date="grWStart" data-date-preset="sun">Next Sun</button></div></label>
      <label>End<input id="grWEnd" class="gr-datetime gr-date-picker" type="date" value="${E(w?warEndOf(w):'')}" inputmode="none" autocomplete="off"><div class="gr-date-quick"><button type="button" class="gr-time-chip" data-war-date="grWEnd" data-date-preset="today">Today</button><button type="button" class="gr-time-chip" data-war-date="grWEnd" data-date-preset="sat">Next Sat</button><button type="button" class="gr-time-chip" data-war-date="grWEnd" data-date-preset="sun">Next Sun</button></div></label>
    </div>
    <label>Scoring<select id="grWScore" class="gr-mission-select"><option ${w?.format==='Points'?'selected':''}>Points</option><option ${w?.format==='Cumulative net'?'selected':''}>Cumulative net</option><option ${w?.format==='Cumulative gross'?'selected':''}>Cumulative gross</option><option ${w?.format==='Match-play points'?'selected':''}>Match-play points</option><option ${w?.format==='Team points'?'selected':''}>Team points</option></select></label>
    <label>Players<div class="gr-check-grid">${membersOf(p).map(x=>`<label class="gr-check"><input type="checkbox" data-war-member="${E(x.id)}" ${memberIds.includes(x.id)?'checked':''}>${E(memberLabel(x))}</label>`).join('')}</div></label>
    <div class="gr-guest-editor">
      <div class="eyebrow">GUESTS</div>
      <div id="grWGuests" class="gr-guest-rows"></div>
      <div class="gr-guest-add"><input id="grWGuestName" placeholder="Guest name" autocomplete="off"><button class="button secondary" id="grWAddGuest" type="button">Add guest</button></div>
    </div>
    <div class="eyebrow" style="margin-top:12px">ROUNDS</div>
    <p class="muted" style="font-size:var(--fs-data);margin:4px 0 8px">Each round is a Mission. Leave course or date blank to fill it in later. Scheduled rounds also show under Upcoming Missions.</p>
    <div id="grWRounds">${roundRows}</div>
    <button class="button secondary" id="grWAddRound" type="button">Add round</button>
    <label>Notes<textarea id="grWNotes" rows="2">${E(w?cleanNotes(w.notes):'')}</textarea></label>
    <div class="dialog-actions sticky-actions"><button class="button secondary" onclick="grCloseModal()">Cancel</button><button class="button primary" id="grWSave">Save War</button></div>`);
  const drawWarGuests=()=>{
    const list=d.querySelector('#grWGuests');
    if(!list)return;
    list.innerHTML=guests.length?guests.map((g,i)=>`<div class="gr-guest-row"><span class="gr-guest-row-name">${E(g)}</span><button type="button" class="button secondary" data-rm-war-guest="${i}">Remove</button></div>`).join(''):`<div class="muted" style="font-size:var(--fs-data)">No guests on this War yet.</div>`;
  };
  drawWarGuests();
  d.querySelector('#grWAddGuest')?.addEventListener('click',()=>{
    const name=String(d.querySelector('#grWGuestName')?.value||'').trim();
    if(!name||guests.some(g=>g.toLowerCase()===name.toLowerCase()))return;
    guests.push(name);
    if(typeof window.grUpsertGuestPool==='function')window.grUpsertGuestPool(p,name);
    d.querySelector('#grWGuestName').value='';
    drawWarGuests();
  });
  d.querySelector('#grWGuests')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-rm-war-guest]');
    if(!btn)return;
    guests.splice(Number(btn.getAttribute('data-rm-war-guest')),1);
    drawWarGuests();
  });
  d.querySelector('#grWAddRound')?.addEventListener('click',()=>{
    const box=d.querySelector('#grWRounds');
    const i=box.querySelectorAll('[data-war-round]').length;
    box.insertAdjacentHTML('beforeend',warRoundEditorHtml({},i));
  });
  d.querySelector('#grWRounds')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-rm-war-round]');
    if(!btn)return;
    btn.closest('[data-war-round]')?.remove();
  });
  d.querySelectorAll('[data-war-date]').forEach(b=>b.addEventListener('click',()=>{
    const now=new Date();let target=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    if(b.dataset.datePreset==='sat'){const day=target.getDay();const add=((6-day)+7)%7||7;target.setDate(target.getDate()+add)}
    if(b.dataset.datePreset==='sun'){const day=target.getDay();const add=((0-day)+7)%7||7;target.setDate(target.getDate()+add)}
    d.querySelector('#'+b.dataset.warDate).value=isoDate(target.getFullYear(),target.getMonth(),target.getDate());
  }));
  d.querySelector('#grWSave').onclick=()=>{
    const rounds=[...d.querySelectorAll('[data-war-round]')].map(row=>{
      const course=resolveCourseSelection(row.querySelector('[data-war-course]')?.value);
      return {
        id:row.getAttribute('data-war-round')||'',
        title:row.querySelector('[data-war-round-title]')?.value||'',
        date:row.querySelector('[data-war-round-date]')?.value||'',
        teeTime:row.querySelector('[data-war-round-time]')?.value||'',
        locationName:course.locationName||'Course TBD',
        courseId:course.courseId||'',
        format:d.querySelector('#grWScore').value
      };
    });
    const payload={
      id:w?.id,
      title:d.querySelector('#grWTitle').value.trim()||'War',
      date:d.querySelector('#grWStart').value,
      endDate:d.querySelector('#grWEnd').value,
      format:d.querySelector('#grWScore').value,
      notes:d.querySelector('#grWNotes').value,
      participants:[...d.querySelectorAll('[data-war-member]:checked')].map(x=>x.dataset.warMember),
      guests
    };
    const saved=typeof window.grSyncWarSchedule==='function'
      ? window.grSyncWarSchedule(p,payload,rounds)
      : {ok:false,error:'War schedule is unavailable.'};
    if(!saved.ok){alert(saved.error||'Could not save War.');return}
    savePlatoonLocal(p);closeModal();
  };
};
function warRoundEditorHtml(round,i){
  const locked=round?.status==='completed';
  const id=round?.id||'';
  return `<div class="card" data-war-round="${E(id)}" style="margin-top:8px;padding:10px">
    <label>Round name<input data-war-round-title value="${E(round?.title||'')}" placeholder="Round ${i+1}" ${locked?'disabled':''}></label>
    <div class="grid two">
      <label>Date<input data-war-round-date class="gr-datetime gr-date-picker" type="date" value="${E(round?.date||'')}" ${locked?'disabled':''}></label>
      <label>Tee time<input data-war-round-time type="time" value="${E(String(round?.teeTime||'').slice(0,5))}" ${locked?'disabled':''}></label>
    </div>
    <label>Course${courseSelectMarkup(round?.locationName,round?.courseId,'grWCourse'+i).replace('<select ','<select data-war-course ').replace('<option value="__gr_add_course__">＋ Add new course…</option>','')}${locked?'':''}</label>
    ${locked?'<div class="muted" style="font-size:var(--fs-data)">Completed rounds stay locked.</div>':`<button type="button" class="button secondary" data-rm-war-round>Remove round</button>`}
  </div>`;
}

window.grLockMission=id=>{
  const p=loadPlatoonLocal();
  const out=typeof window.grLockMissionForPreview==='function'?window.grLockMissionForPreview(p,id):null;
  if(out&&!out.ok){alert(out.error||'Could not lock Mission.');return}
  if(!out){const m=(p.missions||[]).find(x=>x.id===id);if(!m)return;m.status='ready'}
  savePlatoonLocal(p);
  window.grViewMission(id);
};
window.grStartMission=id=>{
  const p=loadPlatoonLocal();
  const out=typeof window.grStartMissionLive==='function'?window.grStartMissionLive(p,id):null;
  if(out&&!out.ok){alert(out.error||'Could not start Mission.');return}
  savePlatoonLocal(p);
};
window.grReopenMission=id=>{
  if(!confirm('Return this Mission to Draft? Preview lock clears. Official results stay untouched.'))return;
  const p=loadPlatoonLocal();
  const out=typeof window.grReopenMissionDraft==='function'?window.grReopenMissionDraft(p,id):null;
  if(out&&!out.ok){alert(out.error||'Could not reopen Mission.');return}
  savePlatoonLocal(p);
};
window.grViewMission=id=>{
  const p=loadPlatoonLocal(),src=(p.missions||[]).find(x=>x.id===id);if(!src)return;
  const m=typeof window.grReadOnlyMission==='function'?(window.grReadOnlyMission(src)||src):src;
  const pre=previewFor(p,m),phase=phaseOf(m);
  const eyebrow=phase==='completed'?'AFTER ACTION REPORT':phase==='in_progress'?'IN PROGRESS':'PRE-MISSION INTEL';
  const body=phase==='completed'?`<div class="gr-summary gr-after-action">${missionSummaryMarkup(m)}</div>`:previewMarkup(pre);
  const d=modal(`<div class="dialog-head"><div><div class="eyebrow">${eyebrow}</div><h2>${E(m.title||'Mission')}</h2></div><button class="icon-button" onclick="grCloseModal()">✕</button></div><div class="gr-event-banner"><div class="gr-event-course">${E(courseLabel(m.locationName))}</div><div class="gr-event-facts"><span class="gr-event-fact">📅 ${E(fmtDate(m.date))}</span><span class="gr-event-fact">⏱ ${E(fmtTime(m.teeTime))}</span><span class="gr-event-fact">${E(m.format||'')}</span><span class="gr-event-fact">${statusTag(m)}</span></div></div>${body}<div class="dialog-actions sticky-actions"><button class="button secondary" onclick="grCloseModal()">Close</button>${phase==='draft'?`<button class="button primary" onclick="grCloseModal();grLockMission('${E(m.id)}')">Create Preview / Lock</button>`:''}${phase==='ready'?`<button class="button primary" onclick="grCloseModal();grStartMission('${E(m.id)}')">Start Round</button>`:''}${phase!=='completed'?`<button class="button secondary" onclick="grCloseModal();grUploadScores('${E(m.id)}')">Import Scores</button>`:''}<button class="button secondary" data-gr-delete-mission="${E(m.id)}" type="button" style="border-color:rgba(255,110,110,.45);color:#ffaaaa">🗑 Delete</button></div>`);
  const delBtn=d.querySelector('[data-gr-delete-mission]');
  if(delBtn)delBtn.onclick=e=>{e.preventDefault();window.grDeleteMission(m.id,delBtn)};
};
// Prefer official vs hole-by-hole chooser when results.js is loaded; otherwise fall back.
window.grUploadScores=id=>{
  if(typeof window.grOpenResultsChooser==='function')return window.grOpenResultsChooser(id);
  if(typeof openMissionImport==='function')return openMissionImport(id);
  alert('Score import is unavailable.');
};

/** Halve absurd Mission gross/net (160→80) after a bad import. Format edits alone never fix this. */
window.grRepairDoubledMission=async(id,btn)=>{
  const p=loadPlatoonLocal(),m=(p.missions||[]).find(x=>String(x.id)===String(id));
  if(!m)return;
  if(typeof window.grRepairDoubledMissionTotals!=='function'){
    alert('Repair is unavailable — refresh and try again.');
    return;
  }
  if(!confirm(`Fix doubled totals on ${m.title||'this Mission'}?\n\nThis halves gross/net values that look like a bad import (e.g. 160 → 80). Points stay the same. Mis-labeled Best Ball is reset to Stroke play (net).`))return;
  const old=btn?.textContent||'Fix doubled totals';
  if(btn){btn.disabled=true;btn.textContent='Fixing…'}
  try{
    const out=window.grRepairDoubledMissionTotals(m,{fixFormat:true});
    if(!out?.ok){
      alert(out?.error||'Could not repair totals.');
      if(btn){btn.disabled=false;btn.textContent=old}
      return;
    }
    if(typeof window.grAttachScorecardSeeds==='function')window.grAttachScorecardSeeds(m,p);
    savePlatoonLocal(p);
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    if(typeof render==='function')render();else renderGroups();
    if(typeof window.grViewMission==='function')window.grViewMission(m.id);
  }catch(e){
    if(btn){btn.disabled=false;btn.textContent=old}
    alert(`Repair failed: ${e?.message||e}`);
  }
};

window.grDeleteMission=async(id,btn)=>{
  if(platoonPending||platoonBlocked||hasPendingPlatoon())return alert('Finish syncing before deleting a Mission.');
  const p=loadPlatoonLocal(),m=(p.missions||[]).find(x=>x.id===id);if(!m)return;
  if(!confirm(`Delete ${m.title||'this Mission'}?\n\nThis permanently removes the Mission and its Platoon results. Your personal Golf Recon rounds are not deleted.`))return;
  const old=btn?.textContent||'🗑 Delete';
  if(btn){btn.disabled=true;btn.textContent='Deleting…'}
  try{
    if(typeof callPlatoonFunction==='function'){
      const deleteEpoch=++platoonEpoch;
      const out=await callPlatoonFunction({action:'delete_mission',mission_id:id,syncRevision:p.syncRevision});
      if(deleteEpoch!==platoonEpoch)throw new Error('Changes pending. Refresh to verify deletion.');
      if(out?.platoon&&typeof writePlatoonLocal==='function')writePlatoonLocal(out.platoon);
      else{p.missions=(p.missions||[]).filter(x=>x.id!==id);if(typeof writePlatoonLocal==='function')writePlatoonLocal(p);else savePlatoonLocal(p)}
    }else{p.missions=(p.missions||[]).filter(x=>x.id!==id);savePlatoonLocal(p)}
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    if(typeof render==='function')render();else renderGroups();
  }catch(e){
    if(btn){btn.disabled=false;btn.textContent=old}
    alert(`Delete failed: ${e?.message||e}`);
  }
};
window.grRemoveMission=(id)=>window.grDeleteMission(id);

async function submitBlogComposer(form){
  if(blogPhotoBusy){alert('Photo is still attaching — wait a second.');return}
  const p=loadPlatoonLocal();
  const me=currentBlogAuthor(p);
  const body=String(form.querySelector('#grBlogBody')?.value||document.getElementById('grBlogBody')?.value||blogPendingBody||'').trim();
  blogPendingBody=body;
  if(!body&&!blogPendingPhoto){alert('Write something or attach a photo.');return}
  const photo=blogPendingPhoto;
  const id='bp-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  if(photo){
    try{rememberBlogPhoto(p,id,photo)}
    catch(err){alert(err?.message||'Could not save photo.');return}
  }
  const post={
    id,
    authorId:me.id,
    authorName:me.name,
    body,
    tone:blogComposerTone||'trash',
    hasPhoto:!!photo,
    photoId:photo?id:'',
    createdAt:new Date().toISOString(),
    updatedAt:new Date().toISOString(),
    pinned:false,
    reactions:{fire:[],dead:[],salute:[],cap:[]},
    replies:[]
  };
  // Don't use blogPostsSorted here — that hydrates every old photo into memory and can block the save.
  const existing=typeof window.grBlogPostsOf==='function'?window.grBlogPostsOf(p):(p?.hqMeta?.blogPosts||[]);
  const posts=[post,...(existing||[]).filter(x=>x&&x.id!==post.id)];
  blogPendingPhoto=null;
  blogPendingBody='';
  blogPhotoBusy=false;
  closeModal();
  saveBlogPosts(p,posts);
}
if(!document.body.dataset.grPlatoonShellBound){
  document.body.dataset.grPlatoonShellBound='1';
  document.addEventListener('toggle',e=>{
    const det=e.target;
    if(!(det instanceof HTMLDetailsElement))return;
    if(!det.classList.contains('gr-mission-accordion'))return;
    rememberCompletedAccordion(det.getAttribute('data-mission-id'),det.open);
  },true);
  document.addEventListener('click',e=>{
    const repair=e.target.closest('[data-gr-repair-doubled]');
    if(repair){e.preventDefault();e.stopPropagation();window.grRepairDoubledMission(repair.getAttribute('data-gr-repair-doubled'),repair);return}
    const tab=e.target.closest('[data-gr-subnav]');
    if(tab){e.preventDefault();goSubpage(tab.dataset.grSubnav||'home');return}
    if(e.target.closest('[data-platoon-home]')){closeModal();platoonSubpage='home';renderGroups();return}
    if(e.target.closest('[data-cal-prev]')){const c=monthStart();calendarCursor=new Date(c.getFullYear(),c.getMonth()-1,1);renderGroups();return}
    if(e.target.closest('[data-cal-next]')){const c=monthStart();calendarCursor=new Date(c.getFullYear(),c.getMonth()+1,1);renderGroups();return}
    const missionChip=e.target.closest('[data-mission]');
    if(missionChip&&window.grViewMission){e.preventDefault();e.stopPropagation();window.grViewMission(missionChip.dataset.mission);return}
    const calDay=e.target.closest('[data-cal-iso]');
    if(calDay&&window.grOpenMissionEditor){e.preventDefault();window.grOpenMissionEditor('','',{date:calDay.dataset.calIso});return}

    if(e.target.closest('[data-blog-open-composer]')){e.preventDefault();openBlogComposer();return}
    if(e.target.closest('[data-blog-composer-close]')){e.preventDefault();closeModal();return}
    const toneBtn=e.target.closest('[data-blog-tone]');
    if(toneBtn){
      blogComposerTone=toneBtn.getAttribute('data-blog-tone')||'trash';
      if(blogComposerOpen)refreshBlogComposerDialog();
      else renderGroups();
      return;
    }
    const promptBtn=e.target.closest('[data-blog-prompt]');
    if(promptBtn){
      const ta=document.getElementById('grBlogBody');
      const text=promptBtn.getAttribute('data-blog-prompt')||'';
      blogPendingBody=text;
      if(ta){ta.value=text;ta.focus()}
      return;
    }
    if(e.target.closest('[data-blog-clear-photo]')){
      blogPendingPhoto=null;blogPhotoBusy=false;
      if(blogComposerOpen)refreshBlogComposerDialog();
      else renderGroups();
      return;
    }
    const replyToggle=e.target.closest('[data-blog-reply-toggle]');
    if(replyToggle){
      const id=replyToggle.getAttribute('data-blog-reply-toggle')||'';
      blogReplyOpenId=blogReplyOpenId===id?'':id;
      renderGroups();
      if(blogReplyOpenId)queueMicrotask(()=>document.querySelector(`[data-blog-reply-form="${blogReplyOpenId}"] input`)?.focus());
      return;
    }
    const replyCancel=e.target.closest('[data-blog-reply-cancel]');
    if(replyCancel){blogReplyOpenId='';renderGroups();return}
    const openPhoto=e.target.closest('[data-blog-open-photo]');
    if(openPhoto){
      const p=loadPlatoonLocal();
      const post=blogPostsSorted(p).find(x=>String(x.id)===String(openPhoto.getAttribute('data-blog-open-photo')));
      const src=post?blogPhotoOf(p,post):'';
      if(!src)return;
      const box=ensureBlogLightbox();
      const img=box.querySelector('img');
      if(img)img.src=src;
      try{box.showModal()}catch{}
      return;
    }
    const reactBtn=e.target.closest('[data-blog-react]');
    if(reactBtn){
      const p=loadPlatoonLocal();
      const me=currentBlogAuthor(p);
      const postId=reactBtn.getAttribute('data-blog-post');
      const key=reactBtn.getAttribute('data-blog-react');
      const posts=blogPostsSorted(p);
      const post=posts.find(x=>String(x.id)===String(postId));
      if(!post||!key)return;
      post.reactions=post.reactions||{fire:[],dead:[],salute:[],cap:[]};
      const arr=Array.isArray(post.reactions[key])?post.reactions[key]:[];
      post.reactions[key]=arr.some(id=>String(id)===String(me.id))
        ?arr.filter(id=>String(id)!==String(me.id))
        :[...arr,me.id];
      post.updatedAt=new Date().toISOString();
      saveBlogPosts(p,posts);
      return;
    }
    const pinBtn=e.target.closest('[data-blog-pin]');
    if(pinBtn){
      const p=loadPlatoonLocal();
      if(!canModerateBlog(p))return;
      const posts=blogPostsSorted(p);
      const post=posts.find(x=>String(x.id)===String(pinBtn.getAttribute('data-blog-pin')));
      if(!post)return;
      post.pinned=!post.pinned;
      post.updatedAt=new Date().toISOString();
      saveBlogPosts(p,posts);
      return;
    }
    const delBtn=e.target.closest('[data-blog-delete]');
    if(delBtn){
      const p=loadPlatoonLocal();
      const postId=delBtn.getAttribute('data-blog-delete');
      const posts=blogPostsSorted(p);
      const post=posts.find(x=>String(x.id)===String(postId));
      if(!post||!canModerateBlog(p,post))return;
      if(!confirm('Delete this locker post?'))return;
      const next=posts.filter(x=>String(x.id)!==String(postId));
      const map=readBlogPhotosSide(p);
      if(post.photoId)delete map[post.photoId];
      delete map[post.id];
      writeBlogPhotosSide(p,map);
      saveBlogPosts(p,next);
      return;
    }
  });
  document.addEventListener('submit',e=>{
    if(e.target&&e.target.id==='grBlogComposer'){
      e.preventDefault();
      submitBlogComposer(e.target);
      return;
    }
    const replyForm=e.target.closest('[data-blog-reply-form]');
    if(!replyForm)return;
    e.preventDefault();
    const p=loadPlatoonLocal();
    const me=currentBlogAuthor(p);
    const postId=replyForm.getAttribute('data-blog-reply-form');
    const input=replyForm.querySelector('input[name="reply"]');
    const body=String(input?.value||'').trim();
    if(!body)return;
    const posts=blogPostsSorted(p);
    const post=posts.find(x=>String(x.id)===String(postId));
    if(!post)return;
    post.replies=Array.isArray(post.replies)?post.replies:[];
    post.replies.push({
      id:'br-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),
      authorId:me.id,
      authorName:me.name,
      body:body.slice(0,400),
      createdAt:new Date().toISOString()
    });
    post.updatedAt=new Date().toISOString();
    blogReplyOpenId='';
    saveBlogPosts(p,posts);
  });
  document.addEventListener('input',e=>{
    if(e.target&&e.target.id==='grBlogBody')blogPendingBody=String(e.target.value||'');
  });
  const attachLockerPhoto=async(file)=>{
    if(!file||blogPhotoBusy)return;
    const ta=document.getElementById('grBlogBody');
    if(ta)blogPendingBody=String(ta.value||'');
    const attachId=Date.now();
    blogPhotoBusy=attachId;
    blogPendingPhoto=null;
    // Snapshot bytes immediately — iOS can invalidate the live File after UI re-render.
    let snapshot=file;
    try{
      const buf=await file.arrayBuffer();
      snapshot=new File([buf],file.name||'photo.jpg',{type:file.type||'application/octet-stream',lastModified:file.lastModified||Date.now()});
    }catch{/* keep original File */}
    if(blogComposerOpen)refreshBlogComposerDialog();
    else renderGroups();
    try{
      // Warm HEIC converters while we start decode (iPhone Photos often sends HEIC).
      try{loadHeicTo()}catch{}
      try{loadHeic2Any()}catch{}
      const dataUrl=await compressImageFile(snapshot,{max:720,quality:.55});
      if(!dataUrl||!String(dataUrl).startsWith('data:'))throw new Error('Photo decode failed.');
      if(blogPhotoBusy!==attachId)return; // a newer attach started
      blogPendingPhoto=dataUrl;
    }catch(err){
      if(blogPhotoBusy===attachId)blogPendingPhoto=null;
      alert(err?.message||'Could not read that photo.');
    }finally{
      if(blogPhotoBusy===attachId)blogPhotoBusy=false;
      if(blogComposerOpen)refreshBlogComposerDialog();
      else renderGroups();
    }
  };
  const onLockerPhotoPick=e=>{
    if(!e.target||e.target.id!=='grBlogPhoto')return;
    const f=e.target.files&&e.target.files[0];
    // Reset so picking the same photo again still fires.
    try{e.target.value=''}catch{}
    if(!f)return;
    attachLockerPhoto(f);
  };
  document.addEventListener('change',onLockerPhotoPick);
  // iOS Safari sometimes surfaces the pick on input instead of change.
  document.addEventListener('input',onLockerPhotoPick);
}

/* App-wide: date/time open native picker; block keyboard typing (no readonly — that breaks pickers) */
(function installPickerOnlyDates(){
  if(document.documentElement.dataset.grPickerOnly)return;
  document.documentElement.dataset.grPickerOnly='1';
  const isDT=el=>el&&el.matches?.('input[type="date"],input[type="time"]');
  const harden=el=>{
    if(!isDT(el)||el.dataset.grPickerBound)return;
    el.dataset.grPickerBound='1';
    el.removeAttribute('readonly');
    el.setAttribute('inputmode','none');
    el.setAttribute('autocomplete','off');
    el.classList.add(el.type==='time'?'gr-time-picker':'gr-date-picker');
  };
  const openPicker=el=>{
    harden(el);
    try{if(typeof el.showPicker==='function')el.showPicker()}catch{}
  };
  document.addEventListener('click',e=>{if(isDT(e.target))openPicker(e.target)},true);
  document.addEventListener('focusin',e=>{if(isDT(e.target)){harden(e.target);try{e.target.showPicker?.()}catch{}}},true);
  document.addEventListener('keydown',e=>{
    if(!isDT(e.target))return;
    if(e.key==='Tab'||e.key==='Escape')return;
    e.preventDefault();
    if(e.key==='Enter'||e.key===' '||e.key==='ArrowDown')openPicker(e.target);
  },true);
  document.addEventListener('beforeinput',e=>{if(isDT(e.target))e.preventDefault()},true);
  const scan=root=>{(root||document).querySelectorAll?.('input[type="date"],input[type="time"]').forEach(harden)};
  scan(document);
  new MutationObserver(muts=>{
    for(const m of muts){
      if(m.type==='childList')m.addedNodes.forEach(n=>{if(n.nodeType===1){harden(n);scan(n)}});
      if(m.type==='attributes'&&isDT(m.target))harden(m.target);
    }
  }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['type']});
})();

try{groupsView=groupsV15}catch{window.groupsView=groupsV15}
window.grGroupsView=groupsV15;
try{
  const p=typeof loadPlatoonLocal==='function'?loadPlatoonLocal():null;
  if(p&&typeof window.grClaimAndPersistMissionRounds==='function'){
    Promise.resolve(window.grClaimAndPersistMissionRounds(p)).then(claim=>{
      if(claim?.claimed&&typeof state!=='undefined'&&state.view==='rounds'&&typeof render==='function')render();
    }).catch(e=>console.warn('Mission → Rounds claim failed',e));
  }else if(p&&typeof window.grClaimMissionScorecardsIntoPersonalDb==='function'){
    const claim=window.grClaimMissionScorecardsIntoPersonalDb(p);
    if(claim?.claimed&&typeof savePlatoonLocal==='function')savePlatoonLocal(p,false);
  }
}catch{}
const refresh=()=>{try{if(typeof state!=='undefined'&&state.view==='groups'&&typeof render==='function')render()}catch{}};
setTimeout(refresh,0);
})();
