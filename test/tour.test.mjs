import test from 'node:test';
import assert from 'node:assert/strict';
import { visitPhase, startVisit, resumeVisit, finishVisit, hasVisited, startReview, resumeReview, finishReview, tourSubtitle, tourDiagramElapsed } from '../public/tour.js';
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

test('the tour samples use real tracks, with the Pavane paired with its diagram',async context=>{
  globalThis.window={};
  const audio=new Blob(['music'],{type:'audio/mpeg'});
  const track={id:'pavane',asset:'pavane-mp3',title:'Pavane — Belle qui tient ma vie',resources:[]};
  const manifest={assets:{'pavane-mp3':{id:'pavane-mp3',name:'Pavane.mp3'}},accessToken:'local-test-token',
    themes:{renaissance:{students:[track],show:[]}}};
  context.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='/api/tour')return Response.json(manifest);
    assert.equal(url,'/api/tour/media/pavane-mp3');
    assert.equal(options.headers.Authorization,'Bearer local-test-token');
    return new Response(audio);
  });
  try{
    const api=tourApi();
    const state=await api.state();
    assert.equal(api.identity.role,'student');
    assert.deepEqual(state.courses.flatMap(course=>course.groups),['brunch','renaissance','historical','lycee']);
    const renaissance=state.courses.find(course=>course.groups[0]==='renaissance');
    assert.equal(renaissance.players.students[0].asset,track.asset);
    assert.equal(renaissance.players.students[0].resources[0].kind,'diagram');
    assert.match(renaissance.players.students[0].resources.find(resource=>resource.kind==='pdf').url,/Pavana_francesa\.pdf$/);
    assert.equal(renaissance.players.show[0].asset,track.asset);
    assert.equal((await api.asset(track.asset)).type,'audio/mpeg');
    await assert.rejects(api.asset('unknown-media'));
    assert.equal(api.comment,undefined);
  }finally{delete globalThis.window;}
});

test('each language shows the spoken caption during the diagram demonstration',()=>{
  const phrases={fr:'diagramme synchronisé',es:'diagrama sincronizado',en:'synchronized diagram'};
  for(const [language,phrase] of Object.entries(phrases)){
    const instant=language==='es'?92500:88000;
    assert.equal(visitPhase(0,instant,language).stage,5);
    assert.ok(tourDiagramElapsed(instant,language)>=0);
    assert.ok(tourSubtitle(instant,language).includes(phrase));
    assert.equal(tourSubtitle(120000,language),'');
  }
});

test('the professor can replay without changing the completed public visit',async()=>{
  const local=storage(), session=storage();
  const publicVisit=await startVisit(local,session,null);
  finishVisit(publicVisit,local,session);
  for(let n=0;n<2;n++){
    const review=startReview(session);
    assert.deepEqual(resumeReview(session),review);
    assert.equal(resumeVisit(local,session),null);
    finishReview(session);
    assert.equal(resumeReview(session),null);
    assert.equal(hasVisited(local),true);
    assert.equal(await startVisit(local,session,null),null);
  }
});
