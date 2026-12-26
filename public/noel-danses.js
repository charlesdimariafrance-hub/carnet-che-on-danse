/* Danses de la classe « Noël en France » du 25 décembre 2026.
   Chaque danse est décrite en temps (un pas = un temps) sur un cycle ; les repères propres à chaque
   musique disent à quel instant commence chaque reprise. Rôles A et B, vue d'en haut. */
const TAU=Math.PI*2;
const ramp=(b,a,z)=>{const k=Math.max(0,Math.min(1,(b-a)/(z-a)));return k*k*(3-2*k)};
const seq=(b,p)=>{for(let i=1;i<p.length;i++)if(b<=p[i][0])return p[i-1][1]+(p[i][1]-p[i-1][1])*ramp(b,p[i-1][0],p[i][0]);return p[p.length-1][1]};
const at=(a,r,f)=>({x:Math.cos(a)*r,y:Math.sin(a)*r,f});
const mix=(p,q,k)=>({x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k,f:k<.5?p.f:q.f});
/* Vu d'en haut : angle croissant = sens horaire = vers la gauche d'un danseur face au centre. */
const poses={
chapelloise(b,c){const s=TAU/8,tr=-.55*(b<8?b/8:b<16?(16-b)/8:0),gap=b<16?.14:seq(b,[[16,.14],[18,.095],[20,.14],[24,.14],[26,.095],[28,.14]]),sw=ramp(b,20,24)*(1-ramp(b,28,32)),e=ramp(b,28,32),pass=Math.sin(Math.PI*ramp(b,20,24))*.13;
 return Array.from({length:16},(_,i)=>{const A=i%2===0,n=i>>1,a=n*s+tr+(A?-1:1)*(c+e)*s/2+(A?pass:-pass),r=.88+(A?-1:1)*gap*(1-2*sw),ccw=a-Math.PI/2;
 let f=b<4||(b>=12&&b<16)||b>31?ccw:b<16?ccw+Math.PI:((A?1:0)^(b>=22?1:0))?a:a+Math.PI;return{...at(a,r,f),r:A?'A':'B'}})},
cercle(b,c){const s=TAU/12,P=4*s,io=(z)=>Math.sin(Math.PI*Math.max(0,Math.min(1,(b-z)/8)))*.5;
 return Array.from({length:12},(_,i)=>{const A=i%2===1,a=i*s+c*((A?s:-s)-P),m=a+(A?s/2:-s/2);let r=1;if(b<8)r-=io(0);else if(b<16)r-=io(8);else if(b<24&&!A)r-=io(16);else if(b>=24&&A)r=1-.5*ramp(b,24,28);
 let p=at(a,r,a+Math.PI);const th=m+(A?Math.PI:0)+Math.max(0,b-32)/16*TAU*3,ce=at(m,.92,0),w={x:ce.x+Math.cos(th)*.12,y:ce.y+Math.sin(th)*.12,f:th+Math.PI};
 const q=m-P*Math.max(0,Math.min(1,(b-48)/16)),pr=at(q,A?.8:1.02,q-Math.PI/2),ez=q+(A?s/2:-s/2),fin=at(ez,1,ez+Math.PI);
 if(b>=28)p=mix(p,w,ramp(b,28,32));if(b>=47)p=mix(p,pr,ramp(b,47,49));if(b>=61)p=mix(p,fin,ramp(b,61,64));return{...p,r:A?'A':'B',h:b<16||b>63.5}})}
};

/* Chapelloise doublée : 8 pas en avant et 8 à reculons, puis retour ; trois changements de côté, puis on change de partenaire. */
poses['chapelloise-doublee']=(b,c)=>{
  const s=TAU/8,u=Math.max(0,b-32),turn=Math.min(3,Math.floor(u/8)),v=Math.min(8,u-turn*8);
  const travel=-1.1*(b<16?b/16:b<32?(32-b)/16:0),cross=ramp(v,4,8),last=turn===3;
  const gap=b<32?.14:seq(v,[[0,.14],[2,.095],[4,.14]]),swapped=turn%2?1-cross:cross;
  const pass=last?0:Math.sin(Math.PI*cross)*.13*(turn%2?-1:1),next=last?cross:0;
  const outside=(turn%2===1)!==(!last&&v>=6);
  return Array.from({length:16},(_,i)=>{
    const A=i%2===0,side=A?-1:1;
    const a=(i>>1)*s+travel+side*(c+next)*s/2-side*pass,ahead=a-Math.PI/2;
    const f=b<8||b>=24&&b<32||b>63?ahead:b<32?ahead+Math.PI:A!==outside?a:a+Math.PI;
    return {...at(a,.88+side*gap*(1-2*swapped),f),r:A?'A':'B'};
  });
};

