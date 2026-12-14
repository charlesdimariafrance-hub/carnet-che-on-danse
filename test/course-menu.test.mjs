import assert from 'node:assert/strict';
import {test} from 'node:test';
import {coursesByMonth} from '../public/course-menu.js';

test('le menu ouvre les archives par mois avec les cours les plus récents en premier',()=>{
  const courses=Array.from({length:480},(_,i)=>({
    id:i,
    date:'2026-'+String(Math.floor(i/40)+1).padStart(2,'0')+'-'+String(i%28+1).padStart(2,'0')
  }));
  courses.push({id:'essai',date:''});
  const months=coursesByMonth(courses);
  assert.equal(months.size,13);
  assert.equal(months.keys().next().value,'2026-12');
  assert.equal(months.get('2026-12').length,40);
  assert.equal(months.get('2026-12')[0].date,'2026-12-28');
  assert.deepEqual(months.get(''),[{id:'essai',date:''}]);
  assert.equal(courses[0].id,0);
});
