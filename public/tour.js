import { narrationCues, pointerCues } from './tour-cues.js?v=visite-voix';
import { subtitles } from './tour-subtitles.js?v=1';

const recordKey='che.carnet.visit';
const sessionKey='che.carnet.visit.session';
const reviewKey=shared=>shared?'che.carnet.visit.shared':'che.carnet.visit.professor';
const minute=60_000;
export const visitDuration=5*minute;
export const guidedDuration=2*minute;
const diagramCue={fr:84774,es:86907,en:86531};

export function tourDiagramElapsed(elapsed,language) {
  return elapsed-(diagramCue[language]??diagramCue.es);
}

export function tourSubtitle(elapsed,language) {
  const clock=recordingLanguage===language&&recording&&!recording.paused&&!recording.ended&&recording.readyState>=2
    ? recording.currentTime*1000 : elapsed;
  const [,,caption]= (subtitles[language]??subtitles.es).find(([start,end])=>clock>=start&&clock<end)??[];
  return caption??'';
}

export function visitPhase(startedAt,now=Date.now(),language='es'){
  const elapsed=Math.max(0,now-startedAt);
  const cues=narrationCues[language]||narrationCues.es;
  return {
    stage:elapsed>=guidedDuration?8:cues.findLastIndex(cue=>elapsed>=cue),
    remaining:Math.max(0,visitDuration-elapsed),
    interactive:elapsed>=guidedDuration && elapsed<visitDuration
  };
}

export function visitPoint(stage,elapsed,language) {
  const [languageAt,priceAt,menuAt,marksAt,speedAt,resourcesAt]=pointerCues[language]||pointerCues.es;
  switch(stage){
    case 0:return elapsed>=languageAt?'language':'welcome';
    case 1:return 'groups';
    case 2:return elapsed>=priceAt?'price':'code';
    case 3:return elapsed>=menuAt?'menu':'class';
    case 4:return elapsed>=speedAt?'speed':elapsed>=marksAt?'marks':'player';
    case 5:return elapsed>=resourcesAt?'resources':'map';
    case 6:return 'online';
    case 7:return 'show';
    case 8:return 'explore';
  }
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

export function startReview(session=sessionStorage,shared=false){
  const review={startedAt:Date.now()};
  session.setItem(reviewKey(shared),JSON.stringify(review));
  return review;
}

export function resumeReview(session=sessionStorage,shared=false){
  try{
    const review=JSON.parse(session.getItem(reviewKey(shared))||'null');
    return Number.isFinite(review?.startedAt)&&visitPhase(review.startedAt).remaining>0?review:null;
  }catch{return null;}
}

export function finishReview(session=sessionStorage,shared=false){
  try{session.removeItem(reviewKey(shared));}catch{}
}

let recording;
let recordingLanguage='';
export function stopNarration(){
  recording?.pause();
}

export function narrate(language,elapsed,onUnavailable){
  if(!Object.hasOwn(narrationCues,language))return false;
  const offset=elapsed/1000;
  if(elapsed>=guidedDuration){stopNarration();return true;}
  if(recordingLanguage!==language){
    stopNarration();
    recording=new Audio(new URL('visite/audio/narration-'+language+'.mp3?v=visite-voix',import.meta.url));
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