const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const face=(from,to,k)=>from+wrapAngle(to-from)*k;
/* Branle de l'Official : doubles et simples communs aux deux versions, puis la cadence (temps 28 à 32).
   B est à la droite de A. Sans changement : B saute sur place, A se tourne vers sa droite (Arbeau).
   Avec changement : face à face, A passe par l'extérieur (sens inverse des aiguilles d'une montre),
   B par l'intérieur (sens des aiguilles), puis A rouvre les bras vers le B suivant. */
const official=change=>(b,c)=>{
  const slot=TAU/12,travel=c*2.4+seq(b,[[0,0],[4,.8],[8,0],[12,.8],[16,0]])+
    [0,1,2,3,4,5].reduce((sum,i)=>sum+.4*ramp(b,16+2*i,18+2*i),0);
  const crossing=ramp(b,28,31),swell=Math.sin(Math.PI*crossing);
  const dancers=Array.from({length:12},(_,i)=>{
    const B=i%2===0,way=B?1:-1,a=(i+travel+(change?way*(c+crossing):0))*slot;
    return {...at(a,1+(change?(B?-.27:.13):(B?-.1:0))*swell,a+Math.PI),r:B?'B':'A'};
  });
  const turned=ramp(b,27.5,28.5)*(1-ramp(b,31,32));
  return dancers.map((dancer,i)=>{
    const partner=dancers[i%2?i-1:i+1];
    const toward=Math.atan2(partner.y-dancer.y,partner.x-dancer.x);
    return {...dancer,f:face(dancer.f,toward,turned*(change||dancer.r==='A'?1:0))};
  });
};
poses.official=official(false);
poses['official-changement']=official(true);

/* Rond de trois pas : couplet = six va-et-vient de 8 temps (côté, croisé, côté, joint, à droite puis à gauche),
   refrain = huit pas marchés vers la droite sur 16 temps, mains levées. Le nez regarde un peu vers où l'on va. */
poses.rond=(b,c)=>{
  const slot=TAU/12,steps=[[0,0],[1,.3],[2,.5],[3,.8],[4,.8]];
  const within=b%8,side=within<4?seq(within,steps):.8-seq(within-4,steps);
  const walk=b<48?0:Math.floor((b-48)/2)*.35+.35*ramp((b-48)%2,0,1.7);
  const lean=b>=48?.62*ramp(b,48,49)*(1-ramp(b,63,64)):
    within<4?.4*ramp(within,0,.6)*(1-ramp(within,3.4,4)):-.4*ramp(within,4,4.6)*(1-ramp(within,7.4,8));
  return Array.from({length:12},(_,i)=>{
    const a=(i-c*2.8-walk-(b<48?side:0))*slot,inward=a+Math.PI;
    return {...at(a,1,inward+lean*TAU/4),r:''};
  });
};

/* Enregistrement de l'Official de 2 min 04 : quatre reprises AABB de 48 temps ; un instant relevé tous les huit temps.
   La danse fait 32 temps (doubles sur AA, simples et cadence sur B) : au second B, on reprend au temps 16. */
const officialRecording={duration:123.67,marks:[.27,4.88,9.44,14,18.59,23.14,27.69,32.26,36.85,41.43,46.04,50.62,55.2,59.76,64.34,
  68.99,73.67,78.27,82.87,87.55,92.21,96.84,101.44,106.05,110.68]};
