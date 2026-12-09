import {AudioDesk, clock, seconds, planSequence, trimPlanForPreview} from './audio.js?v=lecture-mobile';
import {OnlineApi, DemoApi, previewMode, newCourse, newEntry, defaultSlides, uid} from './access.js';

import { mapOrigin } from './map-origin.js';
import { mountHero } from './hero.js?v=connexion-directe';

const $=(selector,root=document)=>root.querySelector(selector);
const demo=previewMode(), api=demo?new DemoApi():new OnlineApi();
const modal=$('#modal'), modalBody=$('#modal-body');
const labels={students:'Lecteur des élèves',show:'Lecteur de représentation'};
const kinds={video:'Vidéo',image:'Image ou costume',pdf:'PDF ou livre',link:'Lien'};
const toolsText={scratch:'Scratch',echo:'Écho court',filter:'Filtre passe-bas'};
const notifyNode=$('#notice');
let state={assets:{},courses:[],comments:{}}, selected='', draft=null, noticeTimer=0, busy=false;
let cleanupMap=null, stopCourseBackdrop=null;
let courseTracks=new Map(), lastPlayback;
let stopSlideshow=null;
let openedSlide=null, modalURLs=new Set(), pageURLs=new Set(), paintFrame=0;
let controls=new Map(), statusFields=new Map();
const cursors=new Map(), waveforms=new Map(), playbackOptions={
  students:{enabled:false,audible:true},show:{enabled:true,audible:true}
};
const desk=new AudioDesk(id=>api.asset(id),id=>state.assets[id]?.duration||0,showPlaying);

function make(tag, props={}, ...children) {
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(props)){
    if(key==='class')node.className=value;
    else if(key==='text')node.textContent=value;
    else if(key==='dataset')Object.assign(node.dataset,value);
    else if(key.startsWith('on')&&typeof value==='function')node.addEventListener(key.slice(2),value);
    else if(key in node)node[key]=value;
    else node.setAttribute(key,value);
  }
  node.append(...children.flat(Infinity).filter(x=>x!==null&&x!==undefined));
  return node;
}
const button=(title,action,props={})=>make('button',{type:'button',text:title,onclick:action,...props});
const label=(text,field)=>make('label',{},text,field);
const title=(t,tag='h2')=>make(tag,{text:t});
const link=(text,href)=>make('a',{text,href,target:'_blank',rel:'noopener noreferrer',class:'button'});
const check=(text,checked,action)=>make('label',{class:'check'},make('input',{type:'checkbox',checked,onchange:e=>action(e.target.checked)}),text);
const wrap=(...nodes)=>make('div',{class:'tools'},nodes);
const quiet=text=>make('p',{class:'note',text});
function safeLink(text) {
  try{const url=new URL(text);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}
  catch{return '';}
}
function objectURL(blob,scope) {
  const url=URL.createObjectURL(blob);
  scope.add(url);
  return url;
}
function clearURLs(scope) {
  for(const url of scope)URL.revokeObjectURL(url);
  scope.clear();
}
function notify(message) {
  clearTimeout(noticeTimer);
  notifyNode.textContent=message;
  notifyNode.hidden=!message;
  if(message)noticeTimer=window.setTimeout(()=>notifyNode.hidden=true,4800);
}
function handle(error) {
  if(error?.status===401)logout();
  notify(error?.message || 'Cette action n’a pas pu aboutir.');
}
function formatDate(date) {
  if(!date)return '';
  const value=new Date(date+'T12:00:00');
  return Number.isNaN(value.getTime())?date:new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric'}).format(value);
}
const itemTitle=item=>item.title||state.assets[item.asset]?.name.replace(/\.[^.]+$/,'')||'Morceau';
const isAdmin=()=>api.identity?.role==='admin';
const course=()=>draft||state.courses.find(c=>c.id===selected);
const playerSettings=(key,useCountdown=true)=>({count:useCountdown&&playbackOptions[key].enabled?5:0,audible:playbackOptions[key].audible});
const trackDuration=item=>state.assets[item.asset]?.duration||0;
const cursorOf=item=>cursors.get(item.id)??item.start??0;
const hasUnsaved=()=>draft&&JSON.stringify(draft)!==JSON.stringify(state.courses.find(c=>c.id===draft.id));
const acceptableChange=()=>!hasUnsaved()||window.confirm('Quitter ce brouillon ? Les modifications de cette fiche ne seront pas enregistrées.');
const dateInput=()=>new Date().toLocaleDateString('sv-SE');

async function refresh(){
  state=await api.state();
  if(!state.courses.some(c=>c.id===selected)) selected=[...state.courses].sort((a,b)=>b.date.localeCompare(a.date))[0]?.id||'';
  render();
}
function logout() {
  desk.stop();
  desk.dropCache();
  waveforms.clear();
  clearURLs(pageURLs);
  closeModal();
  api.logout();
  draft=null;
  selected='';
  state={assets:{},courses:[],comments:{}};
  render();
  window.scrollTo({top:0,behavior:'instant'});
}
function choose(id) {
  if(!acceptableChange())return;
  desk.stop();
  draft=null;
  selected=id;
  render();
}
function openNew(){
  if(!acceptableChange())return;
  desk.stop();
  draft={...newCourse(),date:dateInput()};
  render();
  $('#course-title')?.focus();
}
function startEdit() {
  draft=structuredClone(course());
  render();
  $('#course-title')?.focus();
}
async function saveCourse() {
  if(!draft||busy)return;
  if(!draft.title.trim()||!draft.date)return notify('Indique le titre et la date du cours.');
  for(const item of Object.values(draft.players).flat()){
    if(item.end!==null && item.end<=item.start) return notify('La fin du passage doit suivre son début pour « '+itemTitle(item)+' ».');
  }
  const buttonNode=$('#save-course');
  busy=true;
  if(buttonNode)buttonNode.disabled=true;
  try{
    const record=await api.save(draft);
    const index=state.courses.findIndex(x=>x.id===record.id);
    if(index<0)state.courses.push(record);
    else state.courses[index]=record;
    selected=record.id;
    draft=null;
    render();
    notify('Cours enregistré.');
  }catch(error){handle(error);}
  finally{busy=false;if(buttonNode)buttonNode.disabled=false;}
}

function clearMap() {
  cleanupMap?.();
  cleanupMap=null;
}
function openModal(heading,content) {
  stopSlideshow?.();
  stopSlideshow=null;
  clearMap();
  openedSlide=null;
  clearURLs(modalURLs);
  $('#modal-title').textContent=heading;
  modalBody.replaceChildren(content);
  if(!modal.open)modal.showModal();
}
function closeModal(){if(modal.open)modal.close();}
$('#close-modal').onclick=closeModal;
modal.addEventListener('close',()=>{
  stopSlideshow?.();
  stopSlideshow=null;
  clearMap();
  openedSlide=null;
  modalBody.replaceChildren();
  clearURLs(modalURLs);
  if(document.fullscreenElement===modal)document.exitFullscreen?.().catch(()=>{});
});

