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

export function stopNarration(){
  window.speechSynthesis?.cancel();
}

export function narrate(message,locale,onUnavailable){
  stopNarration();
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return false;
  const speech=new SpeechSynthesisUtterance(message);
  const voices=window.speechSynthesis.getVoices();
  const language=locale.split('-')[0].toLowerCase();
  const available=voices.filter(voice=>voice.lang.toLowerCase().startsWith(language));
  const matching=available.filter(voice=>voice.lang.toLowerCase()===locale.toLowerCase());
  const enhanced=voice=>/natural|enhanced|premium|neural/i.test(voice.name);
  const preferred=matching.find(enhanced)||available.find(enhanced)||matching[0]||available[0];
  if(voices.length&&!preferred)return false;
  speech.lang=preferred?.lang||locale;
  if(preferred)speech.voice=preferred;
  speech.rate=.92;
  speech.volume=.85;
  speech.onerror=event=>{
    if(event.error!=='canceled'&&event.error!=='interrupted')onUnavailable?.();
  };
  window.speechSynthesis.speak(speech);
  return true;
}