const officialAnchors=officialRecording.marks.map((time,index)=>{
  const turn=Math.floor(index/6),step=index%6;
  return step===4?[time,turn*64+48,turn*64+32]:step===5?[time,turn*64+56]:[time,turn*64+step*8];
});
/* Une danse peut avoir plusieurs séquences : ajouter une ligne avec le même « match » suffit. */
/* Chapelloise : premier tour indiqué par le professeur (0:07 à 0:37). Cailloux blancs : pulsation mesurée, stable jusqu'à la fin. */
const chapelloiseTurns=[{match:/la perdue/,duration:306,start:7.06,bpm:127.3},{match:/cailloux? blancs?/,duration:318,start:7.73,bpm:130}];
export const noelDances=[
  {id:'official',title:"Official · chacun garde sa place (Arbeau)",match:/\bofficial|\bofficiel|ding\s*dong/,recordings:[{duration:officialRecording.duration,anchors:officialAnchors}],beats:32,bpm:120,figures:[
    [0,'Double à gauche, double à droite'],[8,'Double à gauche, double à droite'],[16,'Six simples à gauche'],
    [28,'Pied en l’air gauche, droit, pieds joints : A soutient B, qui saute sur place']]},
  {id:'official-changement',title:"Official · avec changement de voisin",match:/\bofficial|\bofficiel|ding\s*dong/,recordings:[{duration:officialRecording.duration,anchors:officialAnchors}],beats:32,bpm:120,figures:[
    [0,'Double à gauche, double à droite'],[8,'Double à gauche, double à droite'],[16,'Six simples à gauche'],
    [28,'Pied en l’air gauche, droit, petit saut : A passe dehors, B dedans, face à face'],
    [31,'A rouvre les bras et prend la main du B suivant']]},
  {id:'cercle',title:'Cercle circassien',match:/circassi|\bcercle\b|plard/,beats:64,bpm:116,
    /* premier tour et tempo relevés par le professeur : Macadam' pyjama (0:02 à 0:30), Monsieur Plard (0:04 à 0:31) */
    turns:[{match:/macadam/,duration:215,start:2.4,bpm:135.1},{match:/\bcercle\b|plard/,duration:264,start:4.8,bpm:143.7}],figures:[
    [0,'Tous au centre et retour, deux fois'],[16,'B au centre et retour'],[24,'A au centre, puis vers le B de gauche'],
    [32,'Tourner à deux'],[48,'Promenade, B à l’extérieur'],[61,'Reformer le cercle']]},
  {id:'chapelloise-doublee',title:'Chapelloise · doublée (64 temps)',match:/chapell?oise|la perdue|cailloux? blancs?/,beats:64,bpm:128,turns:chapelloiseTurns,figures:[
    [0,'Huit pas en avant'],[8,'Huit pas à reculons'],[16,'Revenir : huit pas en avant'],[24,'Huit pas à reculons'],
    [32,'Petit saut, on revient, on change de côté'],[40,'Petit saut, on revient, on change de côté'],
    [48,'Petit saut, on revient, on change de côté'],[56,'Petit saut, on revient, on change de partenaire']]},
  {id:'chapelloise',title:'Chapelloise · séquence 1',match:/chapell?oise|la perdue|cailloux? blancs?/,beats:32,bpm:114,turns:chapelloiseTurns,figures:[
    [0,'Quatre pas en avant, demi-tour'],[4,'Quatre pas à reculons'],[8,'Revenir de la même façon'],
    [16,'Vers l’autre, puis on s’écarte'],[20,'Changer de place'],[24,'Vers l’autre, puis on s’écarte'],
    [28,'B passe sous le bras, A avance']]},
  {id:'rond',title:'Rond de trois pas',match:/(ronds?|rondes?)\s+(a|de|aux|des)\s+(3|trois)\s+pas|bolbec/,beats:64,bpm:160,figures:[
    [0,'Couplet · six va-et-vient : côté, croisé, côté, joint, à droite puis à gauche'],[48,'Refrain · huit pas marchés à droite, les mains se lèvent']],
    recordings:[{duration:266.06,anchors:[[10.43,0],[29.3,48],[35.4,64],[54.3,112],[60.4,128],[79.35,176],[85.47,192],[104.4,240],
      [110.45,256],[129.35,304],[135.4,320],[144.1,344],[145.9,368,344],[151.7,384],[169.1,432],[174.9,448],[192.3,496],[198.1,512],
      [215.4,560],[221.25,576],[238.6,624],[244.8,640]]}]},
  /* Danses dessinées par Charles-Stuart dans l'Atelier, calées sur un enregistrement précis (durée en secondes) :
     la page de l'Atelier les montre, le Player la pilote. figures = [seconde, nom]. */
  {id:'contredanse',title:'Contredanse · Les Sauvages',match:/contredanse|forets? paisibles?|indes galantes|les sauvages/,
    page:'https://atelier-choregraphie.vercel.app/danse.html?d=m:contredanse-les-sauvages',duration:291.45,figures:[
    [40.24,"Traverser et revenir"],
    [59.80,"Tours, dans un sens puis dans l’autre"],
    [70.45,"Dos-à-dos"],
    [76.16,"Chaîne anglaise et conversion"],
    [85.50,"Traverser et revenir"],
    [104.98,"Tours, dans un sens puis dans l’autre"],
    [115.77,"Dos-à-dos"],
    [121.52,"Chaîne anglaise et conversion"],
    [130.70,"Traverser et revenir"],
    [149.73,"Tours, dans un sens puis dans l’autre"],
    [160.17,"Dos-à-dos"],
    [165.79,"Chaîne anglaise et conversion"],
    [174.94,"Traverser et revenir"],
    [194.79,"Tours, dans un sens puis dans l’autre"],
    [205.69,"Dos-à-dos"],
    [211.52,"Chaîne anglaise et conversion"],
    [220.94,"Traverser et revenir"],
    [240.97,"Tours, dans un sens puis dans l’autre"],
    [251.93,"Dos-à-dos"],
    [257.78,"Chaîne anglaise et conversion"],
    [267.28,"Dernier refrain : traverser et revenir"]]},
  {id:'bourree',title:'Bourrée du Berry',match:/\bbourrees?\b|cocanha|m['\s]?an dit martin|peldrut|lo quintal|peiron/,
    page:'https://atelier-choregraphie.vercel.app/danse.html?d=m:bourree-du-berry',duration:179.5,parts:true,figures:[
    [2.88,"Avant-deux"],
    [14.75,"Croisé"],
    [26.51,"Balancé, échange"],
    [38.25,"Chaîne"],
    [50.01,"Avant-deux"],
    [61.70,"Dos-à-dos"],
    [73.30,"Avant-deux"],
    [84.89,"Épingle à cheveux"],
    [96.44,"Ronde, sens horaire"],
    [108.16,"Ronde, sens anti-horaire"],
    [119.84,"Serpentine, la femme devant"],
    [131.66,"Croisés mussés"],
    [143.30,"Dos-à-dos"],
    [155.00,"Croisés mussés"],
    [166.74,"Quatre serpentines, la femme devant"]]},
];
const plain=text=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[’]/g,"'").toLowerCase();
export const noelDancesFor=name=>noelDances.filter(dance=>dance.match.test(plain(name)));
/* Lieu montré sur la carte tant que le professeur n'en a pas saisi un autre. « France » : sans lieu précis. */
const origins={cercle:'France',chapelloise:'Chapelle-des-Bois',contredanse:'Paris',bourree:'Berry'};
export const noelOriginFor=name=>noelDancesFor(name).map(dance=>origins[dance.id]).find(Boolean)??'';
/* Une danse de l'Atelier ne suit le Player que sur l'enregistrement pour lequel elle a été calée ;
   sur une autre musique, elle avance avec sa propre horloge. */
