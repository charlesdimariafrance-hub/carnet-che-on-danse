import assert from 'node:assert/strict';
import test from 'node:test';
import {AudioDesk} from '../public/audio.js';

test('pause et reprise conservent la position et la boucle active', async t => {
  let render, time=0;
  const state=[];
  const starts=[];
  const source={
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
