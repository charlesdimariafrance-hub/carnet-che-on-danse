export const markColors = ['#a8262f','#285d8b','#52704d','#8b5a2b','#72508a','#147473','#a03e72','#666322'];

export function trackBarSlots(markers) {
  const slots=Array(8).fill(null), remaining=[];
  for(const mark of markers){
    const slot=Number(/^bar-([1-8])-/.exec(mark.id)?.[1])-1;
    if(Number.isNaN(slot)||slots[slot])remaining.push(mark);
    else slots[slot]=mark;
  }
  return {slots:slots.map(mark=>mark??remaining.shift()??null),remaining};
}

export function practiceRange(item, duration, start, markers, mode, useTeacherLoop) {
  const end=item.end ?? duration;
  const limit=start<end ? end : duration;
  if(useTeacherLoop && item.practice?.loop){
    const [a,b]=item.practice.loop;
    if(a>=0 && b-a>=.1 && b<=duration) return {start:a,end:b,loop:true};
  }
  const next=markers.reduce((boundary,mark)=>mark.at>start+.05?Math.min(boundary,mark.at):boundary,limit);
  return {start,end:mode?next:limit,loop:mode==='loop'};
}

export function practicePosition(session, now) {
  const elapsed=Math.max(0,now-session.at)*session.rate;
  const position=session.offset+elapsed;
  return session.loop && position>=session.end ?
    session.start+(position-session.end)%(session.end-session.start) : Math.min(session.end,position);
}