export const noelFollows=(dance,duration,diagram)=>
  dance.page?Math.abs(dance.duration-duration)<2:Boolean(diagram.cues.length||diagram.timed);
export const noelPage=(dance,t)=>({page:dance.page,name:t(dance.title),duration:Infinity,
    /* parts : la musique alterne A et B, un par figure ; le numéro dit combien on en a dansé */
  figures:dance.figures.map(([time,name],index)=>({t:time,name:(dance.parts?'AB'[index%2]+(1+(index>>1))+' · ':'')+t(name)}))});

/* Repères déjà relevés pour un enregistrement précis : [seconde, temps de danse].
   Entre deux repères le temps avance régulièrement ; un saut de temps compte des va-et-vient en moins. */
const timelineBeat=(anchors,time)=>{
  if(time<=anchors[0][0])return anchors[0][1];
  const index=anchors.findIndex(([at])=>at>time);
  if(index<0)return anchors.at(-1)[1];
  const [t0,b0]=anchors[index-1],[t1,b1,end=b1]=anchors[index];
  return Math.min(end-1e-6,b0+(time-t0)/(t1-t0)*(end-b0));
};
const timelineTime=(anchors,beat)=>{
  for(let i=1;i<anchors.length;i++){
    const [t0,b0]=anchors[i-1],[t1,b1,end=b1]=anchors[i];
    if(beat>=b0&&beat<end)return t0+(beat-b0)/(end-b0)*(t1-t0);
  }
  return null;
};

