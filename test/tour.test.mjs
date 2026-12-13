import test from 'node:test';
import assert from 'node:assert/strict';
import { visitPhase, startVisit, resumeVisit, finishVisit, hasVisited } from '../public/tour.js';
import { tourApi } from '../public/access.js';

function storage(){
  const entries=new Map();
  return {
    getItem:key=>entries.get(key)??null,
    setItem:(key,value)=>entries.set(key,value),
    removeItem:key=>entries.delete(key)
  };
}

test('the trial unlocks for the last three minutes and ends at five minutes',()=>{
  assert.deepEqual(visitPhase(0,0),{stage:0,remaining:300000,interactive:false});
  assert.deepEqual(visitPhase(0,119999),{stage:7,remaining:180001,interactive:false});
  assert.deepEqual(visitPhase(0,120000),{stage:8,remaining:180000,interactive:true});
  assert.deepEqual(visitPhase(0,299999),{stage:8,remaining:1,interactive:true});
  assert.deepEqual(visitPhase(0,300000),{stage:8,remaining:0,interactive:false});
});

test('a browser can claim the tour once and the same tab can resume it',async()=>{
  const device=storage(),tab=storage();
  const otherTab=storage();
  const locks={request:async(name,claim)=>claim()};
  const [visit,second]=await Promise.all([startVisit(device,tab,locks),startVisit(device,otherTab,locks)]);
  assert.ok(visit);
  assert.equal(second,null);
  assert.equal(hasVisited(device),true);
  assert.deepEqual(resumeVisit(device,tab),visit);
  assert.equal(resumeVisit(device,otherTab),null);
  finishVisit(visit,device,tab);
  assert.equal(resumeVisit(device,tab),null);
  assert.equal(await startVisit(device,tab,locks),null);
  assert.ok(await startVisit(storage(),storage(),locks));
});

test('the four tour groups have sample classes and no live media',async()=>{
  globalThis.window={};
  try{
    const api=tourApi();
    const state=await api.state();
    assert.equal(api.identity.role,'student');
    assert.deepEqual(state.courses.flatMap(course=>course.groups),['brunch','renaissance','historical','lycee']);
    const samples=state.courses.find(course=>course.groups[0]==='renaissance').players.students;
    assert.deepEqual(samples.map(track=>track.title),['Branle d’Écosse','Tourdion','Branle de la Montarde']);
    assert.ok(samples.every(track=>track.resources.some(r=>r.kind==='video')&&track.resources.some(r=>r.kind==='pdf')));
    assert.ok(state.courses.every(course=>course.players.show.length===2));
    assert.equal((await api.asset('exercice-1')).type,'audio/wav');
    await assert.rejects(api.asset('real-course-media'));
    assert.equal(api.comment,undefined);
  }finally{delete globalThis.window;}
});
