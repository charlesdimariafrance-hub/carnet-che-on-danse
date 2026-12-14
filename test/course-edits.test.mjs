import assert from 'node:assert/strict';
import {test} from 'node:test';
import {courseWithEdit,courseFields,practiceFields,resourceKindFields,visiblePracticeLoop} from '../public/course-edits.js';

const target={key:'students',id:'track'};
const makeCourse=()=>({id:'class',revision:4,players:{students:[{
  id:'track',origin:'Paris',practice:{loop:[2,4],bpm:100,phase:.08},
  resources:[{kind:'diagram',url:'https://example.com/one'},{kind:'pdf',url:'https://example.com/book'}]
}],show:[]}});

test('Appliquer enregistre le réglage isolé sur la dernière version enregistrée',()=>{
  const stored=makeCourse();
  const draft=structuredClone(stored);
  draft.players.students.push({id:'nouveau-morceau'});
  draft.players.students[0].origin='Lyon';
  const settings=practiceFields('loop','loopShared');
  const edited=courseWithEdit(stored,target,settings,{loop:[1,5],loopShared:false});
  assert.equal(edited.revision,4);
  assert.equal(edited.players.students.length,1);
  assert.equal(edited.players.students[0].origin,'Paris');
  assert.deepEqual(edited.players.students[0].practice,{loop:[1,5],loopShared:false,bpm:100,phase:.08});
  assert.deepEqual(visiblePracticeLoop(edited.players.students[0],true),[1,5]);
  assert.equal(visiblePracticeLoop(edited.players.students[0],false),null);
  settings.write(draft.players.students[0],settings.read(edited.players.students[0]));
  assert.equal(draft.players.students.length,2);
  assert.equal(draft.players.students[0].origin,'Lyon');
  assert.deepEqual(stored.players.students[0].practice.loop,[2,4]);
});

test('Appliquer un livre ou un lieu laisse les autres ressources en place',()=>{
  const stored=makeCourse();
  const pdf=resourceKindFields('pdf');
  const edited=courseWithEdit(stored,target,pdf,[{kind:'pdf',url:'https://example.com/new'}]);
  assert.deepEqual(edited.players.students[0].resources,[
    {kind:'diagram',url:'https://example.com/one'},{kind:'pdf',url:'https://example.com/new'}
  ]);
  const map=courseWithEdit(edited,target,courseFields('origin'),{origin:'Lyon'});
  assert.equal(map.players.students[0].origin,'Lyon');
  assert.deepEqual(map.players.students[0].resources,edited.players.students[0].resources);
});
