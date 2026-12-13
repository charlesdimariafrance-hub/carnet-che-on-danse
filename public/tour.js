import { narrationCues } from './tour-cues.js?v=rythme';

const recordKey='che.carnet.visit';
const sessionKey='che.carnet.visit.session';
const minute=60_000;
export const visitDuration=5*minute;
export const guidedDuration=2*minute;

export function visitPhase(startedAt,now=Date.now(),language='es'){
  const elapsed=Math.max(0,now-startedAt);
  const cues=narrationCues[language]||narrationCues.es;
  return {
    stage:elapsed>=guidedDuration?8:cues.findLastIndex(cue=>elapsed>=cue),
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

export function narrate(language,elapsed,onUnavailable){
  if(!Object.hasOwn(narrationCues,language))return false;
  const offset=elapsed/1000;
  if(elapsed>=guidedDuration+15000){stopNarration();return true;}
  if(recordingLanguage!==language){
    stopNarration();
    recording=new Audio(new URL('visite/audio/narration-'+language+'.mp3?v=rythme',import.meta.url));
    recordingLanguage=language;
  }
  if(Number.isFinite(recording.duration)&&offset>=recording.duration)return true;
  const paused=recording.paused;
  if(paused||Math.abs(recording.currentTime-offset)>.9)recording.currentTime=offset;
  if(paused){
    const clip=recording;
    clip.play().catch(error=>{
      if(clip===recording&&error.name!=='AbortError')onUnavailable?.();
    });
  }
  return true;
}
