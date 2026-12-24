(()=>{
'use strict';

/**
 * Phase 2 — authoritative Mission data processing.
 * Rendering stays in platoon-recap-shared.js (Phase 1).
 * Official saved Mission results always take precedence over derived data.
 */

const finite=v=>typeof window.grFinite==='function'?window.grFinite(v):(v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v)));
const cleanCourse=v=>typeof window.grCleanCourseName==='function'?window.grCleanCourseName(v):(String(v||'').trim()||'Course TBD');
const canon=(p,raw)=>typeof window.grCanonicalMember==='function'?window.grCanonicalMember(p,raw):null;
const clone=v=>{try{return JSON.parse(JSON.stringify(v))}catch{return null}};

function uid(prefix){
  return `${prefix||'mission'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
}

function findMission(p,id){
  return (p?.missions||[]).find(m=>String(m.id)===String(id))||null;
}

function cleanHoles(holes){
  const map=new Map();
  for(const h of (Array.isArray(holes)?holes:[])){
    const hole=Number(h?.hole);
    if(!Number.isInteger(hole)||hole<1||hole>18)continue;
    const row={
      hole,
      par:finite(h?.par)?Number(h.par):null,
      score:finite(h?.score)?Number(h.score):null
    };
    if(finite(h?.net))row.net=Number(h.net);
    // Preserve richer scorecard fields when present (personal merge / later OCR).
    for(const key of ['putts','fairway_hit','gir','chips','sand','penalties','fairway_direction','gir_direction','first_putt_distance_ft']){
      if(h?.[key]!=null&&h[key]!=='')row[key]=h[key];
    }
    map.set(hole,row);
  }
  return [...map.values()].sort((a,b)=>a.hole-b.hole);
}
/** Prefer an explicit net; fall back to hole nets or gross − tournament handicap when those are present. */
function resolveOfficialNet(r,holes=[]){
  if(finite(r?.net))return Number(r.net);
  if(finite(r?.net_score))return Number(r.net_score);
  if(finite(r?.scorecard_seed?.net))return Number(r.scorecard_seed.net);
  const list=Array.isArray(holes)?holes:[];
  const withNet=list.filter(h=>finite(h?.net));
  if(withNet.length>=9){
    const scored=list.filter(h=>finite(h?.score));
    if(!scored.length||withNet.length>=scored.length){
      return withNet.reduce((s,h)=>s+Number(h.net),0);
    }
  }
  const gross=finite(r?.gross)?Number(r.gross):(finite(r?.gross_score)?Number(r.gross_score):null);
  const hcp=finite(r?.handicap)?Number(r.handicap)
    :(finite(r?.course_handicap)?Number(r.course_handicap)
    :(finite(r?.t_hcp)?Number(r.t_hcp):null));
  if(gross!=null&&hcp!=null)return Math.round(gross-hcp);
  return null;
}

/** Union holes by number; keep existing non-empty values, fill blanks from incoming. */
function mergeHolesRich(existing,incoming){
  const map=new Map();
  for(const h of cleanHoles(existing))map.set(h.hole,{...h});
  for(const h of cleanHoles(incoming)){
    const prev=map.get(h.hole)||{hole:h.hole};
    const next={...prev};
    for(const [k,v] of Object.entries(h)){
      if(k==='hole')continue;
      if(v==null||v==='')continue;
      if(next[k]==null||next[k]==='')next[k]=v;
    }
    map.set(h.hole,next);
  }
  return [...map.values()].sort((a,b)=>a.hole-b.hole);
}

function resultMatchKey(r,p){
  const member=r?.hole_detail_canonical_id
    ? (p?.members||[]).find(m=>String(m.id)===String(r.hole_detail_canonical_id))
    : canon(p,r?.player_name);
  if(member?.id)return `id:${member.id}`;
  return `name:${String(r?.player_name||'').trim().toLowerCase()}`;
}

/** Normalize one official result row. Never invents missing scores. */
function normalizeOfficialResultRow(r){
  const holes=Array.isArray(r?.holes)?cleanHoles(r.holes):[];
  let eagleCount=finite(r?.eagle_count)?Number(r.eagle_count):null;
  // Prefer explicit eagle_count; otherwise derive from hole scores when available.
  if(eagleCount==null&&holes.length){
    const derived=holes.filter(h=>finite(h.par)&&finite(h.score)&&h.score<=h.par-2).length;
    if(derived>0)eagleCount=derived;
  }
  const handicap=finite(r?.handicap)?Number(r.handicap)
    :(finite(r?.course_handicap)?Number(r.course_handicap)
    :(finite(r?.t_hcp)?Number(r.t_hcp):null));
  const gross=finite(r?.gross)?Number(r.gross):(finite(r?.gross_score)?Number(r.gross_score):null);
  const row={
    player_name:String(r?.player_name||'').trim()||'Player',
    handicap,
    gross,
    net:resolveOfficialNet({...r,gross,handicap},holes),
    finish_position:finite(r?.finish_position)?Number(r.finish_position):null,
    raw_points:finite(r?.raw_points)?Number(r.raw_points):null,
    eagle_count:eagleCount
  };
  // Preserve supplemental hole detail if already attached to an official row.
  if(holes.length)row.holes=holes;
  if(r?.hole_detail_saved_at)row.hole_detail_saved_at=r.hole_detail_saved_at;
  if(r?.hole_detail_source_name)row.hole_detail_source_name=r.hole_detail_source_name;
  if(r?.hole_detail_canonical_id)row.hole_detail_canonical_id=r.hole_detail_canonical_id;
  if(r?.scorecard_seed&&typeof r.scorecard_seed==='object')row.scorecard_seed=clone(r.scorecard_seed);
  if(r?.personal_round_id)row.personal_round_id=r.personal_round_id;
  return row;
}

function normalizeOfficialResults(rows){
  return (Array.isArray(rows)?rows:[]).map(normalizeOfficialResultRow);
}

/** Prefer the richer of two official rows when the same player appears twice. */
function preferOfficialResultRow(a,b){
  if(!a)return b;if(!b)return a;
  const pts=(r)=>Number.isFinite(Number(r?.raw_points))?Number(r.raw_points):-Infinity;
  const fin=(r)=>Number.isFinite(Number(r?.finish_position))?Number(r.finish_position):999;
  const holes=(r)=>Array.isArray(r?.holes)?r.holes.length:0;
  if(pts(b)!==pts(a))return pts(b)>pts(a)?b:a;
  if(fin(b)!==fin(a))return fin(b)<fin(a)?b:a;
  if(holes(b)!==holes(a))return holes(b)>holes(a)?b:a;
  return a;
}

/**
 * One official row per roster seat (or guest name). Prevents a single Mission
 * from counting twice in My Time Points when OCR/match created duplicate rows.
 */
function dedupeOfficialResults(rows,p=null){
  const list=normalizeOfficialResults(rows);
  const map=new Map();
  for(const r of list){
    const key=resultMatchKey(r,p);
    map.set(key,preferOfficialResultRow(map.get(key),r));
  }
  return [...map.values()];
}

// Compatibility fingerprint for untagged historical records only.
function computeOutingKey(date,results){
  const fp=resultsFingerprint(results||[]);
  if(!date||!fp)return '';
  return `${String(date)}|${fp}`;
}
function outingKeyOf(m){
  if(!m||m.type==='war')return '';
  if(m.outing_key)return String(m.outing_key);
  const tagged=String(m.notes||'').match(/\[\[GR_OUTING:([^\]]+)\]\]/);
  if(tagged?.[1])return tagged[1];
  return computeOutingKey(m.date,m.results||[]);
}
function scopeOf(m){
  return JSON.stringify([m.date,String(m.courseId||m.locationName||'').trim().toLowerCase(),
    String(m.teeTime||'').slice(0,5),warIdFromNotes(m.notes)]);
}
function groupKey(m){
  const key=outingKeyOf(m);
  if(!key||key.startsWith('v2:'))return key;
  return JSON.stringify([scopeOf(m),key]);
}
function newOutingKey(id){return 'v2:'+encodeURIComponent(String(id))}
function stampOutingKey(m){
  if(!m||m.type==='war')return m;
  const key=outingKeyOf(m);
  if(!key)return m;
  m.outing_key=key;
  m.notes=writeTag(String(m.notes||''),'GR_OUTING',key);
  // Drop legacy twin tags — outing identity replaces them.
  m.notes=String(m.notes||'').replace(/\n?\[\[GR_CUP_DUP:[^\]]*\]\]/g,'').trim();
  delete m.cup_duplicate;
  return m;
}
function syncLeaguePointsNotes(m){
  if(!m||m.type==='war')return m;
  if(m.league_points===false)m.notes=writeTag(String(m.notes||''),'GR_LEAGUE','0');
  else{
    m.league_points=true;
    m.notes=writeTag(String(m.notes||''),'GR_LEAGUE','1');
  }
  return m;
}
function hydrateMissionControlFields(m){
  if(m&&m.type!=='war'&&resultsOnly(m)&&!String(m.notes||'').includes('[[GR_RESULTS_ONLY]]'))m.notes=(m.notes||'')+'\n[[GR_RESULTS_ONLY]]';
  if(!m||m.type==='war')return m;
  if(/\[\[GR_LEAGUE:0\]\]/.test(String(m.notes||'')))m.league_points=false;
  else if(m.league_points==null)m.league_points=true;
  const key=outingKeyOf(m);
  if(key)m.outing_key=key;
  return m;
}
function isCupDuplicateMission(m){
  // Legacy only — normalizePlatoonMissions removes twins; keep for old snapshots mid-sync.
  return !!(m&&m.type!=='war'&&(/\[\[GR_CUP_DUP:/.test(String(m.notes||''))||m.cup_duplicate===true));
}

/** Fold photos / guests / richer results from a twin into the keeper Mission. */
function mergeMissionTwinIntoKeeper(keeper,twin){
  if(!keeper||!twin)return keeper;
  const keepPhotos=Array.isArray(keeper.photos)?keeper.photos.slice():[];
  for(const ph of (Array.isArray(twin.photos)?twin.photos:[])){
    if(!ph?.dataUrl)continue;
    if(keepPhotos.some(x=>x&&x.dataUrl===ph.dataUrl))continue;
    if(keepPhotos.length>=3)break;
    keepPhotos.push(ph);
  }
  keeper.photos=keepPhotos;
  const keepGuests=new Set([...(Array.isArray(keeper.guests)?keeper.guests:[]),...(Array.isArray(twin.guests)?twin.guests:[])]
    .map(g=>String(g||'').trim()).filter(Boolean));
  if(keepGuests.size)keeper.guests=[...keepGuests];
  if(!String(keeper.recap_note||'').trim()&&String(twin.recap_note||'').trim())keeper.recap_note=twin.recap_note;
  if((!Array.isArray(keeper.results)||!keeper.results.length)&&Array.isArray(twin.results)&&twin.results.length){
    keeper.results=dedupeOfficialResults(twin.results);
  }
  if(twin.league_points===false)keeper.league_points=false;
  return keeper;
}

/**
 * Single write invariant for the Platoon Mission list:
 * - one official result row per member
 * - one Mission per outing_key
 * - league_points + outing_key stamped into notes for server round-trip
 */
function normalizePlatoonMissions(p){
  if(!p||typeof p!=='object')return {ok:false,error:'No platoon',changed:false};
  p.missions=Array.isArray(p.missions)?p.missions.filter(m=>m&&typeof m==='object'):[];
  let repairedRows=0;
  let removedDupes=0;
  const missionNotes=[];
  const removeIds=new Set();
  const keepers=new Map();

  for(const m of p.missions){
    hydrateMissionControlFields(m);
    if(m.type==='war'||m.status!=='completed'){
      if(m.type!=='war')syncLeaguePointsNotes(m);
      continue;
    }
    const beforeCount=Array.isArray(m.results)?m.results.length:0;
    m.results=dedupeOfficialResults(m.results||[],p);
    if(m.results.length!==beforeCount)repairedRows+=Math.max(0,beforeCount-m.results.length);
    stampOutingKey(m);
    syncLeaguePointsNotes(m);
    const key=groupKey(m);
    if(!key){
      missionNotes.push({id:m.id,title:m.title,date:m.date,cup:countsForLeaguePoints(m),role:'keeper',note:'no-outing-key'});
      continue;
    }
    if(!keepers.has(key)){
      keepers.set(key,m);
      missionNotes.push({id:m.id,title:m.title||'Mission',date:m.date,course:m.locationName||'',cup:countsForLeaguePoints(m),role:'keeper',outing_key:key});
      continue;
    }
    const keeper=keepers.get(key);
    mergeMissionTwinIntoKeeper(keeper,m);
    stampOutingKey(keeper);
    syncLeaguePointsNotes(keeper);
    removeIds.add(m.id);
    missionNotes.push({id:m.id,title:m.title||'Mission',date:m.date,role:'removed',keeps:keeper.id,outing_key:key});
  }

  if(removeIds.size){
    const beforeLen=p.missions.length;
    p.missions=p.missions.filter(m=>!removeIds.has(m.id));
    removedDupes=Math.max(0,beforeLen-p.missions.length);
  }
  return {
    ok:true,
    changed:repairedRows>0||removedDupes>0,
    repairedRows,
    removedDupes,
    excludedDupes:removedDupes,
    missions:missionNotes,
    platoon:p
  };
}

/** Cup missions keyed by outing_key — never credit the same outing twice. */
function uniqueCupMissions(p){
  const complete=(p?.missions||[])
    .filter(m=>m&&m.type!=='war'&&m.status==='completed'&&countsForLeaguePoints(m)&&!isCupDuplicateMission(m))
    .slice()
    .sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||String(a.id||'').localeCompare(String(b.id||'')));
  const seen=new Set();
  const out=[];
  for(const m of complete){
    const key=groupKey(m);
    if(key){
      if(seen.has(key))continue;
      seen.add(key);
    }
    out.push(m);
  }
  return out;
}

/**
 * Normalize Mission list, then report My Time Points before/after.
 * Prefer calling normalizePlatoonMissions on write; this remains the sync/load healer.
 */
function auditAndRepairMyTimeCup(p){
  if(!p||typeof p!=='object')return {ok:false,error:'No platoon'};
  const before=myTimePointsStandings(p);
  const norm=normalizePlatoonMissions(p);
  const after=myTimePointsStandings(p);
  const pack=rows=>(rows||[]).map(r=>({
    id:r.id,name:r.name,played:Number(r.played||0),totalPoints:Number(r.totalPoints||0),avg:Number(r.points||0)
  }));
  const beforeMap=new Map(pack(before.rows).map(r=>[r.id,r]));
  const deltas=pack(after.rows).map(r=>{
    const prev=beforeMap.get(r.id)||{played:0,totalPoints:0,avg:0};
    return {...r,playedDelta:r.played-prev.played,pointsDelta:r.totalPoints-prev.totalPoints};
  });
  const changed=!!norm.changed||deltas.some(d=>d.playedDelta||d.pointsDelta);
  return {
    ok:true,
    changed,
    repairedRows:norm.repairedRows||0,
    excludedDupes:norm.excludedDupes||0,
    removedDupes:norm.removedDupes||0,
    restoredKeepers:0,
    cupRounds:after.cupRounds,
    complete:after.complete,
    missions:norm.missions||[],
    players:deltas,
    before:pack(before.rows),
    after:pack(after.rows),
    platoon:p
  };
}

/**
 * Prepare + validate Mission create/edit payload.
 * Preserves existing id, status, results, and war linkage notes composition is left to caller when using composeNotes.
 */
function prepareMissionDraft(input,opts={}){
  const existing=opts.existing||null;
  const title=String(input?.title||'').trim()||(existing?.title||'Mission');
  const date=String(input?.date||'').trim();
  const allowShell=!!opts.allowShell;
  if(!date&&!allowShell)return {ok:false,error:'Choose a Mission date.'};
  const rawCourse=String(input?.locationName||'').trim();
  const locationName=cleanCourse(rawCourse||existing?.locationName||(allowShell?'Course TBD':''));
  if(!allowShell&&(!locationName||locationName==='Course TBD'&&!rawCourse&&!existing?.locationName)){
    return {ok:false,error:'Choose a course or enter a location.'};
  }
  const participants=Array.isArray(input?.participants)?[...new Set(input.participants.map(String))]:(existing?.participants||[]);
  const mission={
    id:existing?.id||input?.id||uid('mission'),
    date,
    teeTime:String(input?.teeTime||existing?.teeTime||'').slice(0,5),
    type:input?.type||existing?.type||'battle',
    courseId:input?.courseId!=null?String(input.courseId): (existing?.courseId||''),
    locationName,
    title,
    format:String(input?.format||existing?.format||'').trim(),
    notes:input?.notes!=null?String(input.notes):String(existing?.notes||''),
    participants,
    status:existing?.status||input?.status||'planned',
    // Official results are never dropped or recalculated by create/edit.
    results:Array.isArray(existing?.results)?clone(existing.results):(Array.isArray(input?.results)?normalizeOfficialResults(input.results):[])
  };
  if(existing?.recap_note!=null)mission.recap_note=existing.recap_note;
  if(input?.recap_note!=null)mission.recap_note=String(input.recap_note);
  if(Array.isArray(existing?.guests))mission.guests=clone(existing.guests);
  if(Array.isArray(input?.guests))mission.guests=input.guests.map(g=>String(g||'').trim()).filter(Boolean);
  else if(!Array.isArray(mission.guests)){
    // Recover guests embedded in notes when the array field was never set.
    const hit=String(mission.notes||'').match(/\[\[GR_GUESTS:([\s\S]*?)\]\]/);
    if(hit){
      try{mission.guests=(JSON.parse(hit[1])||[]).map(g=>String(g||'').trim()).filter(Boolean)}catch{mission.guests=[]}
    }else mission.guests=[];
  }
  const cleanPhotos=arr=>(Array.isArray(arr)?arr:[]).filter(x=>x&&x.dataUrl).slice(0,3);
  if(Array.isArray(existing?.photos))mission.photos=cleanPhotos(existing.photos);
  if(Array.isArray(input?.photos))mission.photos=cleanPhotos(input.photos);
  else if(!Array.isArray(mission.photos))mission.photos=cleanPhotos(existing?.photos);
  // league_points: true/undefined = count toward My Time ⛳; false = exclude
  if(input?.league_points!=null)mission.league_points=!!input.league_points;
  else if(existing?.league_points!=null)mission.league_points=!!existing.league_points;
  else if(/\[\[GR_LEAGUE:0\]\]/.test(String(mission.notes||'')))mission.league_points=false;
  else mission.league_points=true;
  syncLeaguePointsNotes(mission);
  if(mission.status==='completed'&&Array.isArray(mission.results)&&mission.results.length)stampOutingKey(mission);
  return {ok:true,mission};
}

/** Whether a completed Mission feeds the My Time ⛳ Points cup. Default include. */
function countsForLeaguePoints(m){
  if(!m||m.type==='war'||m.status!=='completed')return false;
  if(/\[\[GR_LEAGUE:0\]\]/.test(String(m.notes||'')))return false;
  return m.league_points!==false;
}

/** Upsert mission into platoon snapshot without changing other missions' ids. */
function upsertMission(p,mission){
  if(!p||!mission?.id)return {ok:false,error:'Mission payload missing.'};
  p.missions=Array.isArray(p.missions)?p.missions:[];
  const previous=p.missions.find(m=>String(m.id)===String(mission.id));
  if(previous&&outingKeyOf(previous))mission.outing_key=outingKeyOf(previous);
  hydrateMissionControlFields(mission);
  if(mission.status==='completed'&&Array.isArray(mission.results)&&mission.results.length){
    mission.results=dedupeOfficialResults(mission.results,p);
    stampOutingKey(mission);
  }
  syncLeaguePointsNotes(mission);
  // Same outing_key → update the keeper instead of inserting a twin.
  const outing=groupKey(mission);
  if(!previous && outing && !outing.startsWith('v2:') && mission.status==='completed'){
    const possible=p.missions.filter(m=>m.type!=='war'&&m.status==='completed'&&scopeOf(m)===scopeOf(mission));
    if(possible.length && (possible.length!==1 || groupKey(possible[0])!==outing)){
      return {ok:false,needsReview:true,error:'Select the existing Mission or confirm a separate outing.'};
    }
  }
  if(outing){
    const twinIdx=p.missions.findIndex(m=>m&&String(m.id)!==String(mission.id)&&groupKey(m)===outing);
    if(twinIdx>=0){
      const keeper=p.missions[twinIdx];
      mergeMissionTwinIntoKeeper(keeper,mission);
      if(mission.title)keeper.title=mission.title;
      if(mission.teeTime!=null)keeper.teeTime=mission.teeTime;
      if(mission.courseId!=null)keeper.courseId=mission.courseId;
      if(mission.locationName)keeper.locationName=mission.locationName;
      if(mission.format!=null)keeper.format=mission.format;
      if(Array.isArray(mission.results)&&mission.results.length)keeper.results=dedupeOfficialResults(mission.results,p);
      if(mission.league_points!=null)keeper.league_points=!!mission.league_points;
      if(Array.isArray(mission.photos))keeper.photos=mission.photos;
      if(Array.isArray(mission.guests))keeper.guests=mission.guests;
      if(mission.recap_note!=null)keeper.recap_note=mission.recap_note;
      stampOutingKey(keeper);
      syncLeaguePointsNotes(keeper);
      normalizePlatoonMissions(p);
      return {ok:true,mission:findMission(p,keeper.id)||keeper,mergedOuting:true};
    }
  }
  const idx=p.missions.findIndex(m=>String(m.id)===String(mission.id));
  if(idx>=0){
    const prev=p.missions[idx];
    // Keep official results unless the caller explicitly provided a results array on mission.
    const next={...prev,...mission};
    if(!Array.isArray(mission.results))next.results=Array.isArray(prev.results)?prev.results:[];
    p.missions[idx]=next;
  }else{
    p.missions.push(mission);
  }
  normalizePlatoonMissions(p);
  return {ok:true,mission:findMission(p,mission.id)};
}

/**
 * Set official Mission results. This is the only path that replaces standings inputs.
 * Does not recompute finish/points from holes.
 * Preserves previously attached hole detail when the same player is still present.
 */
function setOfficialResults(mission,rows,{markCompleted=true,platoon=null}={}){
  if(!mission)return {ok:false,error:'Mission not found.'};
  const prev=Array.isArray(mission.results)?mission.results:[];
  const prevByKey=new Map(prev.map(r=>[resultMatchKey(r,platoon),r]));
  const normalized=dedupeOfficialResults(rows,platoon).map(row=>{
    const prior=prevByKey.get(resultMatchKey(row,platoon));
    if(!prior)return row;
    if(Array.isArray(prior.holes)&&prior.holes.length){
      row.holes=mergeHolesRich(prior.holes,row.holes||[]);
      if(prior.hole_detail_saved_at)row.hole_detail_saved_at=prior.hole_detail_saved_at;
      if(prior.hole_detail_source_name)row.hole_detail_source_name=prior.hole_detail_source_name;
      if(prior.hole_detail_canonical_id)row.hole_detail_canonical_id=prior.hole_detail_canonical_id;
    }
    if(prior.scorecard_seed&&typeof prior.scorecard_seed==='object')row.scorecard_seed=clone(prior.scorecard_seed);
    if(prior.personal_round_id)row.personal_round_id=prior.personal_round_id;
    return row;
  });
  mission.results=dedupeOfficialResults(normalized,platoon);
  if(!mission.outing_key && !prev.length && mission.id && !String(mission.notes||'').includes('[[GR_OUTING:')){
    mission.outing_key=newOutingKey(mission.id);
  }
  if(markCompleted)mission.status='completed';
  stampOutingKey(mission);
  syncLeaguePointsNotes(mission);
  return {ok:true,mission,results:mission.results};
}

/** Snapshot official results for hole-detail merge (deep clone). */
function lockOfficialResults(mission){
  return clone(Array.isArray(mission?.results)?mission.results:[])||[];
}

/**
 * Attach hole-by-hole detail onto locked official rows.
 * Never changes gross, net, finish_position, or raw_points.
 */
function guestNameKey(name){
  return String(name||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
/** Official row for a guest already on this Mission. Members are never treated as guests. */
function findOfficialGuestRow(locked,guestName,p,aliases=[]){
  const keys=new Set([guestName,...(Array.isArray(aliases)?aliases:[])].map(guestNameKey).filter(Boolean));
  if(!keys.size)return null;
  return (locked||[]).find(r=>{
    if(canon(p,r?.player_name)?.id)return false;
    return keys.has(guestNameKey(r?.player_name));
  })||null;
}
function mergeHoleDetailsOntoOfficial(lockedResults,groups,p){
  const locked=Array.isArray(lockedResults)?lockedResults:[];
  let saved=0;
  for(const g of (groups||[])){
    const holes=cleanHoles(g?.holes);if(!holes.length)continue;
    const member=g?.member;
    const guestName=String(g?.guestName||'').trim();
    const target=member?.id
      ? locked.find(r=>canon(p,r.player_name)?.id===member.id)
      : findOfficialGuestRow(locked,guestName,p,g?.aliases);
    if(!target)continue;
    if(member?.id){
      for(const other of locked){
        if(other!==target&&other.hole_detail_canonical_id===member.id){
          delete other.holes;
          delete other.hole_detail_saved_at;
          delete other.hole_detail_source_name;
          delete other.hole_detail_canonical_id;
        }
      }
    }
    // Official scoring fields stay as they were on the locked snapshot.
    const gross=target.gross,net=target.net,finish=target.finish_position,pts=target.raw_points,eagles=target.eagle_count,name=target.player_name;
    target.holes=mergeHolesRich(target.holes||[],holes);
    target.hole_detail_saved_at=new Date().toISOString();
    target.hole_detail_source_name=[...new Set((g.raw||[]).filter(Boolean))].join(' + ');
    if(member?.id)target.hole_detail_canonical_id=member.id;
    else delete target.hole_detail_canonical_id;
    target.player_name=name;
    target.gross=gross;
    target.net=net;
    target.finish_position=finish;
    target.raw_points=pts;
    target.eagle_count=eagles;
    saved++;
  }
  return {ok:saved>0,saved,results:locked};
}

/** Personal Round identity = member + outing (never Mission UUID). */
function missionRoundFingerprint(mission,memberId,gross){
  const outing=outingKeyOf(mission)||computeOutingKey(mission?.date,mission?.results||[])
    ||[String(mission?.date||''),String(mission?.locationName||'').trim().toLowerCase(),gross??''].join('|');
  return `${String(memberId||'')}|${outing}`;
}

/** True when a leaderboard-only gross looks like a doubled / nonsense 18-hole total. */
function missionResultLooksAbsurd(r){
  if(!r)return false;
  const holes=cleanHoles(r.holes||[]);
  if(holes.some(h=>finite(h.score)))return false; // hole card can validate
  const gross=finite(r.gross)?Number(r.gross):(finite(r.gross_score)?Number(r.gross_score):null);
  if(gross==null)return false;
  return gross>=120;
}
/** Most of the field has absurd totals (e.g. 160/173/178/209) — classic Out+In double-count import. */
function missionResultsLookDoubled(mission){
  const rows=Array.isArray(mission?.results)?mission.results:[];
  const scored=rows.filter(r=>finite(r?.gross)||finite(r?.gross_score));
  if(!scored.length)return false;
  const bad=scored.filter(missionResultLooksAbsurd);
  return bad.length>=Math.max(1,Math.ceil(scored.length/2));
}
/**
 * Repair doubled Mission leaderboard totals in place.
 * Halves absurd gross/net, clears bad personal-round seeds, and resets a mislabeled
 * Best Ball format when the field looks like individual stroke results.
 */
function repairDoubledMissionTotals(mission,{fixFormat=true}={}){
  if(!mission||!Array.isArray(mission.results))return {ok:false,error:'No results',fixed:0};
  if(!missionResultsLookDoubled(mission))return {ok:false,error:'Totals do not look doubled',fixed:0};
  let fixed=0;
  for(const r of mission.results){
    if(!missionResultLooksAbsurd(r))continue;
    const gross=finite(r.gross)?Number(r.gross):(finite(r.gross_score)?Number(r.gross_score):null);
    if(gross==null)continue;
    const net=finite(r.net)?Number(r.net):(finite(r.net_score)?Number(r.net_score):null);
    const hcp=finite(r.handicap)?Number(r.handicap)
      :(finite(r.course_handicap)?Number(r.course_handicap)
      :(finite(r.t_hcp)?Number(r.t_hcp)
      :(gross!=null&&net!=null?Math.max(0,Math.round(gross-net)):null)));
    const nextGross=Math.round(gross/2);
    r.gross=nextGross;
    if(finite(r.gross_score))r.gross_score=nextGross;
    if(hcp!=null){
      r.handicap=hcp;
      const nextNet=Math.round(nextGross-hcp);
      r.net=nextNet;
      if(finite(r.net_score))r.net_score=nextNet;
    }else if(net!=null&&net>=90){
      const nextNet=Math.round(net/2);
      r.net=nextNet;
      if(finite(r.net_score))r.net_score=nextNet;
    }
    delete r.scorecard_seed;
    delete r.personal_round_id;
    r.totals_repaired_at=new Date().toISOString();
    fixed++;
  }
  let formatFixed=false;
  if(fixFormat&&/best\s*ball|fourball|four\s*ball/i.test(String(mission.format||''))){
    mission.format='Stroke play (net)';
    formatFixed=true;
  }
  mission.results=normalizeOfficialResults(mission.results);
  return {ok:true,fixed,formatFixed,mission};
}

/**
 * Attach claimable scorecard seeds onto mission result rows (for personal DB merge).
 * Hole-by-hole scorecards are preferred. Totals-only leaderboard rows still seed a
 * limited personal Round (gross/net) so the signed-in member can open Rounds and
 * fill hole detail later — never seed absurd totals (≥120 with no holes).
 */
function resultsOnly(m){
  if(!m)return false;
  return m.results_only===true||m.result_scope==='results_only'||m.type==='war'||
    m.id==='mission-2026-mytime-masters'||m.mission_id==='mission-2026-mytime-masters'||
    /\[\[GR_(?:RESULTS_ONLY\]\]|SEED:mytime-masters-2026:)/i.test(m.notes||m.rules_notes||'')||
    /\b(?:multi|[2-9]|\d{2,})[ -]rounds?\s+(?:results|totals|aggregate|standings)\b/i.test(m.format||'');
}
window.grResultsOnly=resultsOnly;
function attachScorecardSeeds(mission,p){
  if(!mission||!Array.isArray(mission.results))return mission;
  // This legacy battle records a four-round plaque, with no individual scorecards.
  if(resultsOnly(mission)){
    for(const row of mission.results)if(row?.scorecard_seed)delete row.scorecard_seed;
    return mission;
  }
  if(mission.type==='war'||mission.status==='cancelled')return mission;
  for(const r of mission.results){
    const member=r.hole_detail_canonical_id
      ? (p?.members||[]).find(m=>String(m.id)===String(r.hole_detail_canonical_id))
      : canon(p,r.player_name);
    if(!member?.id)continue;
    const holes=Array.isArray(r.holes)?cleanHoles(r.holes):[];
    const priorHoles=Array.isArray(r.scorecard_seed?.holes)?cleanHoles(r.scorecard_seed.holes):[];
    const mergedHoles=holes.length?holes:priorHoles;
    const gross=finite(r.gross)?Number(r.gross):null;
    const net=finite(r.net)?Number(r.net):null;
    const pts=finite(r.raw_points)?Number(r.raw_points):null;
    const limited=!mergedHoles.length;
    if(limited){
      // Need at least one usable total; skip blank / absurd leaderboard rows.
      if(gross==null&&net==null&&pts==null){delete r.scorecard_seed;continue}
      if(gross!=null&&gross>=120){delete r.scorecard_seed;continue}
    }
    const scoreKey=gross!=null?gross:(net!=null?net:(pts!=null?pts:''));
    const next={
      member_id:member.id,
      member_name:(typeof window.grMemberLabel==='function'?window.grMemberLabel(member):null)||member.name||r.player_name,
      mission_id:mission.id,
      result_scope:mission.courseId||String(mission.notes||'').includes('[[GR_SINGLE_ROUND]]')?'single':undefined,
      mission_title:mission.title||mission.locationName||'Mission',
      date:mission.date||'',
      course_name:cleanCourse(mission.locationName||''),
      course_id:mission.courseId||'',
      gross,
      net,
      raw_points:pts,
      finish_position:finite(r.finish_position)?Number(r.finish_position):null,
      holes:mergedHoles,
      limited,
      source:'mission_import',
      fingerprint:missionRoundFingerprint(mission,member.id,scoreKey),
      updated_at:new Date().toISOString()
    };
    const prev=r.scorecard_seed&&typeof r.scorecard_seed==='object'?r.scorecard_seed:null;
    // Prefer richer hole detail when re-attaching.
    if(prev&&Array.isArray(prev.holes)&&prev.holes.length&&!holes.length)continue;
    r.scorecard_seed=next;
  }
  return mission;
}

/** Ensure every non-war Mission has claimable seeds from current official results. */
function ensurePlatoonScorecardSeeds(p){
  let seeded=0;
  for(const m of (p?.missions||[])){
    if(!m||m.type==='war')continue;
    if(!Array.isArray(m.results)||!m.results.length)continue;
    attachScorecardSeeds(m,p);
    seeded+=(m.results||[]).filter(r=>r?.scorecard_seed?.fingerprint).length;
  }
  return {seeded};
}
/** Alias used by bootstrap / sync callers. */
function hydrateAllScorecardSeeds(p){
  ensurePlatoonScorecardSeeds(p);
  return p;
}

function resolveCurrentPlatoonMemberId(p){
  if(typeof window.grResolveCurrentPlatoonMemberId==='function'){
    try{const id=window.grResolveCurrentPlatoonMemberId(p);if(id)return id}catch{}
  }
  const members=p?.members||[];
  const linked=members.find(m=>m.linked);
  if(linked?.id)return linked.id;
  const chief=members.find(m=>m.role==='chief');
  return chief?.id||null;
}

/**
 * Claim matching mission scorecard seeds into the signed-in user's personal db.rounds.
 * Local claim is still self-only (never dump the whole field onto one phone).
 * Server save_state fans seeds out to every linked member's cloud Rounds.
 * Limited totals (gross/net/points) are enough; hole detail is optional enrichment.
 * Never overwrites richer personal data — fills blanks only.
 * Pass missionId / missionIds to claim only those Missions (past-import alerts).
 */
function claimMissionScorecardsIntoPersonalDb(p,{currentMemberId=null,missionId=null,missionIds=null}={}){
  if(typeof window.grMergeMissionSeedIntoPersonal!=='function')return {claimed:0,seeds:[],created:[],linked:0};
  hydrateAllScorecardSeeds(p);
  const selfId=currentMemberId||resolveCurrentPlatoonMemberId(p);
  if(!selfId)return {claimed:0,skipped:'no-member',seeds:[],created:[],linked:0};
  const only=new Set(
    (Array.isArray(missionIds)?missionIds:[])
      .concat(missionId!=null&&missionId!==''?[missionId]:[])
      .map(x=>String(x))
  );
  let claimed=0,linked=0;
  const seeds=[];
  const created=[];
  for(const m of (p?.missions||[])){
    if(resultsOnly(m))continue;
    if(isCupDuplicateMission(m))continue;
    if(only.size&&!only.has(String(m.id)))continue;
    for(const r of (m.results||[])){
      const seed=r.scorecard_seed;if(!seed?.fingerprint||resultsOnly(seed))continue;
      if(String(seed.member_id)!==String(selfId))continue;
      const out=window.grMergeMissionSeedIntoPersonal(seed,r);
      if(out?.claimed||out?.merged){
        claimed++;
        if(out.roundId)r.personal_round_id=String(out.roundId);
        const item={seed,roundId:out.roundId||null,parsed:out.parsed||null,created:!!out.created,linked:!!out.linked};
        seeds.push(item);
        if(out.created&&out.parsed)created.push({seed,parsed:out.parsed,roundId:out.roundId});
        else if(out.linked||!out.created)linked++;
      }
    }
  }
  return {claimed,linked,memberId:selfId,seeds,created};
}

/**
 * Build a completed Mission from historical import confirm UI.
 * Results provided by the caller are treated as official.
 */
function buildCompletedMissionFromImport(input){
  const date=String(input?.date||'').trim();
  if(!date)return {ok:false,error:'Confirm the round date before creating the Mission.'};
  const results=normalizeOfficialResults(input?.results||[]);
  if(!results.length)return {ok:false,error:'Match at least one player before creating the Mission.'};
  const guestList=[...new Set((Array.isArray(input?.guests)?input.guests:[]).map(g=>String(g||'').trim()).filter(Boolean))];
  let notes=String(input?.notes||'');
  if(resultsOnly(input))notes+='\n[[GR_RESULTS_ONLY]]';
  if(guestList.length&&!/\[\[GR_GUESTS:/.test(notes)){
    notes=`${notes}${notes?'\n':''}[[GR_GUESTS:${JSON.stringify(guestList)}]]`;
  }
  const mission={
    id:input?.id||uid('mission'),
    date,
    teeTime:String(input?.teeTime||'').slice(0,5),
    type:input?.type||'battle',
    courseId:input?.courseId||'',
    locationName:cleanCourse(input?.locationName||'Course TBD'),
    title:String(input?.title||'').trim()||'Past Mission',
    format:String(input?.format||'').trim()||'Stroke Play',
    notes,
    status:'completed',
    participants:[...new Set((input?.participants||[]).map(String))],
    guests:guestList,
    results,
    photos:(Array.isArray(input?.photos)?input.photos:[]).filter(x=>x&&x.dataUrl).slice(0,3),
    league_points:input?.league_points===false?false:true
  };
  const story=String(input?.recap_note||input?.notes||'').trim();
  if(story)mission.recap_note=story;
  mission.outing_key=newOutingKey(mission.id);
  stampOutingKey(mission);
  syncLeaguePointsNotes(mission);
  return {ok:true,mission};
}

/** Read-only clone for History / After Action viewing — never write this back. */
function readOnlyMission(mission){
  return clone(mission);
}

/** Standings / highlights / AAR input = official results only (Phase 1 renderer consumes this). */
function officialResultsForRecap(mission){
  return normalizeOfficialResults(mission?.results||[]);
}

/**
 * Fill blank official net values from aliases / hole nets / gross−hcp already on the row.
 * Returns true when any row changed (caller may persist). Does not invent handicaps.
 */
function hydrateMissingOfficialNets(mission){
  if(!mission||!Array.isArray(mission.results)||!mission.results.length)return false;
  let changed=false;
  mission.results=mission.results.map(r=>{
    const next=normalizeOfficialResultRow(r);
    if(Number(r?.net)!==Number(next.net)||Number(r?.handicap)!==Number(next.handicap)||Number(r?.gross)!==Number(next.gross))changed=true;
    return {...r,...next};
  });
  return changed;
}

/* ── Phase 3–5 workflow helpers (persist extras in notes tags; no DB schema change) ── */

function stripTag(notes,re){return String(notes||'').replace(re,'').trim()}
function readTag(notes,re){const m=String(notes||'').match(re);return m?m[1]:''}
function writeTag(notes,token,payload){
  let s=stripTag(notes,new RegExp(`\\n?\\[\\[${token}:[\\s\\S]*?\\]\\]`,'g'));
  if(payload==null||payload==='')return s;
  return `${s}${s?'\n':''}[[${token}:${payload}]]`;
}

function isLive(m){return /\[\[GR_LIVE:1\]\]/.test(String(m?.notes||''))}
function setLiveNotes(notes,on){return writeTag(notes,'GR_LIVE',on?'1':'')}
function previewJsonOf(m){
  const raw=readTag(m?.notes||'',/\[\[GR_PREVIEW:([\s\S]*?)\]\]/);
  if(!raw)return null;
  try{return JSON.parse(raw)}catch{return null}
}
function setPreviewNotes(notes,preview){
  return writeTag(notes,'GR_PREVIEW',preview?JSON.stringify(preview):'');
}
function importFpOf(m){return readTag(m?.notes||'',/\[\[GR_IMPORT_FP:([^\]]*)\]\]/)}
function setImportFpNotes(notes,fp){return writeTag(notes,'GR_IMPORT_FP',fp||'')}

/** Display phase without changing DB status enum (planned|ready|completed|cancelled). */
function missionPhase(m){
  const s=m?.status||'planned';
  if(s==='completed')return'completed';
  if(s==='cancelled')return'cancelled';
  if(s==='ready'&&isLive(m))return'in_progress';
  if(s==='ready')return'ready';
  return'draft';
}

function resultsFingerprint(rows){
  const norm=normalizeOfficialResults(rows).map(r=>[
    String(r.player_name||'').toLowerCase(),
    r.gross,r.net,r.finish_position,r.raw_points
  ].join('|')).sort();
  return norm.join(';');
}

/**
 * Build Mission Preview from existing completed Platoon Missions only.
 * Never invents stats that are not present in official results.
 */
function guestsFromMission(m){
  if(Array.isArray(m?.guests)&&m.guests.length)return m.guests.map(g=>String(g||'').trim()).filter(Boolean);
  const hit=String(m?.notes||'').match(/\[\[GR_GUESTS:([\s\S]*?)\]\]/);
  if(!hit)return [];
  try{return (JSON.parse(hit[1])||[]).map(g=>String(g||'').trim()).filter(Boolean)}catch{return []}
}

function briefHash(text){
  let n=0;
  for(const ch of String(text||''))n=(n*33+ch.charCodeAt(0))>>>0;
  return n;
}
function recentForm(p,cadets,beforeDate){
  const done=(p?.missions||[]).filter(x=>x&&x.type!=='war'&&x.status==='completed'&&(!beforeDate||String(x.date||'')<String(beforeDate)));
  return cadets.map(name=>{
    const nets=[];
    for(const mission of done){
      const row=normalizeOfficialResults(mission.results||[]).find(r=>canon(p,r.player_name)?.name===name);
      if(row&&finite(row.net))nets.push({date:mission.date,net:Number(row.net),course:cleanCourse(mission.locationName||'')});
    }
    nets.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const recent=nets.slice(0,3);
    const avg=recent.length?Math.round(recent.reduce((s,x)=>s+x.net,0)/recent.length*10)/10:null;
    return {name,recent,avg,last:recent[0]||null};
  }).filter(x=>x.recent.length);
}
function wittyPreviewBrief(p,m,{course,cadets,guests,prior,rivals,eagleNames,form,war}){
  const field=[...cadets,...guests.map(g=>`${g} (Guest)`)];
  const courseBit=course&&course!=='Course TBD'?course:'a course still to be named';
  const when=m?.date?m.date:'a date still open';
  const seed=briefHash(`${m?.id||''}|${courseBit}|${when}|${field.join(',')}`);
  const opens=[
    `${when} at ${courseBit}: ${field.length||0} on the sheet${field.length?` — ${field.join(', ')}`:''}.`,
    `The card for ${courseBit} is set for ${when}${field.length?` with ${field.join(', ')}`:''}.`,
    `${courseBit} gets this group on ${when}${m?.teeTime?` at ${m.teeTime}`:''}.`
  ];
  const parts=[opens[seed%opens.length]];
  if(war?.title){
    const standing=war.leader?`${war.leader} leads the War${war.gap!=null?` by ${war.gap}`:''}`:'the War board is still blank';
    parts.push(`This is ${war.title}${war.round?`, round ${war.round}${war.rounds?` of ${war.rounds}`:''}`:''}. ${standing}.`);
  }
  if(!prior.length){
    parts.push(`No completed Platoon round is on file at ${courseBit}, so the first card here becomes the record.`);
  }else{
    const top=rivals[0];
    const best=rivals.filter(x=>x.bestNet!=null).sort((a,b)=>a.bestNet-b.bestNet)[0];
    const bits=[`${prior.length} earlier Platoon round${prior.length===1?'':'s'} at ${courseBit}`];
    if(top)bits.push(`${top.name} has ${top.points} point${top.points===1?'':'s'} from ${top.starts} start${top.starts===1?'':'s'}${top.wins?` and ${top.wins} win${top.wins===1?'':'s'}`:''}`);
    if(best)bits.push(`best net in this field is ${best.name} at ${best.bestNet}`);
    parts.push(bits.join('. ')+'.');
  }
  const hot=(form||[]).filter(x=>x.avg!=null).sort((a,b)=>a.avg-b.avg);
  if(hot.length){
    const lead=hot[0],cold=hot[hot.length-1];
    const formBit=hot.length===1
      ? `${lead.name} arrives off a recent net average of ${lead.avg}${lead.last?` (${lead.last.net} last time, ${lead.last.course})`:''}.`
      : `${lead.name} has the better recent net average (${lead.avg}); ${cold.name} is next in that sample at ${cold.avg}.`;
    parts.push(formBit);
  }else if(cadets.length){
    parts.push(`No recent net scores are on file for ${cadets.slice(0,3).join(', ')}, so this round starts the sample.`);
  }
  if(guests.length)parts.push(`Guest${guests.length===1?'':'s'} on this tee sheet: ${guests.join(', ')}.`);
  if(eagleNames.length)parts.push(`Eagle already on the books here for this field: ${eagleNames.slice(0,3).join(', ')}.`);
  if(m?.format)parts.push(`Format is ${m.format}.`);
  return parts.join(' ');
}

function buildMissionPreview(p,m){
  const course=cleanCourse(m?.locationName||'');
  const people=Array.isArray(m?.participants)?m.participants:[];
  const memberName=id=>{
    const hit=(p?.members||[]).find(x=>String(x.id)===String(id));
    return hit?.name||null;
  };
  const cadets=people.map(memberName).filter(Boolean);
  const guests=guestsFromMission(m);
  const fieldNames=[...cadets,...guests];
  const prior=(p?.missions||[]).filter(x=>
    x&&x.id!==m?.id&&x.type!=='war'&&x.status==='completed'&&
    cleanCourse(x.locationName||'')===course
  );
  const lines=[];
  if(!prior.length){
    lines.push(`First recorded Platoon Mission at ${course||'this course'}.`);
  }else{
    lines.push(`${prior.length} prior completed Platoon Mission${prior.length===1?'':'s'} at ${course}.`);
  }

  // Head-to-head among this Mission's cadets using only official prior results.
  const rivalStats=new Map();
  for(const name of cadets)rivalStats.set(name,{name,starts:0,wins:0,points:0,bestNet:null});
  for(const pm of prior){
    const rows=normalizeOfficialResults(pm.results||[]);
    for(const r of rows){
      const mem=canon(p,r.player_name);
      const name=mem?.name;
      if(!name||!rivalStats.has(name))continue;
      const s=rivalStats.get(name);
      s.starts+=1;
      s.points+=Number(r.raw_points||0);
      if(finite(r.net))s.bestNet=s.bestNet==null?Number(r.net):Math.min(s.bestNet,Number(r.net));
      if(Number(r.finish_position)===1)s.wins+=1;
    }
  }
  const rivals=[...rivalStats.values()].filter(x=>x.starts>0).sort((a,b)=>b.points-a.points||b.wins-a.wins||a.name.localeCompare(b.name));
  if(rivals.length){
    const top=rivals[0];
    lines.push(`${top.name} leads this field historically at ${course} with ${top.points} pt${top.points===1?'':'s'} across ${top.starts} start${top.starts===1?'':'s'}${top.wins?` · ${top.wins} win${top.wins===1?'':'s'}`:''}.`);
    const withNet=rivals.filter(x=>x.bestNet!=null).sort((a,b)=>a.bestNet-b.bestNet);
    if(withNet.length)lines.push(`Best prior net among the field here: ${withNet[0].name} (${withNet[0].bestNet}).`);
  }else if(cadets.length){
    lines.push(`No prior completed results yet for ${cadets.slice(0,4).join(', ')} at this course.`);
  }
  if(guests.length)lines.push(`Guests on the sheet: ${guests.join(', ')}.`);

  // Notable marks only when eagle_count exists on official rows.
  let eagleBits=[];
  let eagleNames=[];
  for(const pm of prior){
    for(const r of normalizeOfficialResults(pm.results||[])){
      if(Number(r.eagle_count)>0){
        const name=canon(p,r.player_name)?.name||r.player_name;
        if(cadets.includes(name)){
          eagleBits.push(`${name} (${r.eagle_count})`);
          eagleNames.push(name);
        }
      }
    }
  }
  if(eagleBits.length)lines.push(`Eagles on record for this field here: ${[...new Set(eagleBits)].slice(0,4).join(', ')}.`);

  const form=recentForm(p,cadets,m?.date);
  const warId=warIdFromNotes(m?.notes);
  const warMission=warId?(p?.missions||[]).find(x=>x&&x.type==='war'&&String(x.id)===String(warId)):null;
  let war=null;
  if(warMission){
    const kids=warChildMissions(p,warMission);
    const idx=kids.findIndex(x=>String(x.id)===String(m?.id));
    const board=warStandings(p,warMission);
    const leader=board.rows?.[0];
    const second=board.rows?.[1];
    const mode=String(board.mode||'').toLowerCase();
    let gap=null;
    if(leader&&second){
      if(mode.includes('net')&&leader.avgNet!=null&&second.avgNet!=null)gap=Math.round((second.avgNet-leader.avgNet)*10)/10;
      else if(mode.includes('gross')&&leader.avgGross!=null&&second.avgGross!=null)gap=Math.round((second.avgGross-leader.avgGross)*10)/10;
      else gap=Number(leader.points||0)-Number(second.points||0);
    }
    war={title:warMission.title||'War',round:idx>=0?idx+1:null,rounds:kids.length,leader:leader?.name||'',gap};
  }
  if(form.length){
    const best=form.slice().sort((a,b)=>(a.avg??999)-(b.avg??999))[0];
    if(best?.avg!=null)lines.push(`Recent net average for ${best.name}: ${best.avg} over the last ${best.recent.length} scored round${best.recent.length===1?'':'s'}.`);
  }
  const brief=wittyPreviewBrief(p,m,{course,cadets,guests,prior,rivals,eagleNames:[...new Set(eagleNames)],form,war});

  return {
    builtAt:new Date().toISOString(),
    course,
    field:fieldNames,
    guests,
    priorCount:prior.length,
    battlefield:lines[0]||`Mission at ${course||'Course TBD'}.`,
    watch:fieldNames.length?fieldNames.slice(0,6).join(' · '):'Field TBD',
    intel:lines.slice(0,5),
    brief,
    narrative:brief
  };
}

function applyPreviewToMission(mission,preview){
  if(!mission)return mission;
  mission.notes=setPreviewNotes(mission.notes||'',preview);
  mission.preview=preview;
  return mission;
}

function lockMissionForPreview(p,missionId){
  const m=findMission(p,missionId);if(!m)return {ok:false,error:'Mission not found.'};
  if(m.status==='completed')return {ok:false,error:'Completed Missions cannot be re-locked.'};
  const preview=buildMissionPreview(p,m);
  m.status='ready';
  m.notes=setLiveNotes(setPreviewNotes(m.notes||'',preview),false);
  m.preview=preview;
  return {ok:true,mission:m,preview};
}

function startMissionLive(p,missionId){
  const m=findMission(p,missionId);if(!m)return {ok:false,error:'Mission not found.'};
  if(m.status==='completed')return {ok:false,error:'Mission already completed.'};
  if(m.status!=='ready'&&m.status!=='planned')return {ok:false,error:'Mission must be Ready before starting.'};
  if(m.status==='planned'){
    const locked=lockMissionForPreview(p,missionId);
    if(!locked.ok)return locked;
  }
  m.status='ready';
  m.notes=setLiveNotes(m.notes||'',true);
  return {ok:true,mission:m};
}

function reopenMissionDraft(p,missionId){
  const m=findMission(p,missionId);if(!m)return {ok:false,error:'Mission not found.'};
  if(m.status==='completed')return {ok:false,error:'Completed Missions keep official results; edit setup only without unlocking.'};
  m.status='planned';
  m.notes=setLiveNotes(m.notes||'',false);
  return {ok:true,mission:m};
}

/**
 * Cumulative War standings from completed child Missions only.
 * Missing rounds do not invent scores or points — played count reflects actual starts.
 */
function warIdFromNotes(notes){
  const x=String(notes||'').match(/\[\[GR_WAR:([^\]]+)\]\]/);
  return x?x[1]:'';
}

function warChildMissions(p,war){
  const wid=war?.id;
  return (p?.missions||[])
    .filter(m=>m&&m.type!=='war'&&warIdFromNotes(m.notes)===wid)
    .sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||String(a.teeTime||'').localeCompare(String(b.teeTime||'')));
}

function stampWarLink(mission,warId){
  if(!mission)return mission;
  const notes=String(mission.notes||'').replace(/\n?\[\[GR_WAR:[^\]]+\]\]/g,'').trim();
  mission.notes=warId?`${notes}${notes?'\n':''}[[GR_WAR:${warId}]]`:notes;
  return mission;
}

/**
 * Save a War and the round shells that belong to it.
 * Each round is a normal Mission: same date, course, field, and later results path.
 * Incomplete rounds stay as shells (date/course can be filled later).
 * Completed rounds are kept even if the editor omits them.
 */
function syncWarSchedule(p,warInput,rounds,opts={}){
  if(!p)return {ok:false,error:'Platoon missing.'};
  p.missions=Array.isArray(p.missions)?p.missions:[];
  const existing=warInput?.id?findMission(p,warInput.id):null;
  if(existing&&existing.type!=='war')return {ok:false,error:'That record is not a War.'};
  const war=existing||{id:warInput?.id||uid('war'),type:'war',status:'planned',results:[]};
  war.type='war';
  war.title=String(warInput?.title||war.title||'War').trim()||'War';
  war.date=String(warInput?.date||'').trim();
  war.teeTime='';
  war.locationName='Multi-course';
  war.format=String(warInput?.format||war.format||'Points').trim()||'Points';
  war.participants=Array.isArray(warInput?.participants)?[...new Set(warInput.participants.map(String))]:(war.participants||[]);
  war.guests=Array.isArray(warInput?.guests)?warInput.guests.map(g=>String(g||'').trim()).filter(Boolean):(war.guests||[]);
  const end=String(warInput?.endDate||'').trim();
  const baseNotes=String(warInput?.notes!=null?warInput.notes:war.notes||'').replace(/\n?\[\[GR_WAR_END:[^\]]*\]\]/g,'').replace(/\n?\[\[GR_GUESTS:[\s\S]*?\]\]/g,'').trim();
  war.notes=baseNotes;
  if(war.guests.length)war.notes+=`${war.notes?'\n':''}[[GR_GUESTS:${JSON.stringify(war.guests)}]]`;
  if(end)war.notes+=`${war.notes?'\n':''}[[GR_WAR_END:${end}]]`;
  if(!existing)p.missions.push(war);
  const kids=warChildMissions(p,war);
  const keep=new Set();
  const list=Array.isArray(rounds)?rounds:[];
  for(let i=0;i<list.length;i++){
    const round=list[i]||{};
    const prev=round.id?kids.find(m=>String(m.id)===String(round.id)):null;
    if(prev?.status==='completed'){keep.add(prev.id);continue}
    const prepared=prepareMissionDraft({
      id:prev?.id||round.id||uid('mission'),
      title:String(round.title||'').trim()||`${war.title} · Round ${i+1}`,
      date:String(round.date||'').trim(),
      teeTime:String(round.teeTime||'').slice(0,5),
      locationName:String(round.locationName||'').trim()||'Course TBD',
      courseId:round.courseId||'',
      format:String(round.format||war.format||'Stroke play (net)').trim(),
      participants:Array.isArray(round.participants)&&round.participants.length?round.participants:war.participants,
      guests:Array.isArray(round.guests)?round.guests:war.guests,
      notes:prev?.notes||'',
      type:prev?.type||'battle',
      status:prev?.status||'planned',
      league_points:prev?.league_points
    },{existing:prev,allowShell:true});
    if(!prepared.ok)return prepared;
    const mission=prepared.mission;
    stampWarLink(mission,war.id);
    if(prev){
      const idx=p.missions.findIndex(m=>String(m.id)===String(prev.id));
      if(idx>=0)p.missions[idx]=Object.assign(prev,mission,{results:prev.results||[],status:prev.status||'planned'});
    }else p.missions.push(mission);
    keep.add(mission.id);
  }
  if(opts.replaceRounds!==false){
    p.missions=p.missions.filter(m=>{
      if(!m||m.type==='war'||warIdFromNotes(m.notes)!==war.id)return true;
      if(keep.has(m.id))return true;
      if(m.status==='completed'||(Array.isArray(m.results)&&m.results.length))return true;
      return false;
    });
  }
  return {ok:true,war,rounds:warChildMissions(p,war)};
}

function warScoreValue(row,mode){
  if(String(mode||'').includes('gross'))return row?.gross;
  if(String(mode||'').includes('net'))return row?.net;
  return row?.points;
}
function warStandings(p,war){
  const schedule=warChildMissions(p,war);
  const kids=schedule.filter(m=>m.status==='completed');
  const mode=String(war?.format||'Points').toLowerCase();
  const map=new Map();
  const ensure=(key,name,guest)=>{
    const row=map.get(key)||{id:key,name,guest:!!guest,played:0,points:0,net:0,gross:0,nets:[],grosses:[],rounds:[]};
    if(guest)row.guest=true;
    map.set(key,row);
    return row;
  };
  for(const id of (war?.participants||[])){
    const mem=(p?.members||[]).find(x=>String(x.id)===String(id));
    if(mem)ensure(mem.id,mem.name,false);
  }
  for(const m of kids){
    for(const r of dedupeOfficialResults(m.results||[],p)){
      const mem=canon(p,r.player_name);
      const name=mem?.name||r.player_name||'Player';
      const key=mem?.id||String(name).toLowerCase();
      const guest=!mem&&(typeof window.grIsGuestPlayer==='function'?window.grIsGuestPlayer(p,m,r.player_name):true);
      const row=ensure(key,name,guest);
      row.played+=1;
      row.points+=Number(r.raw_points||0);
      if(finite(r.net)){row.net+=Number(r.net);row.nets.push(Number(r.net))}
      if(finite(r.gross)){row.gross+=Number(r.gross);row.grosses.push(Number(r.gross))}
    }
  }
  const rows=[...map.values()].map(r=>{
    const rounds=schedule.map(m=>{
      const hit=m.status==='completed'
        ? dedupeOfficialResults(m.results||[],p).find(res=>{
            const mem=canon(p,res.player_name);
            const key=mem?.id||String(res.player_name||'').toLowerCase();
            return key===r.id;
          })
        : null;
      return {
        missionId:m.id,
        title:m.title||'Round',
        date:m.date||'',
        completed:m.status==='completed',
        points:hit&&finite(hit.raw_points)?Number(hit.raw_points):null,
        net:hit&&finite(hit.net)?Number(hit.net):null,
        gross:hit&&finite(hit.gross)?Number(hit.gross):null
      };
    });
    let running=0,seen=0;
    const withRunning=rounds.map(cell=>{
      const value=warScoreValue(cell,mode);
      if(value!=null&&Number.isFinite(Number(value))){running+=Number(value);seen++}
      return {...cell,running:seen?running:null};
    });
    return {
      ...r,
      guest:!!r.guest,
      rounds:withRunning,
      totalNet:r.nets.length?r.net:null,
      totalGross:r.grosses.length?r.gross:null,
      avgNet:r.nets.length?r.net/r.nets.length:null,
      avgGross:r.grosses.length?r.gross/r.grosses.length:null,
      running:mode.includes('gross')?(r.grosses.length?r.gross:null):mode.includes('net')?(r.nets.length?r.net:null):(r.played?r.points:null)
    };
  });
  rows.sort((a,b)=>{
    if(mode.includes('net')){
      const an=a.totalNet==null?9999:a.totalNet,bn=b.totalNet==null?9999:b.totalNet;
      return an-bn||b.played-a.played||a.name.localeCompare(b.name);
    }
    if(mode.includes('gross')){
      const ag=a.totalGross==null?9999:a.totalGross,bg=b.totalGross==null?9999:b.totalGross;
      return ag-bg||b.played-a.played||a.name.localeCompare(b.name);
    }
    return b.points-a.points||b.played-a.played||a.name.localeCompare(b.name);
  });
  return {kids,schedule,completed:kids.length,total:schedule.length,mode,rows};
}

/**
 * Season My Time ⛳ Points = total 18Birdies raw_points / rounds played.
 * Tracks totalPoints + played in the background; cup score is the average.
 * Members only (guests do not enter the season cup).
 */
function fmtMyTimePoints(n){
  if(!Number.isFinite(n))return 0;
  const r=Math.round(n*10)/10;
  return Number.isInteger(r)?r:r;
}
function myTimePointsStandings(p){
  const complete=(p?.missions||[]).filter(m=>m&&m.type!=='war'&&m.status==='completed');
  const cupMissions=uniqueCupMissions(p);
  const map=new Map((p?.members||[]).filter(m=>m&&m.status!=='inactive').map(m=>[m.id,{
    id:m.id,
    member:m,
    name:m.name,
    played:0,
    totalPoints:0,
    points:0
  }]));
  for(const m of cupMissions){
    // One credit per member per Mission (duplicate OCR/match rows must not double-count).
    for(const r of dedupeOfficialResults(m.results||[],p)){
      const mem=canon(p,r.player_name)||(r.hole_detail_canonical_id
        ? (p?.members||[]).find(x=>String(x.id)===String(r.hole_detail_canonical_id))
        : null);
      if(!mem||!map.has(mem.id))continue;
      const row=map.get(mem.id);
      row.played+=1;
      row.totalPoints+=Number(r.raw_points||0);
    }
  }
  const rows=[...map.values()].map(r=>{
    const points=r.played>0?fmtMyTimePoints(r.totalPoints/r.played):0;
    return {...r,points,myTimePoints:points};
  });
  rows.sort((a,b)=>b.points-a.points||b.played-a.played||b.totalPoints-a.totalPoints||String(a.name).localeCompare(String(b.name)));
  return {complete:complete.length,cupRounds:cupMissions.length,rows};
}

function wouldDuplicateOfficialImport(mission,rows){
  const next=resultsFingerprint(rows);
  if(!next)return false;
  const prev=importFpOf(mission)||resultsFingerprint(mission?.results||[]);
  return !!(prev&&prev===next);
}

function stampOfficialImport(mission,rows,opts={}){
  const set=setOfficialResults(mission,rows,{markCompleted:true,platoon:opts.platoon||null});
  if(!set.ok)return set;
  mission.notes=setImportFpNotes(mission.notes||'',resultsFingerprint(rows));
  mission.notes=setLiveNotes(mission.notes,false);
  stampOutingKey(mission);
  syncLeaguePointsNotes(mission);
  if(opts.platoon){
    attachScorecardSeeds(mission,opts.platoon);
    normalizePlatoonMissions(opts.platoon);
  }
  return {ok:true,mission};
}

window.grMissionUid=uid;
window.grFindMission=findMission;
window.grCleanHoles=cleanHoles;
window.grMergeHolesRich=mergeHolesRich;
window.grResolveOfficialNet=resolveOfficialNet;
window.grNormalizeOfficialResultRow=normalizeOfficialResultRow;
window.grNormalizeOfficialResults=normalizeOfficialResults;
window.grDedupeOfficialResults=dedupeOfficialResults;
window.grUniqueCupMissions=uniqueCupMissions;
window.grOutingKeyOf=outingKeyOf;
window.grComputeOutingKey=computeOutingKey;
window.grNormalizePlatoonMissions=normalizePlatoonMissions;
window.grIsCupDuplicateMission=isCupDuplicateMission;
window.grAuditAndRepairMyTimeCup=auditAndRepairMyTimeCup;
window.grHydrateMissingOfficialNets=hydrateMissingOfficialNets;
window.grPrepareMissionDraft=prepareMissionDraft;
window.grUpsertMission=upsertMission;
window.grSetOfficialResults=setOfficialResults;
window.grLockOfficialResults=lockOfficialResults;
window.grMergeHoleDetailsOntoOfficial=mergeHoleDetailsOntoOfficial;
window.grFindOfficialGuestRow=findOfficialGuestRow;
window.grAttachScorecardSeeds=attachScorecardSeeds;
window.grEnsurePlatoonScorecardSeeds=ensurePlatoonScorecardSeeds;
window.grHydrateAllScorecardSeeds=hydrateAllScorecardSeeds;
window.grClaimMissionScorecardsIntoPersonalDb=claimMissionScorecardsIntoPersonalDb;
window.grMissionResultLooksAbsurd=missionResultLooksAbsurd;
window.grMissionResultsLookDoubled=missionResultsLookDoubled;
window.grRepairDoubledMissionTotals=repairDoubledMissionTotals;
window.grMissionRoundFingerprint=missionRoundFingerprint;
window.grBuildCompletedMissionFromImport=buildCompletedMissionFromImport;
window.grReadOnlyMission=readOnlyMission;
window.grOfficialResultsForRecap=officialResultsForRecap;
window.grMissionPhase=missionPhase;
window.grBuildMissionPreview=buildMissionPreview;
window.grApplyPreviewToMission=applyPreviewToMission;
window.grLockMissionForPreview=lockMissionForPreview;
window.grStartMissionLive=startMissionLive;
window.grReopenMissionDraft=reopenMissionDraft;
window.grPreviewFromMission=previewJsonOf;
window.grWarChildMissions=warChildMissions;
window.grWarStandings=warStandings;
window.grSyncWarSchedule=syncWarSchedule;
window.grFmtMyTimePoints=fmtMyTimePoints;
window.grCountsForLeaguePoints=countsForLeaguePoints;
window.grMyTimePointsStandings=myTimePointsStandings;
window.grResultsFingerprint=resultsFingerprint;
window.grWouldDuplicateOfficialImport=wouldDuplicateOfficialImport;
window.grStampOfficialImport=stampOfficialImport;
window.grMissionCoreReady=true;
})();

