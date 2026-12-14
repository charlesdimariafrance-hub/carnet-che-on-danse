export function coursePart(course, track) {
  if(!track)return course;
  return course?.players[track.key]?.find(entry=>entry.id===track.id);
}

export function courseFields(...keys) {
  return {
    read:record=>Object.fromEntries(keys.map(key=>[key,record[key]])),
    write(record,values){
      for(const key of keys){
        if(Array.isArray(record[key])&&Array.isArray(values[key])){
          record[key].splice(0,record[key].length,...structuredClone(values[key]));
        }else record[key]=structuredClone(values[key]);
      }
    }
  };
}

export function practiceFields(...keys) {
  const fields=courseFields(...keys);
  return {
    read:entry=>fields.read(entry.practice??{}),
    write(entry,values){fields.write(entry.practice??={},values);}
  };
}

export function resourceKindFields(kind) {
  return {
    read:entry=>entry.resources.filter(resource=>resource.kind===kind),
    write(entry,rows){
      const index=entry.resources.findIndex(resource=>resource.kind===kind);
      const next=entry.resources.filter(resource=>resource.kind!==kind);
      next.splice(index<0?next.length:index,0,...structuredClone(rows));
      entry.resources.splice(0,entry.resources.length,...next);
    }
  };
}

export function courseWithEdit(course,track,fields,values) {
  const copy=structuredClone(course);
  fields.write(coursePart(copy,track),values);
  return copy;
}

export function visiblePracticeLoop(entry,teacher) {
  return teacher||entry.practice?.loopShared!==false?entry.practice?.loop:null;
}