function mediaFrame(src,name) {
  return make('iframe',{src,title:name,loading:'lazy',allow:'fullscreen; picture-in-picture',allowFullscreen:true,referrerPolicy:'strict-origin-when-cross-origin'});
}
function place(item) {
  const origin=(item.origin || '').trim();
  const query=origin || 'France';
  const leaflet=window.L;
  const external='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(origin?query+', France':query);
  const mapNode=make('div',{class:'origin-map',role:'region','aria-label':'Carte de France avec origine du morceau'});
  const status=make('p',{class:'quiet','aria-live':'polite',text:origin?'Recherche du lieu…':'Aucun lieu d’origine indiqué.'});
  const closer=button('+',()=>map.zoomIn(1,{animate:false}),{'aria-label':'Agrandir la carte',title:'Agrandir la carte'});
  const wider=button('−',()=>map.zoomOut(1,{animate:false}),{'aria-label':'Réduire la carte',title:'Réduire la carte'});
  const france=button('Toute la France',()=>map.fitBounds(franceBounds,frameOptions()));
  const locate=origin?button('Voir l’origine',()=>{
    if(position)map.setView(position.latLng,position.regional?8:12,{animate:false});
  },{disabled:true}):null;
  const controls=wrap(closer,wider,france,locate);
  openModal('Carte de France · '+itemTitle(item),make('div',{},
    origin?make('p',{text:'Origine indiquée — '+origin}):null,
    leaflet?controls:null,leaflet?mapNode:null,status,
    wrap(link('Ouvrir dans Google Maps',external))));
  if(!leaflet){
    status.textContent='La carte est indisponible. Tu peux ouvrir le lieu dans Google Maps.';
    return;
  }
  const frameOptions=()=>({padding:[10,10],animate:false});
  const franceBounds=[[41.15,-5.45],[51.2,10.08]];
  const map=leaflet.map(mapNode,{zoomControl:false,minZoom:3,maxZoom:19,zoomSnap:.1,scrollWheelZoom:true});
  const controller=new AbortController();
  let position=null;
  map.fitBounds(franceBounds,frameOptions());
  leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
    maxNativeZoom:19,maxZoom:19
  }).addTo(map);
  const measure=new ResizeObserver(()=>map.invalidateSize({pan:false}));
  measure.observe(mapNode);
  cleanupMap=()=>{
    controller.abort();
    measure.disconnect();
    map.remove();
  };
  if(!origin)return;
  mapOrigin(origin,controller.signal).then(result=>{
    if(controller.signal.aborted)return;
    if(!result){
      status.textContent='Lieu non localisé. Précise la commune avec son code postal ou recherche-la dans Google Maps.';
      return;
    }
    position=result;
    const pin=leaflet.divIcon({className:'origin-marker',html:'<span></span>',iconSize:[26,32],iconAnchor:[13,31],tooltipAnchor:[0,-27]});
    const description=result.regional?'Point de repère dans la région '+origin:origin;
    const marker=leaflet.marker(result.latLng,{icon:pin}).addTo(map);
    marker.getElement().setAttribute('aria-label',description);
    marker.bindTooltip(make('span',{text:origin}),{direction:'top',permanent:true,className:'origin-tooltip'});
    locate.disabled=false;
    status.textContent=result.regional?'L’épingle indique un point de repère dans la région.':'L’épingle indique le lieu d’origine.';
  }).catch(()=>{
    if(!controller.signal.aborted)status.textContent='Recherche momentanément indisponible. Tu peux ouvrir le lieu dans Google Maps.';
  });
}
function videoEmbed(raw) {
  const url=new URL(raw);
  const key=url.hostname.toLowerCase().replace(/^www\./,'');
  const part=url.pathname.split('/').filter(Boolean);
  if(['youtube.com','m.youtube.com','youtu.be','youtube-nocookie.com'].includes(key)){
    const id=key==='youtu.be'?part[0]:url.searchParams.get('v')||(['shorts','embed','live'].includes(part[0])?part[1]:'');
    if(/^[\w-]{11}$/.test(id||''))return 'https://www.youtube-nocookie.com/embed/'+id;
  }
  if(['vimeo.com','player.vimeo.com'].includes(key)){
    const id=part.find(x=>/^\d+$/.test(x));if(id)return 'https://player.vimeo.com/video/'+id;
  }
  return '';
}
function resourcePopup(item) {
  const content=make('div');
  openModal(item.title || kinds[item.kind] || 'Ressource',content);
  void fillResource(item,content);
}
async function fillResource(item,content) {
  content.replaceChildren(quiet('Ouverture…'));
  try{
    const blob=item.asset?await api.asset(item.asset):null;
    if(!content.isConnected)return;
    const url=blob?objectURL(blob,modalURLs):safeLink(item.url);
    if(!url)throw new Error('Ce lien est indisponible.');
    const open=wrap(link(item.kind==='pdf'?'Ouvrir le PDF en plein écran':'Ouvrir dans un nouvel onglet',url));
    if(item.kind==='image')content.replaceChildren(make('img',{src:url,alt:item.title||'Image du cours'}),open);
    else if(item.kind==='pdf')content.replaceChildren(mediaFrame(url,item.title||'PDF'),open);
    else if(item.kind==='video'){
      const src=videoEmbed(url);
      content.replaceChildren(src?mediaFrame(src,item.title||'Vidéo'):quiet('La vidéo s’ouvre chez son hébergeur.'),open);
    }else content.replaceChildren(open);
  }catch(error){if(content.isConnected)content.replaceChildren(quiet(error.message));}
}
const trackResourceGroups={
  video:{label:'Vidéos',empty:'Aucune vidéo associée à ce morceau.'},
  image:{label:'Images',empty:'Aucune photo ou image de costume associée à ce morceau.'},
  pdf:{label:'Livres et PDF',empty:'Aucun livre ou PDF associé à ce morceau.'},
  link:{label:'Liens',empty:'Aucun lien associé à ce morceau.'}
};
function trackResources(item,kind) {
  const group=trackResourceGroups[kind];
  const resources=item.resources.filter(resource=>resource.kind===kind && (resource.url || resource.asset));
  const content=make('div',{class:'resource-popup'});
  openModal(group.label+' · '+itemTitle(item),content);
  if(!resources.length){
    content.append(quiet(group.empty));
    return;
  }
  const choices=make('div',{class:'tools resource-choices',role:'group','aria-label':group.label+' du morceau'});
  const viewer=make('div');
  const buttons=resources.map((resource,index)=>button(resource.title||kinds[kind]+' '+(index+1),
    ()=>show(resource,index),{'aria-pressed':'false'}));
  function show(resource,index) {
    clearURLs(modalURLs);
    buttons.forEach((control,i)=>control.setAttribute('aria-pressed',String(i===index)));
    // Replace the preview node so earlier downloads can't display after switching.
    const panel=make('div');
    viewer.replaceChildren(panel);
    void fillResource(resource,panel);
  }
  choices.append(...buttons);
  content.append(choices,viewer);
  show(resources[0],0);
}
function slideVideo(url,name) {
  const embedded=videoEmbed(url);
  if(embedded){
    const playback=new URL(embedded);
    playback.searchParams.set('autoplay','1');
    const frame=mediaFrame(playback.href,'Vidéo · '+name);
    frame.allow='autoplay; fullscreen; picture-in-picture';
    return frame;
  }
  const source=new URL(url);
  if(source.protocol==='https:' && /\.(mp4|webm|ogg)$/i.test(source.pathname)){
    return make('video',{src:url,controls:true,preload:'none',playsInline:true,'aria-label':'Vidéo · '+name});
  }
  return null;
}
function showZoomReel() {
  const video=make('video',{
    class:'zoom-reel',
    src:'presentation/cours-zoom.mp4?v=gavotte',
    controls:true,
    playsInline:true,
    'aria-label':'Présentation des cours de danse sur Zoom',
  });
  const heading='Danser ensemble sur Zoom';
  const message=encodeURIComponent('Hola, Charles. Quisiera consultar por las clases de danza por Zoom.');
  const contact=link('Écrire à Charles sur WhatsApp','https://wa.me/5491127723816?text='+message);
  contact.classList.add('primary');
  const coursePage=link('Réserver mes cours en ligne','https://cheondanse.com/online');
  coursePage.classList.add('zoom-booking');
  coursePage.append(make('span',{class:'zoom-booking-address',text:'cheondanse.com/online'}));
  const details=make('div',{class:'zoom-copy'},
    make('p',{class:'zoom-schedule',text:'Les lundis en direct'}),
    make('h3',{class:'zoom-title',text:heading,'aria-hidden':'true'}),
    make('p',{text:'Apprends les danses traditionnelles françaises, étape par étape.'}),
    make('div',{class:'zoom-actions'},contact,coursePage));
  openModal(heading,make('div',{class:'zoom-presentation'},
    make('div',{class:'zoom-screen'},video),details));
  video.play().catch(()=>{});
}

