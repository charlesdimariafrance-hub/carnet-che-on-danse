export function coursesByMonth(courses) {
  const months=new Map();
  for(const course of [...courses].sort((a,b)=>b.date.localeCompare(a.date))){
    const month=course.date.slice(0,7);
    if(!months.has(month))months.set(month,[]);
    months.get(month).push(course);
  }
  return months;
}