/* Position dans la danse, en temps comptés depuis la première reprise. */
export function danceBeat(time,beats,cues,bpm,phase=0) {
  const steady=beats*60/bpm;
  if(!cues.length)return Math.max(0,time-phase)*bpm/60;
  if(time<cues[0])return 0;
  let index=cues.length-1;
  while(cues[index]>time)index--;
  const gap=index<cues.length-1?cues[index+1]-cues[index]:index?cues[index]-cues[index-1]:steady;
  return (index+(time-cues[index])/gap)*beats;
}
export function danceTime(beat,beats,cues,bpm,phase=0) {
  if(!cues.length)return phase+beat*60/bpm;
  const cycle=Math.floor(beat/beats),last=cues.length-1;
  const gap=cycle<last?cues[cycle+1]-cues[cycle]:last?cues[last]-cues[last-1]:beats*60/bpm;
  return cues[Math.min(cycle,last)]+(Math.max(0,cycle-last)+beat%beats/beats)*gap;
}

/* Le morceau noté « cercle » dans le cours de Noël. */
export const noelTitle=(title,duration=0)=>plain(title).trim()==='cercle'&&Math.abs(duration-264)<2?'Cercle de Monsieur Plard, à Gennetines':title;

export function noelDiagram(dance,{cues=[],bpm,phase=0,end=0,name=''},t) {
  const turn=dance.turns?.find(item=>item.match.test(plain(name))&&Math.abs(item.duration-end)<2);
  const tempo=bpm||turn?.bpm||dance.bpm;
  const pose=poses[dance.id];
  const dancers=pose(0,0).map((dancer,index)=>({id:'d'+index,index,size:3.6,keys:[],
    label:dancer.r,color:dancer.r!=='B'?'#a8262f':'#285d8b'}));
  let current=[...cues],lastTime=NaN,cached;
  const recording=dance.recordings?.find(({duration})=>Math.abs(duration-end)<.6)?.anchors;
  /* morceau déjà calé : une ou deux marques isolées ne le dérèglent pas ; à partir de trois, celles du professeur comptent */
  const preset=()=>Boolean(turn)&&current.length<3;
  const starts=()=>preset()?[turn.start]:current,pace=()=>preset()?turn.bpm:tempo;
  const beatAt=time=>recording&&!current.length?timelineBeat(recording,time):danceBeat(time,dance.beats,starts(),pace(),phase);
  const timeAt=beat=>recording&&!current.length?timelineTime(recording,beat):danceTime(beat,dance.beats,starts(),pace(),phase);
  const diagram={name:dance.title,duration:Infinity,nodes:new Map(dancers.map(node=>[node.id,node])),dancers,figures:[],
    position(node,time){
      if(time!==lastTime){
        const beat=beatAt(time);
        cached=pose(beat%dance.beats,Math.floor(beat/dance.beats));
        lastTime=time;
      }
      const {x,y,f}=cached[node.index];
      return {x:50+x*39,y:50+y*39,angle:Math.atan2(Math.cos(f),Math.sin(f))*180/Math.PI};
    },
    get cues(){return current;},
    get timed(){return preset()||Boolean(recording)&&!current.length;},
    setCues(next){
      current=[...next].sort((a,b)=>a-b);
      lastTime=NaN;
      const figures=[];
      for(let cycle=0;cycle<60;cycle++){
        const start=timeAt(cycle*dance.beats);
        if(start!==null&&start>=Math.max(end-2,1))break;
        dance.figures.forEach(([beat,name],index)=>{
          const at=timeAt(cycle*dance.beats+beat);
          if(at!==null)figures.push({t:at,name:(index?'':(cycle+1)+' · ')+t(name),section:!index});
        });
      }
      diagram.figures=figures.filter(figure=>!end||figure.t<end);
      return diagram.figures;
    }};
  diagram.setCues(current);
  return diagram;
}

