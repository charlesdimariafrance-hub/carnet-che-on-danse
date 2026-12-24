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

/* Contredanse en carré à quatre couples : proposition dans l'esprit du cotillon du XVIIIe siècle,
   où un refrain dansé alterne avec des entrées. Une partie de 32 pas par section du rondeau de Rameau. */
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const face=(from,to,k)=>from+wrapAngle(to-from)*k;
poses.contredanse=(b,c)=>{
  const away=Math.atan2(.21,.76),far=Math.hypot(.21,.76),part=c%6;
  return Array.from({length:8},(_,i)=>{
    const couple=i>>1,A=i%2===0,role=A?'A':'B',axis=couple*TAU/4-TAU/4,home=axis+(A?away:-away),inward=axis+Math.PI;
    const place=(depth=0)=>({x:Math.cos(home)*far-Math.cos(axis)*depth,y:Math.sin(home)*far-Math.sin(axis)*depth,f:inward});
    if(part===0){
      const turn=Math.PI*(ramp(b,0,15.5)-ramp(b,16,31.5)),a=home+turn;
      return {...at(a,far,face(inward,a+Math.PI,ramp(b,0,1)*(1-ramp(b,31,32)))),r:role};
    }
    if(part%2===1){
      if(b<16){
        const local=b-(couple%2?8:0);
        return {...place(local>0&&local<8?.36*Math.sin(Math.PI*local/8):0),r:role};
      }
      const turn=TAU*(ramp(b,16,23.5)-ramp(b,24,31.5)),spin=axis+(A?1:-1)*TAU/4+turn;
      return {x:Math.cos(axis)*.76+Math.cos(spin)*.21,y:Math.sin(axis)*.76+Math.sin(spin)*.21,
        f:face(inward,spin+Math.PI,ramp(b,16,17)*(1-ramp(b,31,32))),r:role};
    }
    if(part===2){
      if(A)return {...place(),r:role};
      const radius=far-.5*(ramp(b,0,2.5)-ramp(b,29.5,32)),a=home+TAU*(seq(b,[[0,0],[2,0],[15.5,1],[16.5,1],[30,0]]));
      return {...at(a,radius,b<16?face(inward,a+TAU/4,ramp(b,1,2.5)):face(a-TAU/4,inward,ramp(b,30,32))),r:role};
    }
    const way=A?-1:1,done=TAU*b/32,a=home+way*done;
    const weave=.12*Math.cos(4*(done-away))*ramp(b,0,1.3)*(1-ramp(b,30.7,32));
    return {...at(a,far+(A?-1:1)*weave,face(face(inward,a+way*TAU/4,ramp(b,0,1)),inward,ramp(b,31,32))),r:role};
  });
};
const refrainDanse=[[0,'Refrain · deux couples face à face avancent et reculent'],[8,'Les deux autres couples avancent et reculent'],
  [16,'Tour des deux mains avec son partenaire'],[24,'Tour dans l’autre sens']];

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

