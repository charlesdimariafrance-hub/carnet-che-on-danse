import { pavaneParts, pavaneMarks } from './pavane-figures.js?v=1';

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
// Public read endpoint used by the Atelier. No team code or media requests.
const atelierProject='https://bizuvwzgtmoosadxouqk.supabase.co/rest/v1/rpc/armoire_danza';
const atelierPublicKey='sb_publishable_jksOvhfLGclbESfh1GSmLg_SupXXqXH';
const beatsPerMeasure={'2/4':2,'3/4':3,'4/4':4,'6/8':2,'9/8':3,'12/8':4};
const pavaneId='0a219cbf-209e-4830-8a88-cb23e71a4d07';
const atelierIdPattern=/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i;

function atelierId(page){
  const url=new URL(page);
  const fragment=new URLSearchParams(url.hash.slice(1).replace(/^\?/,''));
  return atelierIdPattern.exec(url.searchParams.get('d')||url.searchParams.get('lecteur')||
    fragment.get('d')||fragment.get('lecteur')||url.pathname)?.[0]?.toLowerCase();
}
const partName=(kind,number,t)=>t(kind==='c'?'Partie chantée':'Partie instrumentale')+' '+Math.max(1,number|0);
function savedPavaneFigures(t){
  return [
    ...pavaneParts.map(([time,kind,number])=>({t:time,section:true,name:partName(kind,number,t)})),
    ...pavaneMarks.map(([time,name])=>({t:time,name})),
  ];
}

async function loadAtelierFigures(id,t,signal) {
  const response=await fetch(atelierProject,{
    method:'POST',signal,credentials:'omit',
    headers:{'Content-Type':'application/json',apikey:atelierPublicKey},
    body:JSON.stringify({p_id:id,p_codigo:null}),
  });
  if(!response.ok)throw new Error('Atelier figures unavailable');
  const {proyecto:project}=await response.json();
  const entries=project?.list;
  const figure=Array.isArray(entries)
    ? entries[clamp(project.cur|0,0,entries.length-1)]?.fig
    : project;
  if(!figure)return [];
  const secondsPerMeasure=(beatsPerMeasure[figure.meter]||2)*60/(Number(figure.bpm)||120);
  const marks=Array.isArray(figure.marks)?figure.marks:[];
  const parts=Array.isArray(figure.parts)?figure.parts:[];
  return [
    ...parts.filter(Boolean).map(part=>({
      t:Number(part.t)*secondsPerMeasure,section:true,
      name:partName(part.k,part.n,t),
    })),
    ...marks.filter(Boolean).map(mark=>({t:Number(mark.t)*secondsPerMeasure,name:mark.name})),
  ];
}

/* version sans internet : le plateau de l'Atelier et les danses de Noël sont dans le fichier */
function offlineDance(id) {
  const text=name=>{
    const stored=document.getElementById('che-'+name)?.textContent;
    return stored?new TextDecoder().decode(Uint8Array.from(atob(stored),letter=>letter.charCodeAt(0))):'';
  };
  const dance=/^m:/.test(id||'')&&text(id);
  return dance?text('atelier').replace('<!--DANSE-->',()=>'<script>window.CHE_LECTEUR='+JSON.stringify(id)+
    ';window.CHE_MODELE='+dance.replaceAll('<','\\u003c')+';</script>'):null;
}

/* page de lecture de l'Atelier (Che, on danse !) : la vraie danse, pilotée par le Player */
export function isDancePage(url) {
  try{
    const a=new URL(url);
    return a.protocol==='https:'&&/(^|\.)cheondanse\.com$|^atelier-choregraphie\.vercel\.app$/i.test(a.hostname);
  }catch{return false;}
}

export function isDiagramLink(resource) {
  const text=(resource.title||'').normalize('NFD').replace(/\p{Diacritic}/gu,'');
  return resource.kind==='link'&&(/\b(?:diagrammes?|cineti\w*|laban(?:otation)?|orbites)\b/i.test(text)
    || isJsonLink(resource.url) || isDancePage(resource.url));
}

function isJsonLink(url) {
  try{
    const address=new URL(url);
    return address.protocol==='https:'&&/\.json$/i.test(address.pathname);
  }catch{return false;}
}

export function canSyncDiagram(resource,assets) {
  return resource.kind==='diagram'&&Boolean(isDancePage(resource.url)||assets[resource.asset]?.mime==='application/json'||isJsonLink(resource.url));
}