/* Rameau, Les Indes galantes, « Les Sauvages » ; livret de Louis Fuzelier (mort en 1752), domaine public.
   Texte tel qu'il est chanté (les reprises de la partition comprises), un vers par ligne.
   Mot : [ligne, texte, début, fin] en secondes, pour l'enregistrement de 4 min 51 : tout est joué
   sans chant jusqu'à 2 min 32, puis refrain, refrain, retraites, refrain, asiles, refrain. */
const sauvages={duration:291.45,words:[
  [0,"Forêts",152.98,153.68],[0,"paisibles,",153.68,154.9],
  [1,"Forêts",155.75,156.27],[1,"paisibles,",156.27,157.66],
  [2,"Jamais",157.85,159.09],[2,"un",159.09,159.43],[2,"vain",159.43,159.79],[2,"désir",159.79,160.5],[2,"ne",160.5,160.84],[2,"trouble",160.84,161.19],[2,"ici",161.19,161.89],[2,"nos",161.89,162.24],[2,"cœurs.",162.24,162.96],
  [3,"S’ils",163.68,164.37],[3,"sont",164.37,164.72],[3,"sensibles,",164.72,166.09],
  [4,"S’ils",166.44,167.11],[4,"sont",167.11,167.46],[4,"sensibles,",167.46,168.71],
  [5,"Fortune,",168.89,170.31],[5,"ce",170.67,171.0],[5,"n’est",171.0,171.34],[5,"pas",171.34,171.7],[5,"au",171.7,172.06],[5,"prix",172.06,172.42],[5,"de",172.42,172.78],[5,"tes",172.78,173.32],[5,"faveurs.",173.32,174.59],
  [7,"Forêts",175.46,176.14],[7,"paisibles,",176.14,177.38],
  [8,"Forêts",178.23,178.77],[8,"paisibles,",178.77,180.2],
  [9,"Jamais",180.38,181.6],[9,"un",181.6,181.95],[9,"vain",181.95,182.31],[9,"désir",182.31,183.02],[9,"ne",183.02,183.37],[9,"trouble",183.37,183.73],[9,"ici",183.73,184.45],[9,"nos",184.45,184.81],[9,"cœurs.",184.81,185.53],
  [10,"S’ils",186.22,186.92],[10,"sont",186.92,187.27],[10,"sensibles,",187.27,188.66],
  [11,"S’ils",189.01,189.73],[11,"sont",189.73,190.09],[11,"sensibles,",190.09,191.34],
  [12,"Fortune,",191.52,192.96],[12,"ce",193.31,193.67],[12,"n’est",193.67,194.03],[12,"pas",194.03,194.4],[12,"au",194.4,194.77],[12,"prix",194.77,195.13],[12,"de",195.13,195.49],[12,"tes",195.49,196.03],[12,"faveurs.",196.03,197.29],
  [14,"Dans",197.65,198.41],[14,"nos",198.41,198.8],[14,"retraites,",198.8,200.28],
  [15,"Dans",200.64,201.36],[15,"nos",201.36,201.73],[15,"retraites,",201.73,203.21],
  [16,"Grandeur,",203.57,204.67],[16,"ne",204.67,205.03],[16,"viens",205.03,205.38],[16,"jamais",205.38,206.1],
  [17,"offrir",206.1,206.82],[17,"tes",206.82,207.17],[17,"faux",207.17,207.53],[17,"attraits",207.53,208.63],[17,"!"],
  [18,"Ciel",209.35,210.07],[18,"!"],[18,"Ciel",210.79,211.53],[18,"!"],
  [19,"tu",212.28,213.02],[19,"les",213.02,213.58],[19,"as",213.58,213.76],[19,"faites",213.76,214.87],
  [20,"Pour",215.23,215.9],[20,"l’innocence",215.9,217.75],[20,"et",218.45,218.8],[20,"pour",218.8,219.34],[20,"la",219.34,219.52],[20,"paix.",219.52,220.59],
  [22,"Forêts",221.46,222.14],[22,"paisibles,",222.14,223.33],
  [23,"Forêts",224.22,224.72],[23,"paisibles,",224.72,226.2],
  [24,"Jamais",226.39,227.63],[24,"un",227.63,227.97],[24,"vain",227.97,228.33],[24,"désir",228.33,229.03],[24,"ne",229.03,229.37],[24,"trouble",229.37,229.72],[24,"ici",229.72,230.43],[24,"nos",230.43,230.81],[24,"cœurs.",230.81,231.53],
  [25,"S’ils",232.2,232.9],[25,"sont",232.9,233.24],[25,"sensibles,",233.24,234.63],
  [26,"S’ils",234.96,235.68],[26,"sont",235.68,236.04],[26,"sensibles,",236.04,237.27],
  [27,"Fortune,",237.45,238.85],[27,"ce",239.19,239.55],[27,"n’est",239.55,239.91],[27,"pas",239.91,240.26],[27,"au",240.26,240.61],[27,"prix",240.61,240.94],[27,"de",240.94,241.28],[27,"tes",241.28,241.8],[27,"faveurs.",241.8,242.94],
  [29,"Jouissons",243.28,245.3],[29,"dans",245.3,245.92],[29,"nos",245.92,246.57],[29,"asiles,",246.57,248.3],
  [30,"Jouissons",248.64,250.64],[30,"des",250.64,251.29],[30,"biens",251.29,252.01],[30,"tranquilles",252.01,253.79],[30,"!"],
  [31,"Ah",254.17,255.27],[31,"!"],[31,"peut-on",255.63,257.09],[31,"être",257.09,258.39],[31,"heureux",258.39,259.67],
  [32,"Quand",260.02,260.76],[32,"on",260.76,261.46],[32,"forme",261.46,262.92],[32,"d’autres",262.92,264.38],[32,"vœux",264.38,265.47],[32,"?"],
  [34,"Forêts",267.81,268.52],[34,"paisibles,",268.52,269.76],
  [35,"Forêts",270.65,271.18],[35,"paisibles,",271.18,272.61],
  [36,"Jamais",272.78,274.02],[36,"un",274.02,274.38],[36,"vain",274.38,274.74],[36,"désir",274.74,275.44],[36,"ne",275.44,275.8],[36,"trouble",275.8,276.15],[36,"ici",276.15,276.87],[36,"nos",276.87,277.22],[36,"cœurs.",277.22,277.93],
  [37,"S’ils",278.64,279.35],[37,"sont",279.35,279.7],[37,"sensibles,",279.7,281.12],
  [38,"S’ils",281.48,282.19],[38,"sont",282.19,282.54],[38,"sensibles,",282.54,283.79],
  [39,"Fortune,",283.96,285.38],[39,"ce",285.74,286.09],[39,"n’est",286.09,286.45],[39,"pas",286.45,286.8],[39,"au",286.8,287.16],[39,"prix",287.16,287.51],[39,"de",287.51,287.87],[39,"tes",287.87,288.4],[39,"faveurs.",288.4,289.64]]};
