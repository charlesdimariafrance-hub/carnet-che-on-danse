/* Paroles synchronisées et repères de diagramme.
   Le serveur n'accepte que des liens dans les ressources d'un morceau : le texte et les temps
   voyagent donc dans l'ancre de liens internes, et le carnet les relit sous leur propre type. */
const root='https://charlesdimariafrance-hub.github.io/carnet-che-on-danse/';
const prefixes={lyrics:root+'paroles#',cues:root+'reperes#'};
const titles={lyrics:'Paroles',cues:'Repères du diagramme'};
const chunkSize=1700, maxChunks=12;

const encode=text=>{
  let binary='';
  for(const byte of new TextEncoder().encode(text))binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
};
const decode=text=>new TextDecoder('utf-8',{fatal:true}).decode(
  Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),letter=>letter.charCodeAt(0)));

function mapResources(course,change) {
  if(!course?.players)return course;
  const copy=structuredClone(course);
  for(const track of Object.values(copy.players).flat())
    for(const resource of track.resources??[])change(resource);
  return copy;
}
export const packCourse=course=>mapResources(course,resource=>{
  if(Object.hasOwn(prefixes,resource.kind))resource.kind='link';
});
export const unpackCourse=course=>mapResources(course,resource=>{
  for(const [kind,prefix] of Object.entries(prefixes))
    if(resource.kind==='link'&&resource.url?.startsWith(prefix))resource.kind=kind;
});
export const isHiddenKind=kind=>Object.hasOwn(prefixes,kind);

export function toResources(kind,value,uid) {
  const text=encode(JSON.stringify(value));
  const total=Math.ceil(text.length/chunkSize);
  if(total>maxChunks)throw new Error('Ce texte est trop long.');
  return Array.from({length:total},(_,index)=>({
    id:uid(),kind,asset:'',title:titles[kind],
    url:prefixes[kind]+(index+1)+'.'+total+'.'+text.slice(index*chunkSize,(index+1)*chunkSize),
  }));
}
function fromResources(entry,kind) {
  const parts=[];
  let total=0;
  for(const {kind:type,url} of entry?.resources??[]){
    const match=type===kind&&/#(\d+)\.(\d+)\.([\w-]+)$/.exec(url);
    if(match){parts[match[1]-1]=match[3];total=Number(match[2]);}
  }
  if(!total||parts.filter(Boolean).length!==total)return null;
  try{return JSON.parse(decode(parts.join('')));}
  catch{return null;}
}

const centi=value=>Number.isFinite(value)?Math.round(value*100):null;
const fromCenti=value=>Number.isFinite(value)&&value>=0?value/100:null;
/* mot : {line, text, start, end} ; start et end en secondes dans le fichier audio, ou null */
export const packWords=words=>words.map(word=>
  word.end==null?[word.line,word.text,centi(word.start)]:[word.line,word.text,centi(word.start),centi(word.end)]);
export function lyricsOf(entry) {
  const rows=fromResources(entry,'lyrics');
  if(!Array.isArray(rows))return [];
  return rows.filter(row=>Array.isArray(row)&&Number.isInteger(row[0])&&typeof row[1]==='string')
    .map(([line,text,start,end])=>({line,text,start:fromCenti(start),end:fromCenti(end)}));
}
export function cuesOf(entry) {
  const rows=fromResources(entry,'cues');
  return Array.isArray(rows)?rows.map(fromCenti).filter(value=>value!==null).sort((a,b)=>a-b):[];
}
export const packCues=cues=>cues.map(centi);

