const recordKey='che.carnet.visit';
const sessionKey='che.carnet.visit.session';
const minute=60_000;
export const visitDuration=5*minute;
export const guidedDuration=4*minute;
const stageDuration=30_000;

export function visitPhase(startedAt,now=Date.now()){
  const elapsed=Math.max(0,now-startedAt);
  return {
    stage:Math.min(8,Math.floor(elapsed/stageDuration)),
    remaining:Math.max(0,visitDuration-elapsed),
    interactive:elapsed>=guidedDuration && elapsed<visitDuration
  };
}

export function hasVisited(storage=localStorage){
  try{return storage.getItem(recordKey)!==null;}
  catch{return false;}
}

export function resumeVisit(local=localStorage,session=sessionStorage){
  try{
    const saved=JSON.parse(local.getItem(recordKey)||'null');
    return saved && !saved.ended && Number.isFinite(saved.startedAt) && saved.id===session.getItem(sessionKey)
      && visitPhase(saved.startedAt).remaining>0 ? saved:null;
  }catch{return null;}
}

function claimVisit(local,session){
  if(local.getItem(recordKey)!==null)return null;
  const visit={id:crypto.randomUUID(),startedAt:Date.now()};
  session.setItem(sessionKey,visit.id);
  try{local.setItem(recordKey,JSON.stringify(visit));}
  catch(error){session.removeItem(sessionKey);throw error;}
  return visit;
}

export async function startVisit(local=localStorage,session=sessionStorage,locks=navigator.locks){
  const claim=()=>claimVisit(local,session);
  return locks ? locks.request(recordKey,claim):claim();
}

export function finishVisit(visit,local=localStorage,session=sessionStorage){
  try{
    const saved=JSON.parse(local.getItem(recordKey)||'null');
    if(saved?.id===visit.id)local.setItem(recordKey,JSON.stringify({...saved,ended:true}));
  }catch{}
  try{session.removeItem(sessionKey);}catch{}
}

let recording;
let recordingLanguage='';
export function stopNarration(){
  recording?.pause();
}

export function narrate(language,stage,onUnavailable){
  stopNarration();
  if(!['es','fr','en'].includes(language)||!Number.isInteger(stage)||stage<0||stage>8)return false;
  if(recordingLanguage!==language){
    recording=new Audio(new URL('visite/audio/narration-'+language+'.mp3?v=ressources',import.meta.url));
    recordingLanguage=language;
  }
  recording.currentTime=stage*30;
  recording.play().catch(error=>{if(error.name!=='AbortError')onUnavailable?.();});
  return true;
}