function lessonSlides(c) {
  const courseSlides=c.slides?.length?c.slides:defaultSlides;
  const atelierVideo=new URL('./presentation/atelier.mp4',import.meta.url).href;
  const atelierSlide={
    title:'Les pas en atelier',
    body:'Observe les appuis et les déplacements pendant la démonstration.',
    video:atelierVideo,
  };
  const slides=[courseSlides[0],atelierSlide,...courseSlides.slice(1)];
  const stage=make('div',{class:'slideshow-stage'});
  let index=0, timer=0, paused=false;
  const previous=button('Précédente',()=>advance(-1));
  const next=button('Suivante',()=>advance(1));
  const count=make('span',{class:'quiet','aria-live':'polite'});
  const automatic=button('Pause',()=>{
    if(index===slides.length-1){paused=false;index=0;draw();return;}
    paused=!paused;
    schedule();
  });
  const fullscreen=button('Plein écran',()=>{
    if(document.fullscreenElement===modal)document.exitFullscreen?.();
    else modal.requestFullscreen?.().catch(handle);
  });
  const progress=make('progress',{class:'slideshow-progress',max:slides.length,'aria-label':'Progression du diaporama'});
  const navigation=make('div',{class:'slideshow-navigation'},
    wrap(previous,count,next),wrap(automatic,fullscreen));
  openModal('Cours de danse en ligne',make('div',{class:'slideshow'},stage,progress,navigation));
  function schedule() {
    clearTimeout(timer);
    automatic.hidden=slides.length<2;
    automatic.textContent=index===slides.length-1?'Revoir le diaporama':paused?'Reprendre':'Pause';
    if(!paused&&index<slides.length-1)timer=window.setTimeout(()=>advance(1),6000);
  }
  function advance(direction) {
    const target=index+direction;
    if(target>=0&&target<slides.length){index=target;draw();}
  }
  function draw() {
    clearURLs(modalURLs);
    const s=slides[index],name=s.title||'Cours en ligne';
    const video=safeLink(s.video),url=safeLink(s.link);
    const image=!video&&s.image?make('img',{hidden:true,alt:s.title||'Illustration du cours'}):null;
    const media=video?make('div',{class:'slide-media'}):image;
    if(video){
      media.classList.add('slide-video-cover');
      media.append(button('Lire la vidéo',()=>{
        paused=true;
        schedule();
        const player=s===atelierSlide
          ?make('video',{class:'atelier-video',src:atelierVideo,controls:true,preload:'none',playsInline:true,'aria-label':'Vidéo · '+name})
          :slideVideo(video,name);
        media.classList.remove('slide-video-cover');
        media.replaceChildren(player||link('Ouvrir la vidéo dans un nouvel onglet',video));
        if(player?.tagName==='VIDEO')player.play().catch(()=>{});
        else if(player)player.focus();
      },{class:'primary'}));
    }
    const slide=make('div',{class:'slide'+(media?' slide-with-media':''),
      onclick:event=>{
        if(!event.target.closest('a,button,video,iframe'))advance(1);
      }},
      make('div',{class:'slide-copy'},title(name,'h3'),s.body?make('p',{text:s.body}):null,
        url?link(s.linkLabel||'Ouvrir le lien',url):null),
      media);
    stage.replaceChildren(slide);
    previous.disabled=index===0;
    next.disabled=index===slides.length-1;
    count.textContent=(index+1)+' / '+slides.length;
    progress.value=index+1;
    if(image)api.asset(s.image).then(blob=>{
      if(image.isConnected){image.src=objectURL(blob,modalURLs);image.hidden=false;}
    }).catch(()=>{});
    schedule();
  }
  stopSlideshow=()=>clearTimeout(timer);
  openedSlide=advance;
  draw();
}
modal.addEventListener('keydown',event=>{
  if(!openedSlide||event.target.closest?.('video,textarea,input,select'))return;
  const backward=['ArrowLeft','PageUp'].includes(event.key);
  const forward=['ArrowRight','PageDown'].includes(event.key) ||
    (event.key===' ' && !event.target.closest?.('button,a'));
  if(backward||forward){
    event.preventDefault();
    openedSlide(backward?-1:1);
  }
});