export function textOf(words) {
  const lines=[];
  for(const word of words)(lines[word.line]??=[]).push(word.text);
  return Array.from(lines,line=>(line??[]).join(' ')).join('\n').trim();
}
/* Garde les repères des mots inchangés au début et à la fin du texte. */
export function wordsFrom(text,previous=[]) {
  const words=text.replace(/\r/g,'').split('\n').flatMap((line,index)=>
    line.trim().split(/\s+/).filter(Boolean).map(value=>({line:index,text:value,start:null,end:null})));
  const keep=(to,from)=>{to.start=from.start;to.end=from.end;};
  const limit=Math.min(words.length,previous.length);
  let head=0,tail=0;
  while(head<limit&&words[head].text===previous[head].text){keep(words[head],previous[head]);head++;}
  while(tail<limit-head&&words.at(-1-tail).text===previous.at(-1-tail).text){
    keep(words.at(-1-tail),previous.at(-1-tail));tail++;
  }
  return words;
}
/* Mot chanté à l'instant donné ; -1 entre deux mots. */
export function sungWord(words,time) {
  let index=-1;
  words.forEach((word,i)=>{
    if(word.start!==null&&word.start<=time&&(index<0||word.start>=words[index].start))index=i;
  });
  if(index<0)return {index:-1,latest:-1};
  const word=words[index];
  const end=word.end!==null&&word.end>word.start?word.end:word.start+4;
  return {index:time<end?index:-1,latest:index};
}

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const stored=(key,fallback)=>{
  try{const value=Number(localStorage.getItem(key)??NaN);return Number.isFinite(value)?value:fallback;}catch{return fallback;}
};
const store=(key,value)=>{try{localStorage.setItem(key,String(value));}catch{}};

