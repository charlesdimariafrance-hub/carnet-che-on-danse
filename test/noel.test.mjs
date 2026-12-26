import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCourse} from '../lib/data.mjs';
import {cuesOf,lyricsOf,packCourse,packCues,packWords,sungWord,textOf,toResources,unpackCourse,wordsFrom} from '../public/lyrics.js';
import {t} from '../public/i18n.js';
import {danceBeat,danceTime,noelDances,noelDancesFor,noelDiagram,noelFollows,noelEncore,noelLyricsFor,noelOriginFor,noelPage,noelSinging,noelTitle} from '../public/noel-danses.js';

let n=0;const uid=()=>'id-'+(++n);
test('les paroles et les repères traversent le serveur sans perte',()=>{
  const words=wordsFrom(Array.from({length:60},(_,i)=>'l’été déjà là mot'+i).join('\n'));
  words.forEach((word,i)=>{word.start=i*.37;});
  words[3].end=2;
  const asset='a'.repeat(64);
  const course={id:'c',title:'Noël',date:'2026-12-25',players:{students:[{id:'t',asset,
    resources:[...toResources('lyrics',packWords(words),uid),...toResources('cues',packCues([1.5,20.25]),uid)]}],show:[]}};
  const back=unpackCourse(normalizeCourse(JSON.parse(JSON.stringify(packCourse(course))),{[asset]:{id:asset,kind:'audio',duration:200}}));
  const entry=back.players.students[0];
  assert.equal(textOf(lyricsOf(entry)),textOf(words));
  assert.equal(lyricsOf(entry)[3].end,2);
  assert.equal(lyricsOf(entry).at(-1).start,Math.round(words.at(-1).start*100)/100);
  assert.deepEqual(cuesOf(entry),[1.5,20.25]);
  assert.ok(entry.resources.length>3);
});
test('corriger un mot garde les repères des autres',()=>{
  const words=wordsFrom('un deux trois\nquatre');
  words.forEach((word,i)=>{word.start=i;});
  assert.deepEqual(wordsFrom('un DEUX trois\nquatre',words).map(word=>word.start),[0,null,2,3]);
});
test('le mot chanté suit aussi un retour en arrière',()=>{
  const words=wordsFrom('a b');words[0].start=1;words[0].end=2;words[1].start=5;
  assert.deepEqual([.5,1.5,3,5.1,1.2,20].map(time=>sungWord(words,time).index),[-1,0,-1,1,0,-1]);
});
test('les repères de chaque musique commandent la même danse',()=>{
  assert.equal(danceBeat(15,32,[10,20,34],120),16);
  assert.equal(danceBeat(27,32,[10,20,34],120),48);
  assert.equal(danceBeat(2,32,[10,20],120),0);
  for(const beat of [0,7,40,100])assert.ok(Math.abs(danceBeat(danceTime(beat,32,[10,20,34],120),32,[10,20,34],120)-beat)<1e-6);
  assert.deepEqual(noelDancesFor('Cercle Circassien 2').map(d=>d.id),['cercle']);
  assert.deepEqual(noelDancesFor('Cailloux blancs').map(d=>d.id),['chapelloise-doublee','chapelloise']);
  assert.deepEqual(noelDancesFor('Branle de l’Official').map(d=>d.id),['official','official-changement']);
  assert.deepEqual(noelDancesFor('Pavane'),[]);
});
test('les danseurs se déplacent sans saut et restent dans la fenêtre',()=>{
  for(const dance of noelDances.filter(dance=>!dance.page)){
    const diagram=noelDiagram(dance,{bpm:60,end:600},key=>key);
    let previous;
    for(let time=0;time<dance.beats*7;time+=.02){
      const now=diagram.dancers.map(node=>diagram.position(node,time));
      now.forEach((p,i)=>{
        assert.ok(p.x>3&&p.x<97&&p.y>3&&p.y<97);
        if(previous)assert.ok(Math.hypot(p.x-previous[i].x,p.y-previous[i].y)<1,dance.id+' '+time);
      });
      previous=now;
    }
    assert.ok(diagram.figures.length>=dance.figures.length);
  }
});
test('les paroles de Rameau sont calées sur l’enregistrement, et tiennent dans les liens',()=>{
  const words=noelLyricsFor('Forêts paisibles – Rameau',291.41);
  const text=textOf(words);
  assert.equal(text.split('Forêts paisibles').length-1,8);
  const timed=words.filter(word=>word.start!==null);
  assert.ok(words.length-timed.length<8);
  timed.forEach((word,i)=>assert.ok(word.end>word.start&&(!i||word.start>timed[i-1].start&&word.start>=timed[i-1].end-.001),word.text));
  assert.ok(timed[0].start>152&&timed.at(-1).end<291);
  assert.ok(Math.abs(words.find(word=>word.text==='l’innocence').start-216)<1);
  assert.equal(words[sungWord(words,216.5).index].text,'l’innocence');
  assert.ok(noelLyricsFor('Forêts paisibles',200).every(word=>word.start===null));
  assert.deepEqual(noelLyricsFor('Pavane',291.4),[]);
  const entry={resources:toResources('lyrics',packWords(words),uid)};
  assert.equal(textOf(lyricsOf(entry)),text);
});
test('Official avec changement : A recule d’une place, B avance, et A trouve un nouveau B à sa droite',()=>{
  const [fixed,change]=noelDancesFor('Official').map(dance=>noelDiagram(dance,{bpm:60,end:400},key=>key));
  const right=(diagram,index,time)=>{
    const angle=node=>{const p=diagram.position(node,time);return Math.atan2(p.y-50,p.x-50);};
    const own=angle(diagram.dancers[index]);
    return diagram.dancers.filter((_,i)=>i!==index).map(node=>({node,gap:(own-angle(node)+Math.PI*4)%(Math.PI*2)}))
      .sort((a,b)=>a.gap-b.gap)[0].node;
  };
  assert.equal(right(fixed,1,1).index,right(fixed,1,33).index);
  assert.equal(right(change,1,1).index,0);
  assert.equal(right(change,1,33).index,10);
  assert.equal(right(change,1,33).label,'B');
  const middle=change.position(change.dancers[1],29.5),inside=change.position(change.dancers[0],29.5);
  assert.ok(Math.hypot(middle.x-50,middle.y-50)>39&&Math.hypot(inside.x-50,inside.y-50)<39);
});
test('le rond de trois pas suit l’enregistrement de Bolbec, pause instrumentale comprise',()=>{
  const [dance]=noelDancesFor('A Bolbec - Ronde à 3 pas');
  assert.equal(dance.id,'rond');
  const diagram=noelDiagram(dance,{end:266.064},key=>key),node=diagram.dancers[0];
  assert.ok(diagram.timed);
  const refrains=diagram.figures.filter(figure=>figure.name.startsWith('Refrain')).map(figure=>figure.t);
  assert.deepEqual(refrains.map(time=>Math.round(time)),[29,54,79,104,129,146,169,192,215,239]);
  let last;
  for(let time=0;time<266;time+=.01){
    const now=diagram.position(node,time);
    if(last)assert.ok(Math.hypot(now.x-last.x,now.y-last.y)<.6,'saut à '+time);
    last=now;
  }
  const start=diagram.position(node,10.43),after=diagram.position(node,29.29),walked=diagram.position(node,35.4);
  assert.ok(Math.hypot(start.x-after.x,start.y-after.y)<.5);
  const angle=p=>Math.atan2(p.y-50,p.x-50),delta=angle(walked)-angle(after);
  assert.ok(Math.atan2(Math.sin(delta),Math.cos(delta))<-1,'la marche va vers la droite des danseurs');
  assert.ok(!noelDiagram(dance,{end:100},key=>key).timed);
});
test('contredanse et bourrée : calées sur leur enregistrement, libres sur un autre, figures dans l’ordre et traduites',()=>{
  const [bourree]=noelDancesFor("COCANHA - M'an dit Martin"),[contredanse]=noelDancesFor('Rameau - Les sauvages (Forêts paisibles)');
  assert.equal(bourree.id,'bourree');assert.equal(contredanse.id,'contredanse');
  assert.deepEqual(noelDancesFor('Peldrút · Lo quintal e Lo Peiron').map(d=>d.id),['bourree']);
  assert.ok(noelFollows(bourree,179.52)&&!noelFollows(bourree,187.4));
  const [cercle]=noelDancesFor('Cercle circassien 1');
  assert.ok(!noelFollows(cercle,200,noelDiagram(cercle,{end:200},key=>key))&&noelFollows(cercle,200,noelDiagram(cercle,{cues:[4],end:200},key=>key)));
  for(const dance of noelDances.filter(dance=>dance.page)){
    const {figures,page}=noelPage(dance,key=>key);
    assert.match(page,/danse\.html\?d=m:[a-z-]+$/);
    figures.forEach((figure,i)=>assert.ok(figure.t<dance.duration&&(!i||figure.t>figures[i-1].t)));
    for(const {name} of figures)for(const language of ['es','en'])assert.ok(t(name,language),name);
  }
});
test('Official : la danse et le chant suivent les quatre reprises AABB',()=>{
  for(const id of ['official','official-changement']){
    const dance=noelDances.find(dance=>dance.id===id),diagram=noelDiagram(dance,{end:123.67},key=>key);
    assert.ok(diagram.timed);
    let previous=diagram.dancers.map(node=>diagram.position(node,0));
    for(let time=.02;time<115;time+=.02){
      const next=diagram.dancers.map(node=>diagram.position(node,time));
      next.forEach((point,i)=>assert.ok(Math.hypot(point.x-previous[i].x,point.y-previous[i].y)<1,id+' '+time));
      previous=next;
    }
    diagram.figures.forEach((figure,i)=>assert.ok(!i||figure.t>=diagram.figures[i-1].t));
  }
  const text='1. a b c d e f g !\nh i j k l\na b c d e f g,\nm n o p\n\nLa\nla la la !\n\n2. a b c d e\nh i j k\na b c d e\nm n o';
  const sing=noelSinging('Branle de l’Official',123.67),words=sing(text),timed=words.filter(word=>word.start!==null);
  assert.equal(words.filter(word=>word.text==='La').length,4);
  timed.forEach((word,i)=>assert.ok(word.end>word.start&&(!i||word.start>=timed[i-1].end-.02),word.text+' '+word.start));
  assert.ok(Math.abs(timed[0].start-.27)<.01);
  assert.equal(sing('un seul vers'),null);
  assert.equal(noelSinging('Branle de l’Official',200),null);
});

