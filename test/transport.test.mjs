import assert from 'node:assert/strict';
import test from 'node:test';
import {AudioDesk} from '../public/audio.js';

test('pause et reprise conservent la position et la boucle active', async t => {
  let render, time=0;
  const state=[];
  const starts=[];
  const source={
    playbackRate:{},
    connect:gain=>gain,
    disconnect(){},
    start(...args){starts.push(args);},
    stop(){}
  };
  const context={
    state:'running',
    get currentTime(){return time;},
    async suspend(){this.state='suspended';},
    async resume(){this.state='running';},
    createBufferSource:()=>source,
    createGain:()=>({gain:{},connect(){},disconnect(){}})
  };
  const advance=seconds=>{
    if(context.state==='running')time+=seconds;
    render();
  };
  const originalWindow=globalThis.window;
  globalThis.window={clearInterval,requestAnimationFrame:callback=>{render=callback;}};
  t.after(()=>{
    if(originalWindow===undefined)delete globalThis.window;
    else globalThis.window=originalWindow;
  });
  const desk=new AudioDesk(()=>{},()=>20,event=>state.push(event));
  desk.audioContext=context;
  desk.buffer=async()=>({duration:20});
  const entry={id:'bourree',asset:'audio'};

  await desk.loop('students',entry,2,6);
  advance(1.11);
  assert.equal(desk.position('students',entry.id),3);
  assert.equal(desk.position('show',entry.id),undefined);
  await desk.togglePause('show');
  assert.equal(context.state,'running');
  await desk.togglePause('students');
  advance(10);
  assert.equal(context.state,'suspended');
  assert.equal(desk.position('students',entry.id),3);
  assert.equal(state.at(-1).entryId,entry.id);

  await desk.togglePause('students');
  advance(4);
  assert.equal(desk.position('students',entry.id),3);
  assert.equal(source.loopStart,2);
  assert.equal(source.loopEnd,6);
  assert.equal(starts.length,1);
  desk.stop();
  assert.equal(desk.position('students',entry.id),undefined);
  assert.equal(desk.transportReady,false);
});

test('un chargement audio expiré est annulé et peut être relancé', async t => {
  let timedOut;
  let signal;
  const originalWindow=globalThis.window;
  globalThis.window={setTimeout:callback=>{timedOut=callback;},clearTimeout(){}};
  t.after(()=>{
    if(originalWindow===undefined)delete globalThis.window;
    else globalThis.window=originalWindow;
  });
  const desk=new AudioDesk((_,requestSignal)=>{
    signal=requestSignal;
    return new Promise(()=>{});
  },()=>20,()=>{});
  const loading=desk.buffer('audio');
  timedOut();
  await assert.rejects(loading,/demasiado|trop de temps|too long/);
  assert.equal(signal.aborted,true);
  assert.equal(desk.cache.has('audio'),false);
});

test('les huit marques, la fin sur la marque suivante et la boucle partagée', async()=>{
  const {trackBarSlots,practiceRange,practicePosition}=await import('../public/practice.js');
  const item={end:null,practice:{loop:[3,6]}};
  const first={id:'bar-1-x',at:14},earlier={id:'bar-8-x',at:9},next={id:'bar-3-x',at:17};
  const markers=[earlier,first,next];
  assert.equal(trackBarSlots(markers).slots[7],earlier);
  assert.equal(trackBarSlots(markers).slots[0],first);
  assert.deepEqual(practiceRange(item,30,14,markers,'finish',false),{start:14,end:17,loop:false});
  assert.deepEqual(practiceRange(item,30,17,markers,'loop',false),{start:17,end:30,loop:true});
  assert.deepEqual(practiceRange(item,30,14,markers,'',false),{start:14,end:30,loop:false});
  assert.deepEqual(practiceRange(item,30,0,markers,'',true),{start:3,end:6,loop:true});
  assert.equal(practicePosition({start:3,end:6,offset:4,at:11,rate:.5,loop:true},16),3.5);
});

test('le détecteur estime le tempo et la hauteur sur des signaux connus', async()=>{
  const {analyzeAudio}=await import('../public/audio-analysis.js');
  const rate=11025;
  const notes=Float32Array.from({length:rate*2},(_,i)=>.6*Math.sin(2*Math.PI*440*i/rate));
  const {notes:estimated,heat}=analyzeAudio(notes,rate,true);
  assert.equal(estimated[Math.floor(estimated.length/2)],69);
  assert.ok(heat.some(value=>value>200));
  const beat=Float32Array.from({length:rate*10},(_,i)=>{
    const phase=(i/rate)%.5;
    return phase<.022?Math.sin(2*Math.PI*175*phase)*Math.exp(-phase*190):0;
  });
  const {tempo}=analyzeAudio(beat,rate,false);
  assert.ok(Math.abs(tempo.bpm-120)<1);
});