function render() {
  stopCourseBackdrop?.();
  stopCourseBackdrop=null;
  courseTracks=new Map();
  controls=new Map();
  statusFields=new Map();
  clearURLs(pageURLs);
  const lobby=$('#login'), workspace=$('#workspace'), account=$('#account');
  document.body.classList.toggle('signed-out',!api.identity);
  lobby.hidden=Boolean(api.identity);
  workspace.hidden=!api.identity;
  account.replaceChildren();
  workspace.replaceChildren();
  if(!api.identity)return;
  account.append(make('span',{class:'quiet',text:demo?'Démonstration locale':isAdmin()?'Espace professeur':'Espace élèves'}),
    button('Déconnexion',()=>{if(acceptableChange())logout();},{class:'plain'}));
  const nav=make('nav',{'aria-label':'Liste des cours'},[...state.courses]
    .sort((a,b)=>b.date.localeCompare(a.date)).map(c=>{
      const b=button('',()=>choose(c.id),{'aria-current':String(c.id===selected&&!draft)});
      b.append(make('span',{class:'date',text:formatDate(c.date)}),make('span',{class:'course-nav-title',text:c.title}));
      return b;
    }));
  const sidebar=make('aside',{class:'sidebar'},title('Les cours'),nav,isAdmin()?button('Nouveau cours',openNew,{class:'primary'}):null);
  const main=make('section',{class:'workspace-main'});
  const c=course();
  if(c){
    main.append(...(draft?renderEditCourse(c):renderCourse(c)).filter(Boolean));
  }else main.append(make('div',{class:'paper empty-carnet'},title('Carnet de cours','h1'),quiet('Aucun cours enregistré pour le moment.'),
    isAdmin()?button('Créer un cours',openNew,{class:'primary'}):null));
  workspace.append(make('div',{class:'layout'},sidebar,main));
  const banner=$('.course-banner',main);
  if(banner)stopCourseBackdrop=mountHero(banner);
  if(lastPlayback)showPlaying(lastPlayback);
  cancelAnimationFrame(paintFrame);
  paintFrame=requestAnimationFrame(()=>{for(const u of controls.values())paint(u);});
}

function renderCourse(c) {
  const flyer=c.flyer?button('',()=>resourcePopup({asset:c.flyer,kind:'image',title:'Flyer · '+c.title}),{class:'flyer-button','aria-label':'Agrandir le flyer'}):null;
  if(flyer){
    const img=make('img',{class:'flyer',alt:'Flyer du cours'});
    flyer.append(img);
    api.asset(c.flyer).then(blob=>{if(img.isConnected)img.src=objectURL(blob,pageURLs);}).catch(()=>{});
  }
  const dances=c.players.students.map((entry,index)=>{
    if(entry.used===false)return null;
    const number=String(index+1).padStart(2,'0');
    const jump=button('',()=>{
      const target=controls.get(entry.id)?.card;
      target?.scrollIntoView({block:'start'});
      target?.focus({preventScroll:true});
    },{class:'course-track-link'});
    jump.append(make('span',{class:'course-track-number',text:number}),make('span',{class:'course-track-name',text:itemTitle(entry)}));
    courseTracks.set(entry.id,jump);
    return make('li',{},jump);
  }).filter(Boolean);
  const itinerary=dances.length?make('div',{class:'course-itinerary'},title('Danses du cours','h2'),
    make('ol',{},dances)):null;
  const background=make('div',{class:'gate-media','aria-hidden':'true'},
    make('img',{class:'gate-image gate-current',src:'accueil/danse.webp',alt:'',width:768,height:432}));
  const header=make('header',{class:'course-head course-banner'},background,make('div',{class:'course-banner-content'},make('div',{class:'header-row'},
    make('div',{},make('div',{class:'kicker',text:formatDate(c.date)}),title(c.title,'h1'),
      wrap(button('Infos sur les cours en ligne',showZoomReel,{class:'primary zoom-trigger'}),isAdmin()?button('Modifier le cours',startEdit,{class:'primary'}):null)),flyer),itinerary),
    make('button',{type:'button',class:'gate-motion',hidden:true,'aria-label':'Mettre le fond animé en pause'}));
  return [header,renderPlayer('students',c.players.students),renderResources(c.resources),
    c.note?make('section',{class:'paper section-gap'},title('Notes du cours'),make('p',{class:'session-note',text:c.note})):null,
    renderComments(c),renderPlayer('show',c.players.show)];
}
function renderResources(resources) {
  if(!resources?.length)return null;
  return make('section',{class:'paper section-gap'},title('Ressources du cours'),wrap(resources.map(item=>button(item.title||kinds[item.kind],()=>resourcePopup(item)))));
}
function renderComments(c) {
  const entries=(state.comments[c.id]||[]).slice();
  const list=make('div',{},entries.map(item=>make('article',{class:'comment'},
    make('strong',{text:item.name}),make('p',{text:item.message}))));
  const name=make('input',{placeholder:'Prénom',required:true,maxLength:100});
  const message=make('textarea',{placeholder:'Ton commentaire',required:true,maxLength:2000});
  const send=make('button',{class:'primary',text:'Publier le commentaire'});
  const form=make('form',{onsubmit:async event=>{
    event.preventDefault();
    send.disabled=true;
    try{
      const result=await api.comment(c.id,{name:name.value,message:message.value});
      (state.comments[c.id]??=[]).push(result);
      list.append(make('article',{class:'comment'},make('strong',{text:result.name}),make('p',{text:result.message})));
      message.value='';
    }catch(error){handle(error);}
    finally{send.disabled=false;}
  }},make('div',{class:'field-grid'},label('Ton nom',name),label('Commentaire',message)),make('p',{},send));
  return make('section',{class:'paper section-gap'},title('Commentaires'),list,form);
}
function waveFor(item) {
  const asset=item.asset;
  if(waveforms.has(asset))return waveforms.get(asset);
  const pending=desk.buffer(asset).then(buffer=>{
    const track=buffer.getChannelData(0);
    const peaks=new Float32Array(720);
    for(let i=0;i<peaks.length;i++){
      const first=Math.floor(i*track.length/peaks.length);
      const last=Math.floor((i+1)*track.length/peaks.length);
      let peak=0;
      for(let position=first;position<last;position++)peak=Math.max(peak,Math.abs(track[position]));
      peaks[i]=peak;
    }
    waveforms.set(asset,peaks);
    for(const u of controls.values())if(u.entry.asset===asset)paint(u);
    return peaks;
  }).catch(error=>{
    waveforms.delete(asset);
    throw error;
  });
  waveforms.set(asset,pending);
  return pending;
}
function paint(u) {
  if(!u.canvas.isConnected)return;
  const w=u.canvas.clientWidth, h=u.canvas.clientHeight;
  if(!w||!h)return;
  const density=window.devicePixelRatio||1;
  u.canvas.width=Math.round(w*density);
  u.canvas.height=Math.round(h*density);
  const ctx=u.canvas.getContext('2d');
  ctx.scale(density,density);
  const duration=trackDuration(u.entry)||1;
  const start=u.entry.start??0, end=u.entry.end??duration;
  if(start>0||end<duration){
    ctx.fillStyle='#DCEAF6';
    ctx.fillRect(w*start/duration,0,w*(end-start)/duration,h);
  }
  ctx.fillStyle='#8DBBE3';
  ctx.fillRect(0,h/2,w,1);
  const cached=waveforms.get(u.entry.asset);
  const fromIndex=state.assets[u.entry.asset]?.peaks;
  const peaks=cached instanceof Float32Array?cached:fromIndex?Uint8Array.from(atob(fromIndex),character=>character.charCodeAt(0)):null;
  const scale=peaks instanceof Uint8Array?1/255:1;
  if(peaks?.length){
    ctx.fillStyle='#26344F';
    for(let x=0;x<w;x+=2.4){
      const amount=Math.max(.8,Math.sqrt(peaks[Math.min(peaks.length-1,Math.floor(x/w*peaks.length))]*scale)*h*.46);
      ctx.fillRect(x,h/2-amount,1.35,amount*2);
    }
  }
  for(const m of u.entry.markers){
    ctx.fillStyle='#A8262F';
    ctx.fillRect(Math.min(w-2,w*m.at/duration),0,2,h);
  }
}
function updateCursor(u,timePosition) {
  if(!u)return;
  const duration=trackDuration(u.entry)||1;
  u.line.style.left=Math.min(99.9,100*timePosition/duration)+'%';
  u.canvas.setAttribute('aria-valuenow',String(Math.round(timePosition*100)/100));
  u.time.textContent=clock(timePosition)+' / '+clock(duration);
}
function showPlaying(event) {
  lastPlayback=event;
  for(const [key,output] of statusFields){
    const text=event.player===key?event.message:event.player?'':event.message||'';
    if(output.textContent!==text)output.textContent=text;
    output.dataset.count=String(Boolean(event.countdown&&event.player===key));
  }
  const active=new Map((event.active||[]).map(row=>[row.id,row.time]));
  for(const [id,jump] of courseTracks){
    const isCurrent=event.player==='students'&&active.has(id);
    if(isCurrent)jump.setAttribute('aria-current','true');
    else if(jump.hasAttribute('aria-current'))jump.removeAttribute('aria-current');
  }
  for(const u of controls.values()){
    const now=active.get(u.entry.id);
    const progress=u.entry.id===event.entryId&&!event.active?.length?event.message||'':'';
    if(u.progress.textContent!==progress)u.progress.textContent=progress;
    const isCurrent=now!==undefined&&u.key===event.player;
    u.card.classList.toggle('playing',isCurrent);
    if(isCurrent){
      if(!waveforms.has(u.entry.asset)&&!state.assets[u.entry.asset]?.peaks)Promise.resolve(waveFor(u.entry)).catch(()=>{});
      updateCursor(u,now);
    }else if(u.wasPlaying){
      updateCursor(u,cursorOf(u.entry));
    }
    u.wasPlaying=isCurrent;
  }
}
window.addEventListener('resize',()=>{
  cancelAnimationFrame(paintFrame);
  paintFrame=requestAnimationFrame(()=>{for(const u of controls.values())paint(u);});
});