test('la carte propose les lieux choisis pour les danses de Noël',()=>{
  assert.equal(noelOriginFor('Chapelloise'),'Chapelle-des-Bois');
  assert.equal(noelOriginFor('Cercle circassien'),'France');
  assert.equal(noelOriginFor('Forêts paisibles – Rameau'),'Paris');
  assert.equal(noelOriginFor("Cocanha – M'an dit Martin"),'Berry');
  assert.equal(noelOriginFor("Branle de l'Official"),'');
  assert.equal(noelOriginFor('Pavane'),'');
});

test('sur la quatrième reprise de l’Official, le premier couplet et le refrain reviennent',()=>{
  const verse='a b c d\ne f\ng h i\nj k',refrain='l\nm n o',name="Branle de l'Official";
  const words=noelSinging(name,123.67)([verse,refrain,verse,verse].join('\n\n'));
  const all=noelEncore(name,123.67,words),added=all.slice(words.length);
  assert.equal(added.length,words.length/3);
  assert.deepEqual(added.map(word=>word.text),words.slice(0,added.length).map(word=>word.text));
  assert.ok(Math.abs(added[0].start-82.7)<1.5);
  assert.ok(added.every((word,index)=>word.end<=123.67&&(!index||word.start>=added[index-1].start)));
  assert.ok(added[0].line>words.at(-1).line);
  assert.equal(noelEncore(name,123.67,all),all);
  assert.equal(noelEncore('Pavane',123.67,words),words);
  assert.equal(noelEncore(name,123.67,words.slice(0,5)).length,5);
});