/* Une danse peut avoir plusieurs séquences : ajouter une ligne avec le même « match » suffit. */
export const noelDances=[
  {id:'official',title:"Official · chacun garde sa place (Arbeau)",match:/\bofficial|\bofficiel|ding\s*dong/,beats:32,bpm:120,figures:[
    [0,'Double à gauche, double à droite'],[8,'Double à gauche, double à droite'],[16,'Six simples à gauche'],
    [28,'Pied en l’air gauche, droit, pieds joints : A soutient B, qui saute sur place']]},
  {id:'official-changement',title:"Official · avec changement de voisin",match:/\bofficial|\bofficiel|ding\s*dong/,beats:32,bpm:120,figures:[
    [0,'Double à gauche, double à droite'],[8,'Double à gauche, double à droite'],[16,'Six simples à gauche'],
    [28,'Pied en l’air gauche, droit, petit saut : A passe dehors, B dedans, face à face'],
    [31,'A rouvre les bras et prend la main du B suivant']]},
  {id:'cercle',title:'Cercle circassien',match:/circassi/,beats:64,bpm:116,figures:[
    [0,'Tous au centre et retour, deux fois'],[16,'B au centre et retour'],[24,'A au centre, puis vers le B de gauche'],
    [32,'Tourner à deux'],[48,'Promenade, B à l’extérieur'],[61,'Reformer le cercle']]},
  {id:'chapelloise',title:'Chapelloise · séquence 1',match:/chapell?oise|la perdue|cailloux? blancs?/,beats:32,bpm:114,figures:[
    [0,'Quatre pas en avant, demi-tour'],[4,'Quatre pas à reculons'],[8,'Revenir de la même façon'],
    [16,'Vers l’autre, puis on s’écarte'],[20,'Changer de place'],[24,'Vers l’autre, puis on s’écarte'],
    [28,'B passe sous le bras, A avance']]},
  {id:'rond',title:'Rond de trois pas',match:/(ronds?|rondes?)\s+(a|de|aux|des)\s+(3|trois)\s+pas|bolbec/,beats:64,bpm:160,figures:[
    [0,'Couplet · six va-et-vient : côté, croisé, côté, joint, à droite puis à gauche'],[48,'Refrain · huit pas marchés à droite, les mains se lèvent']],
    recordings:[{duration:266.06,anchors:[[10.43,0],[29.3,48],[35.4,64],[54.3,112],[60.4,128],[79.35,176],[85.47,192],[104.4,240],
      [110.45,256],[129.35,304],[135.4,320],[144.1,344],[145.9,368,344],[151.7,384],[169.1,432],[174.9,448],[192.3,496],[198.1,512],
      [215.4,560],[221.25,576],[238.6,624],[244.8,640]]}]},
  {id:'contredanse',title:'Contredanse · première proposition',match:/contredanse|forets? paisibles?|indes galantes|les sauvages/,beats:32,bpm:88,sections:[
    [[0,'Grand rond à gauche'],[16,'Grand rond à droite']],refrainDanse,
    [[0,'Moulinet des B, main droite'],[16,'Moulinet des B, main gauche'],[30,'Retour à sa place']],refrainDanse,
    [[0,'Grande chaîne, main droite à son partenaire']],refrainDanse]},
];
const plain=text=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[’]/g,"'").toLowerCase();
export const noelDancesFor=name=>noelDances.filter(dance=>dance.match.test(plain(name)));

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

export function noelDiagram(dance,{cues=[],bpm,phase=0,end=0},t) {
  const tempo=bpm||dance.bpm;
  const pose=poses[dance.id];
  const dancers=pose(0,0).map((dancer,index)=>({id:'d'+index,index,size:3.6,keys:[],
    label:dancer.r,color:dancer.r!=='B'?'#a8262f':'#285d8b'}));
  let current=[...cues],lastTime=NaN,cached;
  const recording=dance.recordings?.find(({duration})=>Math.abs(duration-end)<.6)?.anchors;
  const beatAt=time=>recording&&!current.length?timelineBeat(recording,time):danceBeat(time,dance.beats,current,tempo,phase);
  const timeAt=beat=>recording&&!current.length?timelineTime(recording,beat):danceTime(beat,dance.beats,current,tempo,phase);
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
    get timed(){return Boolean(recording)&&!current.length;},
    setCues(next){
      current=[...next].sort((a,b)=>a-b);
      lastTime=NaN;
      const figures=[];
      for(let cycle=0;cycle<60;cycle++){
        const start=timeAt(cycle*dance.beats);
        if(start!==null&&start>=Math.max(end-2,1))break;
        (dance.sections?dance.sections[cycle%dance.sections.length]:dance.figures).forEach(([beat,name],index)=>{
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
   Le chœur reprend le refrain après chaque passage de Zima et Adario. */
const refrain=`Forêts paisibles,
Jamais un vain désir ne trouble ici nos cœurs.
S’ils sont sensibles,
Fortune, ce n’est pas au prix de tes faveurs.`;
const foretsPaisibles=[refrain,refrain,`Dans nos retraites,
Grandeur, ne viens jamais
Offrir tes faux attraits !
Ciel, tu les as faites
Pour l’innocence et pour la paix.`,refrain,`Jouissons dans nos asiles,
Jouissons des biens tranquilles !
Ah ! peut-on être heureux
Quand on forme d’autres vœux ?`,refrain].join('\n\n');
export const noelTextFor=name=>/forets? paisibles?|indes galantes|les sauvages/.test(plain(name))?foretsPaisibles:'';