function playFrom(key,entry,at=entry.start??0,includeCountdown=false) {
  const playback=structuredClone(entry);
  const end=playback.end??trackDuration(entry);
  if(at>=end) playback.end=null;
  playback.start=at;
  desk.play(key,[playback],playerSettings(key,includeCountdown));
}
function previewTransition(key,list,index) {
  const rows=trimPlanForPreview(planSequence(list,track=>state.assets[track]?.duration||0),index);
  desk.play(key,[],{rows});
}
function renderPlayer(key,list,editing=false) {
  const output=make('p',{class:'play-status',role:'status'});
  statusFields.set(key,output);
  const head=make('div',{class:'player-header'},make('div',{class:'header-row'},title(labels[key]),
    make('span',{class:'quiet',text:list.length+(list.length===1?' morceau':' morceaux')})),
    make('div',{class:'player-toolbar tools'},
      button('Tout lire',()=>desk.play(key,list,playerSettings(key)),{class:'primary',disabled:!list.length}),
      button('Arrêter',()=>desk.stop('Lecture arrêtée.'),{disabled:!list.length}),
      check('Décompte de 5 s',playbackOptions[key].enabled,value=>playbackOptions[key].enabled=value),
      check('Décompte sonore',playbackOptions[key].audible,value=>playbackOptions[key].audible=value)),output);
  if(editing){
    head.append(wrap(button('Ajouter depuis la bibliothèque',()=>pickFromLibrary(key,list)),
      dropButton(key,list)));
  }
  return make('section',{class:'player','aria-label':labels[key]},head,
    list.map((entry,i)=>renderTrack(key,list,entry,i,editing)),
    list.length?null:quiet('Aucun morceau dans ce lecteur.'));
}
function renderTrack(key,list,item,index,editing) {
  const duration=trackDuration(item);
  const canvas=make('canvas',{class:'wave',tabIndex:0,role:'slider','aria-label':'Position dans '+itemTitle(item),
    'aria-valuemin':'0','aria-valuemax':String(duration)});
  const time=make('span',{class:'track-time'});
  const line=make('div',{class:'playline'});
  const card=make('article',{class:'track',tabIndex:-1});
  const progress=make('p',{class:'track-progress',role:'status'});
  const ui={canvas,time,line,card,progress,entry:item,key,wasPlaying:false};
  controls.set(item.id,ui);
  const waveform=button('Afficher la forme d’onde',async()=>{
    waveform.disabled=true;
    try{await waveFor(item);waveform.hidden=true;}
    catch(error){handle(error);}
    finally{waveform.disabled=false;}
  },{hidden:waveforms.get(item.asset) instanceof Float32Array || Boolean(state.assets[item.asset]?.peaks)});
  const setCursor=value=>{
    cursors.set(item.id,Math.max(0,Math.min(duration,value)));
    updateCursor(ui,cursorOf(item));
  };
  canvas.addEventListener('click',event=>{
    const box=canvas.getBoundingClientRect();
    setCursor((event.clientX-box.left)*duration/box.width);
  });
  canvas.addEventListener('keydown',event=>{
    const values={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,Home:-duration,End:duration};
    if(Object.hasOwn(values,event.key)){
      event.preventDefault();
      setCursor(cursorOf(item)+values[event.key]);
    }
  });
  updateCursor(ui,cursorOf(item));
  const numberEdit=make('input',{type:'number',min:1,max:list.length,step:1,value:index+1,class:'order-input',
    'aria-label':'Position de '+itemTitle(item),
    onchange:event=>{
      const target=Math.min(list.length,Math.max(1,Math.trunc(Number(event.target.value)||index+1)))-1;
      if(target!==index){list.splice(index,1);list.splice(target,0,item);render();}
      else event.target.value=index+1;
    }});
  const rowTitle=make('div',{class:'header-row track-head'},
    make('div',{class:'track-title'},make('span',{class:'track-number',text:String(index+1).padStart(2,'0')}),title(itemTitle(item),'h3')),
    editing?wrap(numberEdit,button('Retirer',()=>{list.splice(index,1);desk.stop();render();})):
      key==='students'?make('span',{class:'sequence-label',text:item.used?'Utilisé en cours':'Prévu, non utilisé'}):null);
  const markers=[...item.markers].sort((a,b)=>a.at-b.at);
  const markerLine=markers.length?wrap(markers.map((mark,i)=>button('Repère '+(i+1)+' · '+(mark.label||clock(mark.at,true)),()=>{
    const panel=make('div',{},quiet(clock(mark.at,true)),mark.note?make('p',{class:'session-note',text:mark.note}):null,
      wrap(button('Lire depuis ce repère',()=>{closeModal();setCursor(mark.at);playFrom(key,item,mark.at);},{class:'primary'}),
      button('Placer le curseur ici',()=>{setCursor(mark.at);closeModal();})));
    openModal(mark.label||'Repère '+(i+1),panel);
  },{class:'mark',title:mark.note||mark.label||clock(mark.at,true)}))):null;
  const start=button('Lire',()=>playFrom(key,item,cursorOf(item),true),{class:'primary'});
  const loops=make('details',{},make('summary',{text:'Boucle entre deux points'}),loopEditor(key,item,markers));
  const resourceButtons=make('div',{class:'tools track-resources',role:'group','aria-label':'Ressources de '+itemTitle(item)},
    button('Carte de France',()=>place(item),{'aria-haspopup':'dialog'}),
    Object.entries(trackResourceGroups)
      .filter(([kind])=>kind!=='link'||item.resources.some(resource=>resource.kind==='link'))
      .map(([kind,{label}])=>button(label,()=>trackResources(item,kind),{'aria-haspopup':'dialog'})));
  card.append(...[rowTitle,make('div',{class:'plot'},canvas,line),
    wrap(start,button('Arrêter',()=>desk.stop('Lecture arrêtée.')),time,waveform,
      markers.length?button('Lire au repère suivant',()=>{
        const active=desk.current?.find(x=>x.id===item.id);
        const next=markers.find(x=>x.at>(active?.time??cursorOf(item))+.025);
        if(next){setCursor(next.at);playFrom(key,item,next.at);}
        else notify('Tu es au dernier repère.');
      }):null),
    progress,markerLine,loops,item.details?make('p',{class:'session-note note',text:item.details}):null,
    resourceButtons,
    editing?trackEditor(key,list,item,index,setCursor):null].flat(Infinity).filter(Boolean));
  return card;
}
function loopEditor(key,item,markers) {
  const select=(selectedValue)=>make('select',{},make('option',{value:'',text:'Saisie manuelle'}),
    markers.map((p,i)=>make('option',{value:String(i),text:(p.label||'Repère '+(i+1))+' · '+clock(p.at,true),selected:String(i)===selectedValue})));
  const a=make('input',{type:'text',inputMode:'decimal',value:clock(markers[0]?.at??cursorOf(item),true),'aria-label':'Temps A'});
  const b=make('input',{type:'text',inputMode:'decimal',value:clock(markers[1]?.at??(item.end??trackDuration(item)),true),'aria-label':'Temps B'});
  const from=select(markers.length?'0':''), to=select(markers.length>1?'1':'');
  from.onchange=()=>{if(from.value!=='')a.value=clock(markers[Number(from.value)].at,true);};
  to.onchange=()=>{if(to.value!=='')b.value=clock(markers[Number(to.value)].at,true);};
  a.oninput=()=>from.value='';
  b.oninput=()=>to.value='';
  return make('div',{},make('div',{class:'field-grid'},label('De A',from),label('À B',to),
    make('div',{},a,button('A au curseur',()=>{a.value=clock(cursorOf(item),true);from.value='';})),
    make('div',{},b,button('B au curseur',()=>{b.value=clock(cursorOf(item),true);to.value='';}))),
    make('p',{},button('Lancer la boucle',()=>{
      const start=seconds(a.value),end=seconds(b.value);
      if(start===null||end===null||end<=start)return notify('Vérifie les deux bornes de la boucle.');
      desk.loop(key,item,start,end,playerSettings(key));
    })));
}
function textField(caption,value,update,options={}) {
  const input=make('input',{type:'text',value:value??'',oninput:e=>update(e.target.value),...options});
  return label(caption,input);
}
function textarea(caption,value,update,options={}) {
  return label(caption,make('textarea',{value:value??'',oninput:e=>update(e.target.value),...options}));
}
function percentage(caption,value,update) {
  return label(caption,make('input',{type:'number',min:0,max:100,step:1,value:Math.round(100*(value??1)),
    onchange:event=>{const n=Math.max(0,Math.min(100,Number(event.target.value)||0));event.target.value=n;update(n/100);}}));
}
function timeField(caption,value,update,opts={}) {
  return label(caption,make('input',{type:'text',inputMode:'decimal',value:value===null?'':clock(value,true),placeholder:opts.optional?'Fin du fichier':'0:00',
    onchange:event=>{
      const v=seconds(event.target.value);
      if(v===null&&!opts.optional){event.target.value=clock(value??0,true);return notify('Indique un temps comme 1:23,50.');}
      if(v===null&&event.target.value.trim()){event.target.value=value===null?'':clock(value,true);return notify('Indique un temps comme 1:23,50.');}
      update(v);
      if(v!==null)event.target.value=clock(v,true);
    }}));
}
function details(caption, ...children) {
  return make('details',{class:'edit-fields'},make('summary',{text:caption}),children);
}
function trackEditor(key,list,item,index,setCursor) {
  const updateClip=()=>{const u=controls.get(item.id);if(u)paint(u);};
  const main=make('div',{class:'field-grid'},
    textField('Titre affiché',item.title,value=>item.title=value,{maxLength:160}),
    textField('Commune ou région d’origine',item.origin,value=>item.origin=value,{maxLength:180,placeholder:'Exemple · Berry'}),
    timeField('Point de départ',item.start,value=>{item.start=value;setCursor(value);updateClip();}),
    timeField('Point de fin',item.end,value=>{item.end=value;updateClip();},{optional:true}),
    percentage('Volume du morceau (%)',item.volume,value=>item.volume=value),
    timeField('Fondu de début hors superposition',item.fadeIn??0,value=>item.fadeIn=Math.min(60,value)),
    timeField('Fondu de fin hors superposition',item.fadeOut??0,value=>item.fadeOut=Math.min(60,value)),
    key==='students'?check('Utilisé pendant le cours',item.used,value=>item.used=value):null,
    textarea('Note du morceau',item.details,value=>item.details=value,{maxLength:3000}));
  const sectionMarks=make('div');
  const refreshMarks=()=>{
    const markers=[...item.markers].sort((a,b)=>a.at-b.at);
    sectionMarks.replaceChildren(
      quiet('Clique sur la barre de lecture pour choisir la position d’un repère, puis ajoute sa note.'),
      make('div',{},markers.map((m,i)=>make('div',{class:'edit-row'},
        timeField('Repère '+(i+1),m.at,value=>{m.at=Math.min(trackDuration(item),value);updateClip();}),
        textField('Nom',m.label,value=>m.label=value,{maxLength:100}),
        textField('Note du repère',m.note,value=>m.note=value,{maxLength:1000}),
        button('Supprimer',()=>{item.markers=item.markers.filter(x=>x.id!==m.id);refreshMarks();updateClip();})
      ))),
      button('Ajouter un repère au curseur',()=>{
        const at=cursorOf(item);
        if(item.markers.length>=200)return notify('Cette piste a déjà 200 repères.');
        if(item.markers.some(x=>Math.abs(x.at-at)<.02))return notify('Il y a déjà un repère à cet endroit.');
        item.markers.push({id:uid(),at,label:'',note:''});
        refreshMarks();
        updateClip();
      })
    );
  };
  refreshMarks();
  const trans=item.transition;
  const next=list[index+1];
  const transition=next?details('Transition vers le morceau '+(index+2),
    quiet('Le raccord commence à la fin choisie, moins la durée de superposition. Le morceau suivant commence à son propre point de départ.'),
    make('div',{class:'field-grid'},
      label('Superposition (secondes)',make('input',{type:'number',min:0,max:60,step:.1,value:trans.overlap,
        onchange:e=>{trans.overlap=Math.max(0,Math.min(60,Number(e.target.value)||0));e.target.value=trans.overlap;}})),
      label('Effet sur le morceau sortant',make('select',{onchange:e=>trans.effect=e.target.value},
        make('option',{value:'',text:'Aucun',selected:!trans.effect}),
        Object.entries(toolsText).map(([v,name])=>make('option',{value:v,text:name,selected:v===trans.effect})))),
      percentage('Volume du morceau sortant (%)',trans.outVolume,value=>trans.outVolume=value),
      percentage('Volume du morceau entrant (%)',trans.inVolume,value=>trans.inVolume=value),
      check('Fondu sortant',trans.fadeOut,value=>trans.fadeOut=value),
      check('Fondu entrant',trans.fadeIn,value=>trans.fadeIn=value)),
    make('p',{},button('Écouter le raccord',()=>previewTransition(key,list,index)))):null;
  return [details('Réglages du morceau',main),details('Repères et notes',sectionMarks),
    details('Vidéos, costumes, livres et liens',resourceEditor(item.resources)),transition];
}
function editAssetField(caption,accept,kind,current,update) {
  const input=make('input',{type:'file',accept});
  const display=make('span',{class:'note',text:state.assets[current]?.name||'Aucun fichier'});
  const remove=button('Retirer le fichier',()=>{
    update('');
    display.textContent='Aucun fichier';
    remove.hidden=true;
  },{hidden:!current});
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.disabled=true;
    try{
      const asset=await uploadAsset(file,kind);
      update(asset.id);
      display.textContent=asset.name;
      remove.hidden=false;
    }catch(error){handle(error);}
    finally{input.value='';input.disabled=false;}
  };
  return make('div',{},label(caption,input),wrap(display,remove));
}
function resourceEditor(list) {
  const box=make('div');
  const renderRows=()=>{
    box.replaceChildren(...list.map((r,index)=>{
      const inlineTitle=textField('Titre',r.title,value=>r.title=value,{maxLength:160});
      const type=label('Type',make('select',{onchange:e=>{
        r.kind=e.target.value;
        r.asset='';
        renderRows();
      }},Object.entries(kinds).map(([key,text])=>make('option',{value:key,text,selected:r.kind===key}))));
      const setFile=r.kind==='image'||r.kind==='pdf';
      return make('div',{class:'resource-row'},
        make('div',{class:'field-grid'},type,inlineTitle,
          textField('Lien HTTP ou HTTPS',r.url,value=>r.url=value,{type:'url',placeholder:'https://',maxLength:2000}),
          setFile?editAssetField(r.kind==='pdf'?'Joindre un PDF':'Joindre une image',r.kind==='pdf'?'.pdf':'image/png,image/jpeg,image/webp,image/gif',
            r.kind,r.asset,v=>r.asset=v):null),
        wrap((r.url||r.asset)?button('Voir la ressource',()=>resourcePopup(r)):null,
          button('Retirer la ressource',()=>{list.splice(index,1);renderRows();})));
    }),make('p',{},button('Ajouter une ressource',()=>{
      list.push({id:uid(),title:'',kind:'video',url:'',asset:''});renderRows();
    })));
  };
  renderRows();
  return box;
}
function slideEditor(list) {
  const box=make('div');
  const draw=()=>{
    box.replaceChildren(...list.map((s,index)=>make('div',{class:'resource-row'},
      title('Diapositive '+(index+1),'h4'),
      make('div',{class:'field-grid'},textField('Titre',s.title,value=>s.title=value,{maxLength:160}),
        textarea('Texte',s.body,value=>s.body=value,{maxLength:1500}),
        textField('Vidéo de la diapositive',s.video,value=>s.video=value,{type:'url',placeholder:'Lien YouTube, Vimeo ou MP4',maxLength:2000}),
        editAssetField('Image de la diapositive','image/png,image/jpeg,image/webp,image/gif','image',s.image,v=>s.image=v),
        textField('Lien du bouton',s.link,value=>s.link=value,{type:'url',placeholder:'Lien d’inscription, par exemple',maxLength:2000}),
        textField('Texte du bouton',s.linkLabel,value=>s.linkLabel=value,{maxLength:80})),
      quiet('Si une vidéo et une image sont renseignées, la diapositive affiche la vidéo.'),
      wrap(button('Retirer cette diapositive',()=>{list.splice(index,1);draw();}))),
      ),make('p',{},button('Ajouter une diapositive',()=>{
        list.push({id:uid(),title:'',body:'',video:'',link:'',linkLabel:'',image:''});draw();
      })));
  };
  draw();
  return box;
}
function renderEditCourse(c) {
  const header=make('header',{class:'course-head'},make('div',{class:'kicker',text:'Espace professeur'}),
    title(c.title||'Nouveau cours','h1'));
  return [header,make('section',{class:'paper section-gap'},title('Fiche du cours','h2'),
    make('div',{class:'field-grid'},
      textField('Titre du cours',c.title,value=>c.title=value,{id:'course-title',maxLength:160,required:true}),
      label('Date du cours',make('input',{type:'date',value:c.date,oninput:e=>c.date=e.target.value,required:true})),
      textarea('Notes du professeur',c.note,value=>c.note=value,{maxLength:8000}),
      editAssetField('Flyer du cours','image/jpeg,image/png,image/webp,image/gif','image',c.flyer,value=>c.flyer=value)),
    details('Ressources du cours',resourceEditor(c.resources)),
    details('Diaporama des cours en ligne',slideEditor(c.slides),
      button('Prévisualiser le diaporama',()=>lessonSlides(c)))),
    renderPlayer('students',c.players.students,true),renderPlayer('show',c.players.show,true),
    make('div',{class:'tools sticky-edit'},
      button('Enregistrer le cours',saveCourse,{class:'primary',id:'save-course'}),
      button('Quitter le brouillon',()=>{if(acceptableChange()){desk.stop();draft=null;render();}}))];
}