test('les deux cercles circassiens suivent la musique relevée par le professeur',()=>{
  const dance=noelDances.find(item=>item.id==='cercle'),sections=(name,end,cues=[])=>
    noelDiagram(dance,{end,name,cues},value=>value).figures.filter(figure=>figure.section).map(figure=>figure.t);
  const macadam=sections("Macadam' pyjama (Cercle circassien)",215.4),plard=sections('cercle',264.3);
  assert.equal(macadam[0],2.4);assert.ok(Math.abs(macadam[1]-30.8)<.1);assert.ok(macadam.length>=7);
  assert.equal(plard[0],4.8);assert.ok(Math.abs(plard[1]-31.5)<.1);
  assert.equal(sections('cercle',264.3,[6,33,60])[0],6);
  assert.deepEqual(noelDancesFor('cercle').map(item=>item.id),['cercle']);
  assert.equal(noelTitle('cercle',264.3),'Cercle de Monsieur Plard, à Gennetines');
  assert.equal(noelTitle('Cercle circassien',264.3),'Cercle circassien');
});

test('la Chapelloise sur Cailloux blancs reste carrée jusqu’à la fin',()=>{
  const starts=noelDiagram(noelDances.find(item=>item.id==='chapelloise'),{end:318.07,name:'Cailloux blancs (Chapelloise) (1)'},value=>value)
    .figures.filter(figure=>figure.section).map(figure=>figure.t);
  assert.equal(starts[0],7.73);
  assert.equal(Math.floor(starts[2]),37);
  assert.ok(Math.abs(starts[12]-184.96)<.05);
  assert.ok(starts.length>=20);
});