export function noelLyricsFor(name,duration=0) {
  if(!/forets? paisibles?|indes galantes|les sauvages/.test(plain(name)))return [];
  const timed=Math.abs(duration-sauvages.duration)<2;
  return sauvages.words.map(([line,text,start=null,end=null])=>({line,text,start:timed?start:null,end:timed?end:null}));
}

/* Chant sur l'Official : seulement des durées, le texte vient du professeur.
   Couplet de quatre vers sur AA, refrain de deux vers chanté deux fois sur BB ; temps comptés depuis le début du couplet
   ou du refrain, un nombre par mot. */
const sungVerses=[
  [[0,.5,1,1.25,1.5,1.75,2],[3.5,4,5,5.5,6],[0,.5,1,1.25,1.5,1.75,2],[3.5,4.5,5.5,6]],
  [[0,.5,1,1.25,1.5],[3.5,4,5,6],[0,.5,1,1.75,2],[3.5,4,5]],
  [[0,1,1.5],[3.5,4,4.5,5.5],[0,.5,1,1.5,2],[3.5,5,5.5]]];
const sungRefrain=[[0],[11.5,13,13.5]];
const isWord=text=>/[\p{L}\p{N}]/u.test(text);
const isOfficial=(name,duration)=>/\bofficial|\bofficiel|ding\s*dong/.test(plain(name))&&Math.abs(duration-officialRecording.duration)<.6;
/* Renvoie la fonction qui cale un texte collé (couplets, et le refrain écrit une fois), ou null si l'enregistrement est autre. */
export function noelSinging(name,duration=0) {
  if(!isOfficial(name,duration))return null;
  const {marks}=officialRecording;
  const second=beat=>{
    const index=Math.min(marks.length-2,Math.floor(beat/8));
    return +(marks[index]+(beat/8-index)*(marks[index+1]-marks[index])).toFixed(2);
  };
  return text=>{
    const blocks=text.replace(/\r/g,'').replace(/^\s*\d+\s*[.)]\s*/gm,'\n').split(/\n\s*\n+/)
      .map(block=>block.split('\n').map(line=>line.trim()).filter(Boolean)).filter(block=>block.length);
    const refrains=blocks.filter(block=>block.length===2),verses=blocks.filter(block=>block.length===4);
    if(refrains.length!==1||!verses.length||verses.length>4||verses.length+1!==blocks.length)return null;
    const words=[];let row=0;
    const sing=(line,beats,from,limit)=>{
      const tokens=line.split(/\s+/),sung=tokens.filter(isWord).length;
      const even=beats[0],step=(limit-even)/Math.max(1,sung);
      let index=0;
      for(const token of tokens){
        if(!isWord(token)){words.push({line:row,text:token,start:null,end:null});continue;}
        const at=i=>i>=sung?limit:beats.length===sung?beats[i]:even+i*step;
        words.push({line:row,text:token,start:second(from+at(index)),end:second(from+at(index+1))});
        index++;
      }
      row++;
    };
    verses.forEach((verse,turn)=>{
      verse.forEach((line,index)=>sing(line,(sungVerses[turn]??sungVerses[0])[index],turn*48+(index>1?8:0),index%2?7.5:3.25));
      row++;
      for(const from of [16,32])refrains[0].forEach((line,index)=>sing(line,sungRefrain[index],turn*48+from,index?15.75:11.25));
      row++;
    });
    return words;
  };
}

/* L'air de l'Official est joué quatre fois : quand le texte s'arrête après la troisième,
   le premier tour (couplet et refrain) est rechanté sur la dernière, avec les mêmes repères. */
export function noelEncore(name,duration,words) {
  if(!isOfficial(name,duration))return words;
  const {marks}=officialRecording,turn=6,last=3*turn;
  const starts=words.map(word=>word.start).filter(Number.isFinite);
  const end=Math.max(-1,...starts);
  if(end<marks[2*turn]||end>marks[last]+1.5)return words;
  const second=words.findIndex(word=>word.start!==null&&word.start>=marks[turn]-.4);
  const again=time=>{
    if(time===null)return null;
    let index=marks.findLastIndex(mark=>mark<=time);
    index=Math.min(turn,Math.max(0,index));
    const share=(time-marks[index])/(marks[index+1]-marks[index]);
    const from=marks[last+index],to=marks[last+index+1]??duration;
    return +Math.max(marks[last]-.4,Math.min(duration,from+share*(to-from))).toFixed(2);
  };
  const line=words.at(-1).line+2;
  return [...words,...words.slice(0,second).map(word=>({...word,line:word.line+line,start:again(word.start),end:again(word.end)}))];
}
