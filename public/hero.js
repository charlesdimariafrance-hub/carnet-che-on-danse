const media=document.querySelector('.gate-media');
const motionButton=document.querySelector('.gate-motion');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const connection=navigator.connection;
const frames=[
  {video:'accueil/danse.mp4',position:'58% center',mobile:'73% center'},
  {image:'musiciens',position:'center 34%'},
  {image:'atelier',position:'center 66%'},
  {image:'rue',position:'center 35%'},
  {image:'tableau',position:'center 65%'},
  {image:'carte',position:'center 46%'},
  {image:'portrait',position:'center 55%'},
  {image:'atelier-sourire',position:'center 68%'},
];
const stillDuration=4600;
const fadeDuration=680;
const video=document.createElement('video');
video.muted=true;
video.playsInline=true;
video.preload='none';
video.className='gate-image';

let current=media.firstElementChild;
let nextIndex=0;
let timer;
let loading=false;
let visible=false;
let manual;
let videoFailed=false;

const wantsMotion=()=>manual ?? (!reducedMotion.matches && !connection?.saveData);
const running=()=>wantsMotion() && visible && !document.hidden;

function show(node) {
  const previous=current;
  current=node;
  if(previous===node)return;
  if(node.parentElement!==media)media.append(node);
  // Start the fade after the new layer has received its initial styles.
  node.getBoundingClientRect();
  node.classList.add('gate-current');
  window.setTimeout(()=>{
    if(current===previous)return;
    if(previous===video)video.pause();
    previous.classList.remove('gate-current');
    previous.remove();
  },fadeDuration);
}

function schedule(delay=stillDuration) {
  clearTimeout(timer);
  if(running())timer=window.setTimeout(advance,delay);
}

async function advance() {
  if(!running()||loading)return;
  const frame=frames[nextIndex];
  nextIndex=(nextIndex+1)%frames.length;
  const layer=frame.video?video:new Image();
  layer.className='gate-image';
  layer.style.setProperty('--gate-position',frame.position);
  if(frame.mobile)layer.style.setProperty('--gate-mobile-position',frame.mobile);
  loading=true;
  try {
    if(frame.video){
      if(videoFailed)return;
      if(!video.hasAttribute('src'))video.src=frame.video;
      else video.currentTime=0;
      // Safari needs the inline video in the document before starting playback.
      media.append(video);
      await video.play();
    }else{
      layer.alt='';
      layer.src='accueil/'+frame.image+'.webp';
      await layer.decode();
    }
    if(running())show(layer);
    else if(frame.video)video.pause();
  }catch{
    if(frame.video&&running())videoFailed=true;
  }finally{
    loading=false;
    if(!running()&&frame.video&&!videoFailed)nextIndex=0;
    if(current===video&&running())schedule(9000);
    else schedule(frame.video&&current!==video?0:stillDuration);
  }
}

function sync() {
  const enabled=wantsMotion();
  motionButton.setAttribute('aria-label',enabled?'Mettre le fond animé en pause':'Relancer le fond animé');
  motionButton.classList.toggle('gate-paused',!enabled);
  clearTimeout(timer);
  if(!running()){
    video.pause();
    return;
  }
  if(loading)return;
  if(current===video&&!video.ended){
    video.play().then(()=>schedule(9000)).catch(()=>schedule(0));
  }else schedule(current===video||nextIndex===0?0:stillDuration);
}

video.addEventListener('ended',()=>schedule(0));
motionButton.hidden=false;
motionButton.addEventListener('click',()=>{
  manual=!wantsMotion();
  sync();
});
reducedMotion.addEventListener('change',()=>{
  manual=undefined;
  sync();
});
connection?.addEventListener?.('change',sync);
document.addEventListener('visibilitychange',sync);
const observer=new IntersectionObserver(([entry])=>{
  visible=entry.intersectionRatio>=.15;
  sync();
},{threshold:.15});
observer.observe(media);
sync();