export async function loadDiagram(resource,asset,signal) {
  if(isDancePage(resource.url))return {page:resource.url,name:'',figures:[],duration:Infinity};
  if(resource.asset)return parseDiagram(await (await asset(resource.asset,signal)).text());
  if(!isJsonLink(resource.url))throw new Error('Joins le fichier JSON du diagramme pour le synchroniser.');
  let response;
  try{response=await fetch(resource.url,{signal,credentials:'omit'});}
  catch(error){
    if(signal?.aborted)throw error;
    throw new Error('Le diagramme n’a pas pu être chargé.');
  }
  if(!response.ok)throw new Error('Le diagramme n’a pas pu être chargé.');
  return parseDiagram(await response.text());
}

function orderedKeys(source) {
  return (Array.isArray(source)?source:[]).filter(key=>
    Number.isFinite(key?.t)&&Number.isFinite(key.x)&&Number.isFinite(key.y)).sort((a,b)=>a.t-b.t);
}

export function parseDiagram(text) {
  let data;
  try{data=JSON.parse(text);}
  catch{throw new Error('Ce fichier ne contient pas de diagramme compatible.');}
  if(data?.format==='cheondanse-projet-1')data=data.list?.[data.cur??0]?.fig;
  if(data?.formatVersion!=='orbites-1'||!Array.isArray(data.nodes))
    throw new Error('Ce fichier ne contient pas de diagramme compatible.');
  const duration=Math.max(0,finite(data.loop,0));
  const nodes=new Map(data.nodes.filter(node=>node&&typeof node==='object')
    .map(node=>[node.id,{...node,keys:orderedKeys(node.keys)}]));
  const dancers=[...nodes.values()].filter(node=>node.parent||finite(node.size,0)>0);
  if(!dancers.length||!duration)throw new Error('Ce fichier ne contient pas de diagramme compatible.');
  const figures=(Array.isArray(data.marks)?data.marks:[]).filter(mark=>
    typeof mark?.name==='string'&&mark.name.trim()&&Number.isFinite(mark.t)&&mark.t>=0&&mark.t<=duration)
    .sort((a,b)=>a.t-b.t);
  return {name:typeof data.name==='string'?data.name:'',duration,nodes,dancers,figures};
}

function keyPosition(node,time) {
  const {keys}=node;
  const fallback=finite(node.rot,0);
  if(!keys.length)return {x:finite(node.cx,50),y:finite(node.cy,50),angle:fallback};
  let low=0,high=keys.length-1;
  while(high-low>1){
    const middle=(low+high)>>1;
    if(keys[middle].t<=time)low=middle;
    else high=middle;
  }
  const a=keys[low],b=keys[high];
  const ratio=b.t>a.t?clamp((time-a.t)/(b.t-a.t),0,1):0;
  const angle=finite(a.f?.rot,fallback);
  const turn=((finite(b.f?.rot,angle)-angle)%360+540)%360-180;
  return {x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio,angle:angle+turn*ratio};
}

export function dancerPosition(diagram,node,time) {
  if(diagram.position)return diagram.position(node,time);
  const parent=diagram.nodes.get(node.parent);
  if(node.keys.length||!parent)return keyPosition(node,time);
  const position=keyPosition(parent,time);
  if(node.shape==='trace'&&Array.isArray(node.path)&&node.path.length){
    const index=clamp(Math.round(time/diagram.duration*(node.path.length-1)),0,node.path.length-1);
    const vector=node.path[index];
    if(Number.isFinite(vector?.[0])&&Number.isFinite(vector?.[1])&&(vector[0]||vector[1]))
      position.angle=Math.atan2(vector[0],vector[1])*180/Math.PI;
  }
  return position;
}

function draw(canvas,diagram,time) {
  const box=canvas.getBoundingClientRect();
  const scale=Math.min(window.devicePixelRatio||1,2);
  const width=Math.round(box.width*scale),height=Math.round(box.height*scale);
  if(!width||!height)return;
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.clearRect(0,0,width,height);
  const size=Math.min(width,height);
  ctx.save();
  ctx.translate((width-size)/2,(height-size)/2);
  ctx.scale(size/100,size/100);
  for(const node of diagram.dancers){
    const {x,y,angle}=dancerPosition(diagram,node,time);
    const r=clamp(finite(node.size,2.2),1.4,8);
    const color=/^#[0-9a-f]{6}$/i.test(node.color)?node.color:'#18394b';
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(-angle*Math.PI/180);
    ctx.beginPath();
    ctx.moveTo(-r*.5,r*.55);
    ctx.lineTo(0,r*1.65);
    ctx.lineTo(r*.5,r*.55);
    ctx.closePath();
    ctx.fillStyle=color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0,0,r,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle='#fff';
    ctx.fillStyle='#102f41';
    ctx.lineWidth=.65;
    ctx.font='bold 3px system-ui';
    ctx.textAlign='center';
    const label=typeof node.label==='string'?node.label.slice(0,12):'';
    ctx.strokeText(label,x,y-r-1.2);
    ctx.fillText(label,x,y-r-1.2);
  }
  ctx.restore();
}