function pickFromLibrary(key,list) {
  const source=Object.values(state.assets).filter(x=>x.kind==='audio').sort((a,b)=>a.name.localeCompare(b.name,'fr'));
  const input=make('input',{type:'search',placeholder:'Chercher par titre'});
  const hits=make('div',{class:'resource-row'});
  openModal('Bibliothèque audio',make('div',{},label('Recherche',input),hits,
    button('Importer des MP3',()=>{closeModal();pickUploads(key,list);},{class:'primary'})));
  const draw=()=>{
    const normalize=text=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const filter=normalize(input.value.trim());
    const matching=source.filter(x=>normalize(x.name).includes(filter));
    hits.replaceChildren(...(matching.length?matching.map(a=>make('div',{class:'header-row resource-row'},
      make('div',{},a.name,quiet(clock(a.duration))),
      button('Ajouter',()=>{
        if(list.length>=100)return notify('Cette liste contient déjà 100 morceaux.');
        list.push(newEntry(a));
        closeModal();
        render();
        notify('Morceau ajouté.');
      }))):[quiet('Aucun morceau trouvé.')]));
  };
  input.oninput=draw;
  draw();
  input.focus();
}
function dropButton(key,list) {
  const target=button('Importer ou glisser des MP3',()=>pickUploads(key,list),{class:'primary drop-audio'});
  const isFileDrop=event=>Array.from(event.dataTransfer?.types??[]).includes('Files');
  for(const name of ['dragenter','dragover']){
    target.addEventListener(name,event=>{
      if(!isFileDrop(event))return;
      event.preventDefault();
      event.dataTransfer.dropEffect='copy';
      target.classList.add('dragging');
    });
  }
  target.addEventListener('dragleave',()=>target.classList.remove('dragging'));
  target.addEventListener('drop',event=>{
    if(!isFileDrop(event))return;
    event.preventDefault();
    target.classList.remove('dragging');
    void importTracks(key,list,[...event.dataTransfer.files]);
  });
  return target;
}
function pickUploads(key,list) {
  const input=make('input',{type:'file',accept:'.mp3,.wav,.m4a,.ogg,audio/*',multiple:true,hidden:true});
  document.body.append(input);
  input.addEventListener('cancel',()=>input.remove(),{once:true});
  input.addEventListener('change',()=>{
    const files=[...input.files];
    input.remove();
    void importTracks(key,list,files);
  },{once:true});
  input.click();
}
async function importTracks(key,list,files) {
  if(!files.length)return;
  if(busy)return notify('Attends la fin de l’import en cours.');
  busy=true;
  let added=0;
  const skipped=[];
  try{
    for(const file of files){
      if(list.length>=100){skipped.push(file.name);continue;}
      if(!draft||list!==draft.players[key])break;
      notify('Import de '+file.name);
      try{
        const asset=await uploadAsset(file,'audio');
        if(!list.some(x=>x.asset===asset.id)){list.push(newEntry(asset));added++;}
      }catch(error){
        if(error?.status===401){handle(error);break;}
        skipped.push(file.name+' ('+error.message+')');
      }
    }
    render();
    if(skipped.length){
      openModal('Résultat de l’import',make('div',{},quiet(added+' morceau(x) ajouté(s).'),
        make('ul',{},skipped.map(name=>make('li',{text:name})))));
    }else notify(added+' morceau'+(added===1?' ajouté.':'x ajoutés.'));
  }finally{busy=false;}
}
function getAudioDuration(file) {
  return new Promise((resolve,reject)=>{
    const audio=new Audio(), object=URL.createObjectURL(file);
    const finish=(error,duration)=>{
      clearTimeout(timer);
      audio.onloadedmetadata=null;audio.onerror=null;
      audio.removeAttribute('src');
      URL.revokeObjectURL(object);
      if(error)reject(error);else resolve(duration);
    };
    const timer=setTimeout(()=>finish(new Error('Ouverture du MP3 trop longue.')),12000);
    audio.preload='metadata';
    audio.onloadedmetadata=()=>{
      if(Number.isFinite(audio.duration)&&audio.duration>=.05)finish(null,audio.duration);
      else finish(new Error('Durée audio illisible.'));
    };
    audio.onerror=()=>finish(new Error('Ce fichier audio est illisible.'));
    audio.src=object;
  });
}
async function uploadAsset(file,kind) {
  if(file.size>64*1024*1024)throw new Error('Ce fichier dépasse 64 Mo.');
  const duration=kind==='audio'?await getAudioDuration(file):0;
  let peaks='';
  if(kind==='audio'){
    try{
      const audio=await desk.context.decodeAudioData(await file.arrayBuffer());
      const samples=audio.getChannelData(0);
      const bars=new Uint8Array(480);
      for(let i=0;i<bars.length;i++){
        let peak=0;
        const first=Math.floor(i*samples.length/bars.length),last=Math.floor((i+1)*samples.length/bars.length);
        for(let j=first;j<last;j++)peak=Math.max(peak,Math.abs(samples[j]));
        bars[i]=Math.round(Math.min(1,peak)*255);
      }
      peaks=btoa(String.fromCharCode(...bars));
    }catch{}
  }
  const asset=await api.upload(file,kind,duration,peaks);
  state.assets[asset.id]=asset;
  return asset;
}

mountHero($('.gate-hero'));
$('#public-zoom').addEventListener('click',showZoomReel);
const loginForm=$('#login-form');
if (window.CHE_WAITING_FOR_SERVER === true && !demo) {
  loginForm.hidden = true;
  $('#server-pending').hidden = false;
}
if(demo){
  const info=$('#demo-info');
  info.hidden=false;
  info.textContent='Démo locale · code élève « danse-essai » · code professeur « onlineclases ».';
  loginForm.querySelector('[name=role]').value='admin';
}
loginForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=new FormData(loginForm);
  const feedback=$('#login-feedback');
  const submit=loginForm.querySelector('button');
  feedback.textContent=demo?'Ouverture de la démonstration…':'Connexion…';
  submit.disabled=true;
  try{
    await api.login(form.get('role'),form.get('code'));
    await refresh();
    loginForm.querySelector('[name=code]').value='';
    if(location.hash==='#acces')history.replaceState(null,'',location.pathname+location.search);
    window.scrollTo({top:0,behavior:'instant'});
    feedback.textContent='';
  }catch(error){
    api.logout();
    feedback.textContent=error.message;
  }finally{submit.disabled=false;}
});
if(api.identity)refresh().catch(()=>logout());
else render();