test('la Chapelloise doublée fait un tour de 0:07 à 0:37 et enchaîne sans saut',()=>{
  const dance=noelDances.find(item=>item.id==='chapelloise-doublee');
  const make=cues=>noelDiagram(dance,{end:306.4,name:'La perdue (chapelloise) DUO BONNIN CAMPIN(1)',cues},value=>value);
  const starts=diagram=>diagram.figures.filter(figure=>figure.section).map(figure=>figure.t);
  assert.equal(starts(make([]))[0],7.06);
  assert.equal(Math.floor(starts(make([]))[1]),37);
  assert.deepEqual(starts(make([37.6])),starts(make([])));
  assert.deepEqual(starts(make([7.4,37.6])),starts(make([])));
  const diagram=make([]),nodes=[...diagram.nodes.values()],step=60/127.3/20;
  for(let time=7.06;time<70;time+=step)for(const node of nodes){
    const from={...diagram.position(node,time)},to=diagram.position(node,time+step);
    assert.ok(Math.hypot(to.x-from.x,to.y-from.y)<1.2,`${node.id} saute à ${time}`);
  }
});

test('la bourrée annonce A et B, le mot français avant sa traduction',()=>{
  const names=noelPage(noelDances.find(item=>item.id==='bourree'),value=>value).figures.map(figure=>figure.name);
  assert.equal(names[0],'A1 · Avant-deux');
  assert.equal(names[1],'B1 · Croisé');
  assert.equal(names[10],'A6 · Serpentine, la femme devant');
  assert.equal(names.at(-1),'A8 · Quatre serpentines, la femme devant');
});
