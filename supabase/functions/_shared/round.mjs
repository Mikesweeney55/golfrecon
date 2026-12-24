// Each golfer owns one durable row for a played round. Scores are contributions.
const known=v=>v!==null && v!==undefined && v!=='';
const arrays=['scores','fairways','gir','putts','chips','sand','penalties'];
export function planRound(old,add,kind){
  if(!old)return {...add};
  if(old.archived_at&&kind!=="restore")throw Error('Round archived. Restore it before adding data.');
  if(old.user_id!==add.user_id)throw Error('Round owner mismatch');
  const edit=kind==='edit';
  if(!edit){
    for(const field of ['played_on','course_id','holes']){
      if(known(old[field])&&known(add[field])&&String(old[field])!==String(add[field]))
        throw Error('Review round '+field+' before linking.');
    }
  }
  const next={...old};
  if(kind==='mission' && add.source_key){
    if(old.source_key?.startsWith('mission:') && old.source_key!==add.source_key)
      throw Error('Round already belongs to another Mission.');
    next.source_key=add.source_key;
  }
  for(const key of arrays){
    if(!Array.isArray(add[key]))continue;
    const a=old[key]||[],b=add[key];
    next[key]=Array.from({length:Math.max(a.length,b.length)},(_,i)=>{
      if(key==='scores'&&known(a[i])&&known(b[i])&&Number(a[i])!==Number(b[i]))
        throw Error('Review conflicting score on hole '+(i+1)+'.');
      return known(a[i])?a[i]:(b[i]??null);
    });
  }
  for(const field of ['gross','net']){
    if(!known(add[field]))continue;
    if(!edit&&known(old[field])&&Number(old[field])!==Number(add[field]))
      throw Error('Review conflicting '+field+' score. Existing round preserved.');
    next[field]=add[field];
  }
  if(edit)for(const field of ['played_on','course_id'])if(known(add[field]))next[field]=add[field];
  if(known(add.score_to_par)&&(edit||!known(old.score_to_par)))next.score_to_par=add.score_to_par;
  for(const key of ['fairway_distribution','gir_distribution']){
    if(!add[key])continue;
    const values={...(old[key]||{})};
    for(const [k,v] of Object.entries(add[key]))if(!known(values[k])&&known(v))values[k]=v;
    next[key]=values;
  }
  return next;
}
export async function persistRound(db,old,add,kind,receipt=null,separate=false){
  const next=planRound(old,add,kind);
  if(old&&!["archive","restore"].includes(kind)&&JSON.stringify(next)===JSON.stringify(old)&&!receipt)return old;
  const {data,error}=await db.rpc('gr_write_round_v9',{
    owner_id:add.user_id,target_id:old?.id??null,expected:old?.updated_at??null,
    proposed:next,origin:kind,receipt,separate
  });
  if(error)throw error;
  if(!data?.id||(old&&data.id!==old.id))throw Error('Round confirmation missing or inconsistent.');
  return data;
}