function bindPointer(handle,move) {
  handle.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const origin={x:event.clientX,y:event.clientY};
    const update=change=>move(change.clientX-origin.x,change.clientY-origin.y,origin);
    const release=()=>{
      handle.removeEventListener('pointermove',update);
      handle.removeEventListener('lostpointercapture',release);
    };
    handle.addEventListener('pointermove',update);
    handle.addEventListener('lostpointercapture',release);
  });
}

export function openKineticPanel({diagram,transport:music,free=null,make,button,t,clock,title,trackTitle='',saveCues,onClose}) {
  const source=()=>free?.active()?free.transport:music;
  const transport={state:()=>source().state(),toggle:()=>source().toggle(),seek:time=>source().seek(time)};
  const freeNote=make('p',{class:'kinetic-free',role:'note',hidden:true,
    text:t('Pas calé sur cette musique : appuie sur Lire ici quand la danse commence.')});
  const panel=make('section',{class:diagram.page?'kinetic-window kinetic-window-embedded':'kinetic-window',
    'aria-label':t('Diagramme cinétique synchronisé')});
  const move=button(title||diagram.name,()=>{},{
    class:'kinetic-title',title:t('Déplacer le diagramme'),'aria-label':t('Déplacer le diagramme')
  });
  const close=button('×',()=>destroy(true),{'aria-label':t('Fermer le diagramme'),class:'kinetic-close'});
  const stage=make('div',{class:'kinetic-stage'});
  const canvas=make('canvas',{'aria-hidden':'true'});
  let page=null;
  const figureRequest=new AbortController();
  if(diagram.page){
    const src=new URL(diagram.page);
    src.searchParams.set('integre','1');
    src.searchParams.set('v','voix1');
    const local=window.CHE_COURS&&src.hostname==='atelier-choregraphie.vercel.app'?offlineDance(src.searchParams.get('d')):null;
    page=make('iframe',{...(local?{srcdoc:local}:{src:src.href}),title:t('Diagramme cinétique synchronisé'),allow:'autoplay',class:'kinetic-page'});
  }
  const list=make('ol',{class:'kinetic-figures'});
  const figuresStatus=make('p',{class:'kinetic-figures-status',role:'status',hidden:true});
  const drawer=make('div',{id:'kinetic-figures-drawer',class:'kinetic-drawer',hidden:true},figuresStatus,list);
  const figuresButton=button(t('Figures'),()=>{
    drawer.hidden=!drawer.hidden;
    figuresButton.setAttribute('aria-expanded',String(!drawer.hidden));
  },{class:'kinetic-figures-toggle','aria-expanded':'false','aria-controls':drawer.id});
  let figures=[], activeFigure=-1;
  function setFigureStatus(key){
    figuresStatus.hidden=!key;
    figuresStatus.textContent=key?t(key):'';
  }
  function setFigures(items){
    figures=items.filter(item=>typeof item?.name==='string'&&item.name.trim()&&Number.isFinite(item.t)&&item.t>=0)
      .sort((a,b)=>a.t-b.t);
    activeFigure=-1;
    list.replaceChildren(...figures.map(figure=>make('li',{},
      button(clock(figure.t)+' · '+figure.name,()=>transport.seek(figure.t),
        figure.section?{class:'kinetic-section'}:{}))));
    setFigureStatus(figures.length?'':'Aucune figure disponible.');
  }
  const id=diagram.page?atelierId(diagram.page):null;
  const knownPavane=diagram.page&&(id===pavaneId||
    (!id&&/pavane.*belle/i.test(trackTitle)&&/pavane|pavana/i.test(title||'')));
  setFigures(knownPavane?savedPavaneFigures(t):diagram.figures);
  stage.append(page??canvas,freeNote,drawer);
  if(id){
    if(!figures.length)setFigureStatus('Chargement des figures…');
    const signal=AbortSignal.any([figureRequest.signal,AbortSignal.timeout(5000)]);
    void loadAtelierFigures(id,t,signal).then(items=>{
      if(!figureRequest.signal.aborted&&(items.length||!figures.length))setFigures(items);
    }).catch(()=>{
      if(!figureRequest.signal.aborted&&!figures.length)setFigureStatus('Impossible de charger les figures.');
    });
  }
  const play=button(t('Lire'),()=>transport.toggle(),{class:'primary'});
  const elapsed=make('output',{class:'kinetic-time'});
  let saved=75;try{saved=Number(localStorage.getItem('che.kinetic.opacity'))||75;}catch{}
  const opacity=make('input',{type:'range',min:5,max:100,value:saved,
    'aria-label':t('Opacité du diagramme'),oninput:event=>setOpacity(event.target.value)});
  const opacityValue=make('output');
  function setOpacity(value){
    panel.style.setProperty('--kinetic-opacity',String(Number(value)/100));
    panel.classList.toggle('kinetic-faint',Number(value)<=25);
    opacityValue.textContent=value+' %';
    try{localStorage.setItem('che.kinetic.opacity',String(value));}catch{}
  }
  let voiceDb=0,lastVoiceSent=-Infinity;
  const voiceLabel=t('Voix des pas');
  const voiceValue=make('output');
  function setVoice(value){
    voiceDb=clamp(Number(value)||0,-30,9);
    voiceValue.textContent=(voiceDb>0?'+':'')+voiceDb+' dB';
    voiceSlider.setAttribute('aria-valuetext',voiceValue.textContent);
    try{localStorage.setItem('che.kinetic.voiceDb',String(voiceDb));}catch{}
    sendVoice();
  }
  function sendVoice(){
    page?.contentWindow?.postMessage({che:'voice-gain',db:voiceDb},'*');
    lastVoiceSent=performance.now();
  }
  const voiceSlider=make('input',{type:'range',min:-30,max:9,step:1,value:0,
    'aria-label':voiceLabel,oninput:event=>setVoice(event.target.value)});
  if(page){
    try{voiceSlider.value=localStorage.getItem('che.kinetic.voiceDb')??'0';}catch{}
    setVoice(voiceSlider.value);
    page.addEventListener('load',sendVoice);
  }
  /* molette : plus ou moins transparent (de très transparent à 100 % = cache complètement le Player) */
  const wheel=event=>{
    if(drawer.contains(event.target))return;
    if(event.target===voiceSlider){
      event.preventDefault();
      voiceSlider.value=String(clamp(voiceDb+(event.deltaY<0?1:-1),-30,9));
      setVoice(voiceSlider.value);
      return;
    }
    event.preventDefault();
    opacity.value=String(clamp(Number(opacity.value)+(event.deltaY<0?5:-5),5,100));
    setOpacity(opacity.value);
  };
  setOpacity(opacity.value);
  panel.append(make('div',{class:'kinetic-heading'},move,figuresButton,close),stage,
    make('div',{class:'kinetic-footer'},play,elapsed,make('label',{class:'kinetic-opacity'},
      make('span',{class:'kinetic-opacity-label',text:t('Opacité du diagramme')}),opacity,opacityValue)),
    page?make('label',{class:'kinetic-voice',title:voiceLabel},
      make('span',{text:voiceLabel}),voiceSlider,voiceValue):'');
  if(saveCues&&diagram.setCues){
    const cueStatus=make('output');
    const update=cues=>{
      setFigures(diagram.setCues(cues));
      lastTime=NaN;
      cueStatus.textContent=diagram.cues.length&&!diagram.timed?diagram.cues.length+' '+t('reprises calées'):t(diagram.timed?'Déjà calé sur cette musique.':'Tempo estimé : cale le début de chaque reprise.');
    };
    panel.append(make('div',{class:'kinetic-cues'},
      button(t('Début d’une reprise'),()=>update([...diagram.cues,music.state()?.time??0])),
      button(t('Annuler'),()=>update(diagram.cues.slice(0,-1))),
      button(t('Enregistrer les repères'),async event=>{
        const control=event.currentTarget;
        control.disabled=true;
        try{await saveCues([...diagram.cues],message=>{cueStatus.textContent=message;});}
        finally{control.disabled=false;}
      },{class:'primary'}),cueStatus));
    cueStatus.textContent=diagram.cues.length&&!diagram.timed?diagram.cues.length+' '+t('reprises calées'):t(diagram.timed?'Déjà calé sur cette musique.':'Tempo estimé : cale le début de chaque reprise.');
  }
  const windowWidth=()=>document.documentElement.clientWidth;
  const windowHeight=()=>window.innerHeight;
  const fullMobileStage=page&&windowWidth()<=600;
  let geometry=fullMobileStage
    ? {left:6,top:8,width:windowWidth()-12,height:Math.min(windowHeight()-16,windowWidth()+74)}
    : {left:Math.max(0,windowWidth()-472),top:20,width:450,height:420};
  const layout=next=>{
    const width=clamp(next.width,Math.min(260,windowWidth()),windowWidth());
    const height=clamp(next.height,Math.min(210,windowHeight()),windowHeight());
    geometry={left:clamp(next.left,0,windowWidth()-width),top:clamp(next.top,0,windowHeight()-height),width,height};
    for(const [key,value] of Object.entries(geometry))panel.style[key]=value+'px';
  };
  const arrows={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  function drag(handle,change) {
    bindPointer(handle,(dx,dy,origin)=>{
      origin.box??={...geometry};
      change(origin.box,dx,dy);
    });
    handle.addEventListener('keydown',event=>{
      if(!Object.hasOwn(arrows,event.key))return;
      event.preventDefault();
      change(geometry,...arrows[event.key]);
    });
  }
  drag(move,(g,x,y)=>layout({...g,left:g.left+x,top:g.top+y}));
  panel.addEventListener('wheel',wheel,{passive:false});
  /* les boutons de la danse (Lire, Pause, Revenir au début, barre, figures) commandent le Player */
  const command=event=>{
    if(!page||event.source!==page.contentWindow||event.data?.che!=='cmd')return;
    const {action,t:time}=event.data;
    if(action==='toggle')transport.toggle();
    else if(action==='restart'){transport.seek(0);if(transport.state()?.playing)transport.toggle();}
    else if(action==='seek'&&Number.isFinite(time))transport.seek(Math.max(0,time));
  };
  window.addEventListener('message',command);
  for(const edge of ['n','ne','e','se','s','sw','w','nw']){
    const resize=button('',()=>{},{class:'kinetic-handle',dataset:{edge},'aria-label':t('Redimensionner le diagramme')+' '+edge.toUpperCase()});
    drag(resize,(g,x,y)=>{
      const left=edge.includes('w')?clamp(g.left+x,0,Math.max(0,g.left+g.width-260)):g.left;
      const top=edge.includes('n')?clamp(g.top+y,0,Math.max(0,g.top+g.height-210)):g.top;
      const width=edge.includes('e')?Math.min(g.width+x,windowWidth()-left):g.width+g.left-left;
      const height=edge.includes('s')?Math.min(g.height+y,windowHeight()-top):g.height+g.top-top;
      layout({left,top,width,height});
    });
    panel.append(resize);
  }
  let frame=0,lastTime=-1,lastWidth=0,lastHeight=0,lastSent=0;
  const resizeWindow=()=>layout(geometry);
  function destroy(restoreFocus=false){
    figureRequest.abort();
    cancelAnimationFrame(frame);
    window.removeEventListener('resize',resizeWindow);
    window.removeEventListener('message',command);
    panel.remove();
    onClose(restoreFocus);
  }
  panel.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.stopPropagation();destroy(true);}
  });
  function tick(){
    const state=transport.state();
    if(!state){destroy();return;}
    freeNote.hidden=state.playing||!free?.active();
    const time=clamp(state.time,0,diagram.duration);
    if(!drawer.hidden){
      const nextFigure=figures.findLastIndex(figure=>figure.t<=time+.01);
      if(nextFigure!==activeFigure){
        list.children[activeFigure]?.firstElementChild.removeAttribute('aria-current');
        list.children[nextFigure]?.firstElementChild.setAttribute('aria-current','step');
        activeFigure=nextFigure;
      }
    }
    if(page){
      const now=performance.now();
      if(now-lastVoiceSent>1000)sendVoice();
      if(now-lastSent>90&&page.contentWindow){
        lastSent=now;
        page.contentWindow.postMessage({che:'sync',t:state.time,playing:state.playing,rate:state.rate||1},'*');
      }
    }
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!page&&time!==lastTime||width!==lastWidth||height!==lastHeight){
      draw(canvas,diagram,time);
      lastTime=time;lastWidth=width;lastHeight=height;
    }
    const caption=t(state.playing?'Pause':'Lire'), label=clock(state.time);
    if(play.textContent!==caption)play.textContent=caption;
    play.disabled=state.disabled;
    if(elapsed.textContent!==label)elapsed.textContent=label;
    frame=requestAnimationFrame(tick);
  }
  document.body.append(panel);
  layout(geometry);
  window.addEventListener('resize',resizeWindow);
  close.focus({preventScroll:true});
  tick();
  return {destroy};
}