export function openLyricsPanel({words:initial,transport,make,button,t,clock,title,save,onChange,onClose,prepare=null}) {
  let words=structuredClone(initial),editing=false,cursor=0,dirty=false,frame=0;
  let lastIndex=NaN,lastLatest=NaN,compact=stored('che.lyrics.compact',0)===1,size=stored('che.lyrics.size',24);
  const panel=make('section',{class:'kinetic-window lyrics-window','aria-label':t('Paroles')});
  const move=button(t('Paroles')+' · '+title,()=>{},{class:'kinetic-title',title:t('Déplacer les paroles')});
  const smaller=button('A−',()=>resizeText(-3),{'aria-label':t('Texte plus petit')});
  const larger=button('A+',()=>resizeText(3),{'aria-label':t('Texte plus grand')});
  const view=button('',()=>{compact=!compact;store('che.lyrics.compact',compact?1:0);showView();},{});
  const adjust=save?button(t('Régler'),()=>setEditing(!editing),{'aria-pressed':'false'}):null;
  const close=button('×',()=>destroy(true),{class:'kinetic-close','aria-label':t('Fermer les paroles')});
  const text=make('div',{class:'lyrics-text',lang:'fr',translate:false});
  const stage=make('div',{class:'lyrics-stage'},text);
  const play=button(t('Lire'),()=>transport.toggle(),{class:'primary'});
  const elapsed=make('output',{class:'kinetic-time'});
  const opacity=make('input',{type:'range',min:5,max:100,value:stored('che.lyrics.fade',85),
    'aria-label':t('Opacité des paroles'),oninput:()=>setOpacity()});
  function setOpacity(){
    panel.style.setProperty('--kinetic-opacity',String(opacity.value/100));
    panel.classList.toggle('kinetic-faint',Number(opacity.value)<=25);
    store('che.lyrics.fade',opacity.value);
  }
  function resizeText(change){
    size=clamp(size+change,15,60);
    text.style.fontSize=size+'px';
    store('che.lyrics.size',size);
    center();
  }
  function showView(){
    view.textContent=t(compact?'Tout le texte':'Quelques lignes');
    panel.classList.toggle('lyrics-compact',compact&&!editing);
    center();
  }

  const status=make('p',{class:'note',role:'status'});
  const field=make('textarea',{rows:4,'aria-label':t('Paroles, une ligne chantée par ligne'),
    placeholder:t('Paroles, une ligne chantée par ligne')});
  const tools=make('div',{class:'lyrics-tools',hidden:true},
    make('details',{open:!words.length},make('summary',{text:t('Texte des paroles')}),field,
      button(t('Utiliser ce texte'),event=>{
        event.currentTarget.closest('details').open=false;
        words=prepare?.(field.value)??wordsFrom(field.value,words);
        cursor=Math.max(0,words.findIndex(word=>word.start===null));
        changed();
      })),
    make('div',{class:'tools'},
      button('T · '+t('Mot chanté'),()=>markStart(),{class:'primary'}),
      button('F · '+t('Fin du mot'),()=>markEnd()),
      button(t('Annuler'),()=>undo()),
      button('−0,05 s',()=>nudge(-.05)),button('+0,05 s',()=>nudge(.05)),
      button(t('Tout recaler'),()=>{for(const word of words)word.start=word.end=null;cursor=0;changed();transport.seek(0);}),
      button(t('Enregistrer les paroles'),async event=>{
        const control=event.currentTarget;
        control.disabled=true;
        try{
          if(await save(structuredClone(words),message=>{status.textContent=message;}))dirty=false;
        }finally{control.disabled=false;}
      },{class:'primary'})),
    status);
  function changed(){dirty=true;onChange?.(structuredClone(words));draw();}
  function timeNow(){return transport.state()?.time??0;}
  function markStart(){
    if(!words[cursor])return;
    words[cursor].start=timeNow();
    words[cursor].end=null;
    cursor++;
    changed();
  }
  function markEnd(){
    const word=words[cursor-1];
    if(word?.start!=null&&timeNow()>word.start){word.end=timeNow();changed();}
  }
  function undo(){
    if(!cursor)return;
    cursor--;
    words[cursor].start=words[cursor].end=null;
    changed();
  }
  function nudge(change){
    const word=words[cursor]?.start!=null?words[cursor]:words[cursor-1];
    if(word?.start==null)return;
    word.start=Math.max(0,word.start+change);
    changed();
  }
  function setEditing(value){
    editing=value;
    tools.hidden=!editing;
    adjust.setAttribute('aria-pressed',String(editing));
    panel.classList.toggle('lyrics-editing',editing);
    if(editing){
      field.value=textOf(words);
      const next=words.findIndex(word=>word.start===null);
      cursor=next<0?words.length:next;
      if(geometry.height<440){
        reading={...geometry};
        layout({...geometry,top:Math.min(geometry.top,window.innerHeight-450),height:440});
      }
    }else if(reading){layout(reading);reading=null;}
    showView();
    draw();
  }

  let nodes=[],lines=[];
  function draw(){
    const groups=[];
    words.forEach((word,index)=>(groups[word.line]??=[]).push(index));
    nodes=[];
    lines=Array.from(groups).map(group=>{
      const row=make('p',{class:'lyrics-line'});
      for(const index of group??[]){
        const word=words[index];
        nodes[index]=button(word.text,()=>{
          if(editing){cursor=index;draw();}
          if(word.start!==null)transport.seek(editing?Math.max(0,word.start-1):word.start);
        },{class:'lyrics-word'});
        if(editing){
          nodes[index].dataset.timed=String(word.start!==null);
          if(index===cursor)nodes[index].dataset.cursor='true';
          nodes[index].title=word.start===null?t('Repère manquant'):clock(word.start,true);
        }
        row.append(nodes[index],' ');
      }
      return row;
    });
    text.replaceChildren(...(words.length?lines:[make('p',{class:'note',text:t('Les paroles ne sont pas encore saisies.')})]));
    if(editing)status.textContent=words.length?
      words.filter(word=>word.start!==null).length+' / '+words.length+' '+t('mots calés')+(dirty?' · '+t('non enregistré'):''):'';
    lastIndex=lastLatest=NaN;
  }
  function center(){
    const focus=editing?Math.min(cursor,words.length-1):Math.max(0,lastLatest||0);
    const row=lines[words[focus]?.line];
    if(row)stage.scrollTo({top:row.offsetTop-(stage.clientHeight-row.offsetHeight)/2,
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  function follow(time){
    const {index,latest}=sungWord(words,time);
    if(index===lastIndex&&latest===lastLatest)return;
    const oldLine=words[lastLatest]?.line;
    lastIndex=index;lastLatest=latest;
    const line=words[Math.max(0,latest)]?.line;
    nodes.forEach((node,i)=>{
      node.classList.toggle('sung',i===index);
      node.classList.toggle('past',latest>=0&&i<=latest);
    });
    lines.forEach((row,i)=>{row.classList.toggle('near',Math.abs(i-(line??0))<=1);});
    if(line!==oldLine||editing)center();
  }

  let geometry,reading=null;
  const width=()=>document.documentElement.clientWidth,height=()=>window.innerHeight;
  function layout(next){
    const w=clamp(next.width,Math.min(260,width()),width()),h=clamp(next.height,Math.min(170,height()),height());
    geometry={left:clamp(next.left,0,width()-w),top:clamp(next.top,0,height()-h),width:w,height:h};
    for(const [key,value] of Object.entries(geometry))panel.style[key]=value+'px';
  }
  const arrows={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  function drag(handle,change){
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      const {clientX,clientY}=event,box={...geometry};
      const update=e=>change(box,e.clientX-clientX,e.clientY-clientY);
      handle.addEventListener('pointermove',update);
      handle.addEventListener('lostpointercapture',()=>{handle.removeEventListener('pointermove',update);center();},{once:true});
    });
    handle.addEventListener('keydown',event=>{
      if(!Object.hasOwn(arrows,event.key))return;
      event.preventDefault();
      change(geometry,...arrows[event.key]);
    });
  }
  drag(move,(g,x,y)=>layout({...g,left:g.left+x,top:g.top+y}));
  panel.append(make('div',{class:'kinetic-heading'},move,smaller,larger,view,adjust,close),stage,tools,
    make('div',{class:'kinetic-footer'},play,elapsed,make('label',{class:'kinetic-opacity'},
      make('span',{class:'kinetic-opacity-label',text:t('Opacité des paroles')}),opacity)));
  for(const edge of ['n','ne','e','se','s','sw','w','nw']){
    const handle=button('',()=>{},{class:'kinetic-handle',dataset:{edge},'aria-label':t('Redimensionner les paroles')+' '+edge.toUpperCase()});
    drag(handle,(g,x,y)=>{
      const left=edge.includes('w')?clamp(g.left+x,0,Math.max(0,g.left+g.width-260)):g.left;
      const top=edge.includes('n')?clamp(g.top+y,0,Math.max(0,g.top+g.height-170)):g.top;
      layout({left,top,
        width:edge.includes('e')?Math.min(g.width+x,width()-left):g.width+g.left-left,
        height:edge.includes('s')?Math.min(g.height+y,height()-top):g.height+g.top-top});
    });
    panel.append(handle);
  }
  const keys=event=>{
    if(event.key==='Escape'&&panel.contains(event.target)){event.stopPropagation();destroy(true);return;}
    if(!editing||event.repeat||event.ctrlKey||event.metaKey||event.altKey||
      event.target.closest?.('input:not([type=range]):not([type=checkbox]),textarea,select,dialog'))return;
    const key=event.key.toLowerCase();
    if(key==='t'||key==='f'){event.preventDefault();key==='t'?markStart():markEnd();}
  };
  const refit=()=>layout(geometry);
  /* la dernière fenêtre touchée passe devant l'autre */
  const raise=event=>{
    const front=event.target.closest?.('.kinetic-window');
    if(front)for(const other of document.querySelectorAll('.kinetic-window'))other.style.zIndex=other===front?17:16;
  };
  function destroy(restoreFocus=false){
    cancelAnimationFrame(frame);
    window.removeEventListener('resize',refit);
    document.removeEventListener('keydown',keys);
    document.removeEventListener('pointerdown',raise,true);
    panel.remove();
    onClose(restoreFocus);
  }
  function tick(){
    const state=transport.state();
    if(!state){destroy();return;}
    follow(state.time);
    const caption=t(state.playing?'Pause':'Lire'),label=clock(state.time);
    if(play.textContent!==caption)play.textContent=caption;
    play.disabled=state.disabled;
    if(elapsed.textContent!==label)elapsed.textContent=label;
    frame=requestAnimationFrame(tick);
  }
  document.body.append(panel);
  const initialWidth=Math.min(620,width()-12);
  layout({left:(width()-initialWidth)/2,top:height()-270,width:initialWidth,height:250});
  window.addEventListener('resize',refit);
  document.addEventListener('keydown',keys);
  document.addEventListener('pointerdown',raise,true);
  setOpacity();
  draw();
  resizeText(0);
  if(save&&!words.some(word=>word.start!==null))setEditing(true);
  else showView();
  close.focus({preventScroll:true});
  tick();
  return {destroy};
}
