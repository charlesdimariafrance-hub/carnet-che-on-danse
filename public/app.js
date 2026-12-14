import { t, translatePage, currentLanguage, setLanguage, interfaceLocale } from './i18n.js?v=rythme';
import {AudioDesk, clock, seconds, planSequence, trimPlanForPreview} from './audio.js?v=transport';
import {OnlineApi, DemoApi, tourApi, previewMode, newCourse, newEntry, defaultSlides, uid} from './access.js?v=transport';

import { mapOrigin } from './map-origin.js?v=rythme';
import { mountHero } from './hero.js?v=rythme';
import { hasVisited, resumeVisit, startVisit, finishVisit, visitPhase, narrate, stopNarration } from './tour.js?v=rythme';

const $=(selector,root=document)=>root.querySelector(selector);
const demo=previewMode();
const visitParam=new URLSearchParams(location.search).get('visite');
let tour=visitParam==='1'?resumeVisit():null;
if(visitParam==='1'&&!tour)history.replaceState(null,'',location.pathname+'?visite=fin');
let api=tour?tourApi():demo?new DemoApi():new OnlineApi();
let tourStage=-1,tourTimer,tourMuted=false,tourGroup='';
const tourPanel=$('#tour-panel');
const tourGroups=$('#tour-groups');
const modal=$('#modal'), modalBody=$('#modal-body');
const labels={get students(){return t('Lecteur des élèves');},get show(){return t('Lecteur de représentation');}};
const kinds={get video(){return t('Vidéo');},get image(){return t('Image ou costume');},get pdf(){return t('PDF ou livre');},get link(){return t('Lien');},get diagram(){return t('Cinétique et Laban');}};
const toolsText={get scratch(){return 'Scratch';},get echo(){return t('Écho court');},get filter(){return t('Filtre passe-bas');}};
const notifyNode=$('#notice');
let state={assets:{},courses:[],comments:{}}, selected='', draft=null, noticeTimer=0, busy=false;
let cleanupMap=null, stopCourseBackdrop=null;
let courseTracks=new Map(), lastPlayback;
let stopSlideshow=null;
let openedSlide=null, modalURLs=new Set(), pageURLs=new Set(), paintFrame=0;
let controls=new Map(), statusFields=new Map();
const cursors=new Map(), waveforms=new Map(), playbackOptions={
  students:{enabled:false,audible:true},show:{enabled:false,audible:true}
};
const desk=new AudioDesk((id,signal)=>api.asset(id,signal),id=>state.assets[id]?.duration||0,showPlaying);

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
  notify(error?.message || t('Cette action n’a pas pu aboutir.'));
}
function formatDate(date) {
  if(!date)return '';
  const value=new Date(date+'T12:00:00');
  return Number.isNaN(value.getTime())?date:new Intl.DateTimeFormat(interfaceLocale(),{day:'numeric',month:'long',year:'numeric'}).format(value);
}
const itemTitle=item=>item.title||state.assets[item.asset]?.name.replace(/\.[^.]+$/,'')||t('Morceau');
const isAdmin=()=>api.identity?.role==='admin';
const course=()=>draft||state.courses.find(c=>c.id===selected);
const playerSettings=(key,useCountdown=true)=>({count:useCountdown&&playbackOptions[key].enabled?5:0,audible:playbackOptions[key].audible});
const trackDuration=item=>state.assets[item.asset]?.duration||0;
const cursorOf=item=>cursors.get(item.id)??item.start??0;
const currentPosition=(key,item)=>desk.position(key,item.id)??cursorOf(item);
const hasUnsaved=()=>draft&&JSON.stringify(draft)!==JSON.stringify(state.courses.find(c=>c.id===draft.id));
const acceptableChange=()=>!hasUnsaved()||window.confirm(t('Quitter ce brouillon ? Les modifications de cette fiche ne seront pas enregistrées.'));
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
function openNew(courseTitle=''){
  if(!acceptableChange())return;
  desk.stop();
  draft={...newCourse(),date:dateInput(),title:courseTitle};
  render();
  $('#course-title')?.focus();
}
function newPlaylist(){
  const themes=[
    'Danses circulaires celtiques',
    'Danses circulaires de Roumanie',
    'Danses circulaires de Bulgarie',
    'Danses circulaires sacrées'
  ];
  openModal(t('Nouvelle playlist'),wrap(themes.map(theme=>button(t(theme),()=>{
    closeModal();
    openNew(t(theme));
  }))));
}
function startEdit() {
  draft=structuredClone(course());
  render();
  $('#course-title')?.focus();
}
async function saveCourse() {
  if(!draft||busy)return;
  if(!draft.title.trim()||!draft.date)return notify(t('Indique le titre et la date du cours.'));
  for(const item of Object.values(draft.players).flat()){
    if(item.end!==null && item.end<=item.start) return notify(t('La fin du passage doit suivre son début pour « ')+itemTitle(item)+' ».');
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
    notify(t('Cours enregistré.'));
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
  const mapNode=make('div',{class:'origin-map',role:'region','aria-label':t('Carte de France avec origine du morceau')});
  const status=make('p',{class:'quiet','aria-live':'polite',text:origin?t('Recherche du lieu…'):t('Aucun lieu d’origine indiqué.')});
  const closer=button('+',()=>map.zoomIn(1,{animate:false}),{'aria-label':t('Agrandir la carte'),title:t('Agrandir la carte')});
  const wider=button('−',()=>map.zoomOut(1,{animate:false}),{'aria-label':t('Réduire la carte'),title:t('Réduire la carte')});
  const france=button(t('Toute la France'),()=>map.fitBounds(franceBounds,frameOptions()));
  const locate=origin?button(t('Voir l’origine'),()=>{
    if(position)map.setView(position.latLng,position.regional?8:12,{animate:false});
  },{disabled:true}):null;
  const controls=wrap(closer,wider,france,locate);
  openModal(t('Carte de France · ')+itemTitle(item),make('div',{},
    origin?make('p',{text:t('Origine indiquée — ')+origin}):null,
    leaflet?controls:null,leaflet?mapNode:null,status,
    wrap(link(t('Ouvrir dans Google Maps'),external))));
  if(!leaflet){
    status.textContent=t('La carte est indisponible. Tu peux ouvrir le lieu dans Google Maps.');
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
      status.textContent=t('Lieu non localisé. Précise la commune avec son code postal ou recherche-la dans Google Maps.');
      return;
    }
    position=result;
    const pin=leaflet.divIcon({className:'origin-marker',html:'<span></span>',iconSize:[26,32],iconAnchor:[13,31],tooltipAnchor:[0,-27]});
    const description=result.regional?t('Point de repère dans la région ')+origin:origin;
    const marker=leaflet.marker(result.latLng,{icon:pin}).addTo(map);
    marker.getElement().setAttribute('aria-label',description);
    marker.bindTooltip(make('span',{text:origin}),{direction:'top',permanent:true,className:'origin-tooltip'});
    locate.disabled=false;
    status.textContent=result.regional?t('L’épingle indique un point de repère dans la région.'):t('L’épingle indique le lieu d’origine.');
  }).catch(()=>{
    if(!controller.signal.aborted)status.textContent=t('Recherche momentanément indisponible. Tu peux ouvrir le lieu dans Google Maps.');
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
  openModal(item.title || kinds[item.kind] || t('Ressource'),content);
  void fillResource(item,content);
}
async function fillResource(item,content) {
  content.replaceChildren(quiet(t('Ouverture…')));
  try{
    const blob=item.asset?await api.asset(item.asset):null;
    if(!content.isConnected)return;
    const url=blob?objectURL(blob,modalURLs):safeLink(item.url);
    if(!url)throw new Error(t('Ce lien est indisponible.'));
    const open=wrap(link(item.kind==='pdf'?t('Ouvrir le PDF en plein écran'):t('Ouvrir dans un nouvel onglet'),url));
    if(item.kind==='image')content.replaceChildren(make('img',{src:url,alt:item.title||t('Image du cours')}),open);
    else if(item.kind==='pdf')content.replaceChildren(mediaFrame(url,item.title||'PDF'),open);
    else if(item.kind==='video'){
      const src=videoEmbed(url);
      content.replaceChildren(src?mediaFrame(src,item.title||t('Vidéo')):quiet(t('La vidéo s’ouvre chez son hébergeur.')),open);
    }else content.replaceChildren(open);
  }catch(error){if(content.isConnected)content.replaceChildren(quiet(t(error.message)));}
}
const trackResourceGroups={
  video:{get label(){return t('Vidéos');},get empty(){return t('Aucune vidéo associée à ce morceau.');}},
  image:{get label(){return t('Images');},get empty(){return t('Aucune photo ou image de costume associée à ce morceau.');}},
  pdf:{get label(){return t('Livres et PDF');},get empty(){return t('Aucun livre ou PDF associé à ce morceau.');}},
  link:{get label(){return t('Liens');},get empty(){return t('Aucun lien associé à ce morceau.');}},
  diagram:{get label(){return t('Cinétique et Laban');},get empty(){return t('Le lien du diagramme sera ajouté par le professeur.');}}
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
    const frame=mediaFrame(playback.href,t('Vidéo · ')+name);
    frame.allow='autoplay; fullscreen; picture-in-picture';
    return frame;
  }
  const source=new URL(url);
  if(source.protocol==='https:' && /\.(mp4|webm|ogg)$/i.test(source.pathname)){
    return make('video',{src:url,controls:true,preload:'none',playsInline:true,'aria-label':t('Vidéo · ')+name});
  }
  return null;
}
function showZoomReel({guided=false}={}) {
  const video=make('video',{
    class:'zoom-reel',
    src:'presentation/cours-zoom.mp4?v=gavotte',
    controls:!guided,
    muted:guided,
    playsInline:true,
    'aria-label':t('Présentation des cours de danse sur Zoom'),
  });
  const heading=t('Danser ensemble sur Zoom');
  const message=encodeURIComponent('Hola, Charles. Quisiera consultar por las clases de danza por Zoom.');
  const contact=link(t('Écrire à Charles sur WhatsApp'),'https://wa.me/5491127723816?text='+message);
  contact.classList.add('primary');
  const coursePage=link(t('Réserver mes cours en ligne'),'https://cheondanse.com/online');
  coursePage.classList.add('zoom-booking');
  coursePage.append(make('span',{class:'zoom-booking-address',text:'cheondanse.com/online'}));
  const details=make('div',{class:'zoom-copy'},
    make('p',{class:'zoom-schedule',text:t('Les lundis en direct')}),
    make('h3',{class:'zoom-title',text:heading,'aria-hidden':'true'}),
    make('p',{text:t('Apprends les danses traditionnelles françaises, étape par étape.')}),
    make('div',{class:'zoom-actions'},contact,coursePage));
  openModal(heading,make('div',{class:'zoom-presentation'},
    make('div',{class:'zoom-screen'},video),details));
  if(guided){contact.inert=true;coursePage.inert=true;}
  video.play().catch(()=>{});
}

function lessonSlides(c) {
  const courseSlides=(c.slides?.length?c.slides:defaultSlides).map(slide=>{
    const stock=defaultSlides.find(candidate=>candidate.id===slide.id);
    if(!stock)return slide;
    return {...slide,
      title:slide.title===stock.title?t(stock.title):slide.title,
      body:slide.body===stock.body?t(stock.body):slide.body};
  });
  const atelierVideo=new URL('./presentation/atelier.mp4',import.meta.url).href;
  const atelierSlide={
    title:t('Les pas en atelier'),
    body:t('Observe les appuis et les déplacements pendant la démonstration.'),
    video:atelierVideo,
  };
  const slides=[courseSlides[0],atelierSlide,...courseSlides.slice(1)];
  const stage=make('div',{class:'slideshow-stage'});
  let index=0, timer=0, paused=false;
  const previous=button(t('Précédente'),()=>advance(-1));
  const next=button(t('Suivante'),()=>advance(1));
  const count=make('span',{class:'quiet','aria-live':'polite'});
  const automatic=button(t('Pause'),()=>{
    if(index===slides.length-1){paused=false;index=0;draw();return;}
    paused=!paused;
    schedule();
  });
  const fullscreen=button(t('Plein écran'),()=>{
    if(document.fullscreenElement===modal)document.exitFullscreen?.();
    else modal.requestFullscreen?.().catch(handle);
  });
  const progress=make('progress',{class:'slideshow-progress',max:slides.length,'aria-label':t('Progression du diaporama')});
  const navigation=make('div',{class:'slideshow-navigation'},
    wrap(previous,count,next),wrap(automatic,fullscreen));
  openModal(t('Cours de danse en ligne'),make('div',{class:'slideshow'},stage,progress,navigation));
  function schedule() {
    clearTimeout(timer);
    automatic.hidden=slides.length<2;
    automatic.textContent=index===slides.length-1?t('Revoir le diaporama'):paused?t('Reprendre'):t('Pause');
    if(!paused&&index<slides.length-1)timer=window.setTimeout(()=>advance(1),6000);
  }
  function advance(direction) {
    const target=index+direction;
    if(target>=0&&target<slides.length){index=target;draw();}
  }
  function draw() {
    clearURLs(modalURLs);
    const s=slides[index],name=s.title||t('Cours en ligne');
    const video=safeLink(s.video),url=safeLink(s.link);
    const image=!video&&s.image?make('img',{hidden:true,alt:s.title||t('Illustration du cours')}):null;
    const media=video?make('div',{class:'slide-media'}):image;
    if(video){
      media.classList.add('slide-video-cover');
      media.append(button(t('Lire la vidéo'),()=>{
        paused=true;
        schedule();
        const player=s===atelierSlide
          ?make('video',{class:'atelier-video',src:atelierVideo,controls:true,preload:'none',playsInline:true,'aria-label':t('Vidéo · ')+name})
          :slideVideo(video,name);
        media.classList.remove('slide-video-cover');
        media.replaceChildren(player||link(t('Ouvrir la vidéo dans un nouvel onglet'),video));
        if(player?.tagName==='VIDEO')player.play().catch(()=>{});
        else if(player)player.focus();
      },{class:'primary'}));
    }
    const slide=make('div',{class:'slide'+(media?' slide-with-media':''),
      onclick:event=>{
        if(!event.target.closest('a,button,video,iframe'))advance(1);
      }},
      make('div',{class:'slide-copy'},title(name,'h3'),s.body?make('p',{text:s.body}):null,
        url?link(s.linkLabel||t('Ouvrir le lien'),url):null),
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

const accessGroups={
  brunch:'Danses du brunch',
  renaissance:'Danses de la Renaissance et du Moyen Âge',
  historical:'Danses historiques',
  lycee:'Danses françaises au Lycée'
};

const tourScenes=[
  ['Accueil','Bienvenue dans le Carnet Che, on danse ! Sur cette page, les élèves entrent avec leur code personnel ou demandent un accès. Le menu permet de choisir l’espagnol, le français ou l’anglais.'],
  ['Les groupes de cours','Le Carnet se divise en quatre groupes : les danses du brunch, les danses de la Renaissance et du Moyen Âge, les danses historiques et les danses françaises au Lycée.'],
  ['Les codes d’accès','Un code peut ouvrir un cours, plusieurs groupes ou tout le Carnet. Pour demander un code, choisis ton groupe et contacte Charles sur WhatsApp. Le professeur confirme le paiement et envoie le code.'],
  ['La fiche d’un cours','Chaque cours rassemble les danses travaillées. La liste des danses permet de retrouver le morceau correspondant dans le lecteur. Tu peux passer d’un cours à l’autre depuis la liste.'],
  ['Le lecteur des élèves','Le lecteur des élèves permet d’écouter un morceau ou d’enchaîner le programme du cours. La barre sonore sert à se déplacer dans le morceau. Le décompte de cinq secondes est facultatif.'],
  ['Les repères, la carte et les ressources','Les repères permettent de répéter un passage en boucle. Pour les danses de la Renaissance, tu peux écouter l’air, regarder la danse et lire le passage d’Arbeau. Le bouton Cinétique et Laban ouvre le diagramme quand le professeur a ajouté son lien.'],
  ['Les notes et les cours en ligne','Voici le bouton Infos sur les cours en ligne. Il ouvre la vidéo de présentation des séances sur Zoom. Sous la vidéo, le lien de réservation mène à la page des cours et le bouton WhatsApp permet de joindre Charles.'],
  ['Le lecteur de représentation','Le lecteur de représentation sert à préparer l’ordre et les raccords entre les morceaux. Dans un instant, tu pourras essayer les commandes et changer de groupe pendant trois minutes.'],
  ['À toi d’essayer','Tu peux maintenant choisir un groupe, lancer une piste, ouvrir la carte ou essayer une boucle. Tu as trois minutes.']
];

function renderTourGroups(){
  tourGroups.hidden=!tour || tourStage<1 || tourStage===3 || (tourStage>=4&&tourStage<8);
  if(tourGroups.hidden)return;
  tourGroups.replaceChildren(title(t('Les groupes de cours')),make('div',{class:'tour-drawers'},
    Object.entries(accessGroups).map(([id,name])=>{
      const open=()=>{tourGroup=id;choose('tour-'+id);};
      return tourStage===8?button(t(name),open,{'aria-pressed':String(id===tourGroup)}):
        make('p',{class:'tour-drawer',text:t(name)});
    })));
  if(tourStage===2)tourGroups.append(quiet(t('Deux mois coûtent 3 000 ARS en Argentine et 2 USD depuis l’étranger.')));
}

function closeTour(){
  if(!tour)return;
  clearInterval(tourTimer);
  stopNarration();
  desk.stop();
  desk.dropCache();
  finishVisit(tour);
  location.replace(location.pathname+'?visite=fin');
}

function repeatTourNarration(){
  if(tourMuted||document.hidden||tourStage<0)return;
  const voice=$('#tour-voice');
  const unavailable=()=>{
    tourMuted=true;
    voice.setAttribute('aria-pressed','true');
  };
  if(!narrate(currentLanguage(),Math.max(0,Date.now()-tour.startedAt),unavailable))unavailable();
}

function updateTour(){
  if(!tour)return;
  if(!resumeVisit()){closeTour();return;}
  const phase=visitPhase(tour.startedAt,Date.now(),currentLanguage());
  const secondsLeft=Math.ceil(phase.remaining/1000);
  $('#tour-clock').textContent=String(Math.floor(secondsLeft/60))+':'+String(secondsLeft%60).padStart(2,'0');
  if(phase.stage===tourStage)return;
  if(tourStage===6)closeModal();
  tourStage=phase.stage;
  const [heading,description]=tourScenes[tourStage];
  $('#tour-step').textContent=t(heading);
  $('#tour-description').textContent=t(description);
  if(tourStage===3){tourGroup='brunch';selected='tour-brunch';}
  if(tourStage===5){tourGroup='renaissance';selected='tour-renaissance';}
  if(tourStage===8){tourGroup='renaissance';selected='tour-renaissance';}
  render();
  repeatTourNarration();
  const target=['.gate-intro','#tour-groups','#tour-groups','.course-banner',
    '#workspace .player','#workspace .track-resources','.course-banner','#tour-show','#workspace .player'][tourStage];
  requestAnimationFrame(()=>$(target)?.scrollIntoView({block:'start',
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
  if(tourStage===6)setTimeout(()=>{
    if(tourStage===6)showZoomReel({guided:true});
  },850);
}

async function enterTour(){
  if(!tour)return;
  api=tourApi();
  tourPanel.hidden=false;
  document.body.classList.add('tour-active');
  $('.site-header').querySelector('.signature').inert=true;
  $('.public-access').inert=true;
  $('#account').inert=true;
  $('#login').inert=true;
  $('#tour-voice').hidden=!window.Audio;
  await refresh();
  updateTour();
  tourTimer=setInterval(updateTour,250);
}

function tourOffer(){
  if(hasVisited()){
    openModal(t('Visite de cinq minutes'),make('div',{},
      quiet(t('La visite a déjà été utilisée dans ce navigateur.')),
      wrap(button(t('Demander un accès au carnet'),requestAccess,{class:'primary'}))));
    return;
  }
  const problem=make('p',{role:'status'});
  const start=button(t('Commencer la visite'),async()=>{
    start.disabled=true;
    try{
      tour=await startVisit();
      if(!tour){tourOffer();return;}
      history.replaceState(null,'',location.pathname+'?visite=1');
      closeModal();
      await enterTour();
      $('#tour-exit').focus({preventScroll:true});
    }catch{
      problem.textContent=t('Pour lancer la visite, autorise le stockage local du navigateur.');
      start.disabled=false;
    }
  },{class:'primary'});
  openModal(t('Visite de cinq minutes'),make('div',{},
    quiet(t('Deux minutes de visite commentée, puis trois minutes pour essayer les boutons. Une visite par navigateur.')),
    problem,wrap(start)));
}

function requestAccess() {
  const group=make('select',{},Object.entries(accessGroups).map(([id,name])=>make('option',{value:id,text:t(name)})));
  const payment=make('select',{},[
    make('option',{value:'ar',text:t('Argentine · 3 000 ARS')}),
    make('option',{value:'international',text:t('Depuis l’étranger · 2 USD')})
  ]);
  const instructions=make('p',{class:'access-instructions'});
  const contact=link(t('Demander mon code via WhatsApp'),'https://wa.me/5491127723816');
  contact.classList.add('primary');
  const update=()=>{
    const local=payment.value==='ar';
    instructions.replaceChildren(local
      ? make('span',{},t('Virement de 3 000 ARS à l’alias '),make('strong',{text:'cheondan'}),t('. Envoie ton justificatif sur WhatsApp.'))
      : t('Depuis l’étranger, demande sur WhatsApp comment régler les 2 USD.'));
    const request=t('Bonjour ! Je souhaite un accès de deux mois à ce groupe du Carnet : ') + t(accessGroups[group.value]) + '. ';
    const paymentNote=local?t('Je joins mon justificatif de virement de 3 000 ARS.'):t('Comment puis-je régler les 2 USD depuis l’étranger ?');
    contact.href='https://wa.me/5491127723816?text='+encodeURIComponent(request+paymentNote);
  };
  group.onchange=payment.onchange=update;
  update();
  openModal(t('Demander un accès au carnet'),make('div',{},
    quiet(t('L’abonnement dure deux mois à partir de la date convenue après validation du paiement.')),
    make('div',{class:'field-grid access-request-fields'},label(t('Groupe de cours'),group),label(t('Lieu de paiement'),payment)),
    instructions,wrap(contact)));
}

function accessChoices(options,initial,onchange,legend) {
  const chosen=new Set(initial);
  return make('fieldset',{class:'access-choices'},make('legend',{text:legend}),
    options.map(([id,name])=>check(name,chosen.has(id),enabled=>{
      if(enabled)chosen.add(id);
      else chosen.delete(id);
      onchange([...chosen]);
    })));
}
function manageAccess() {
  const output=make('div',{role:'status'});
  const records=make('div',{},quiet(t('Chargement des codes…')));
  const name=make('input',{type:'text',required:true,maxLength:120});
  let groups=[],courseIds=[];
  const all=make('input',{type:'checkbox'});
  const start=make('input',{type:'date'});
  const options=Object.entries(accessGroups).map(([id,name])=>[id,t(name)]);
  const courses=[...state.courses].sort((a,b)=>b.date.localeCompare(a.date));
  const allowed=make('div',{},accessChoices(options,[],value=>groups=value,t('Groupes de cours')),
    accessChoices(courses.map(c=>[c.id,formatDate(c.date)+' · '+c.title]),[],value=>courseIds=value,t('Cours individuels')));
  all.onchange=()=>allowed.hidden=all.checked;
  const form=make('form',{},label(t('Nom de l’élève ou du groupe'),name),
    make('label',{class:'check'},all,t('Tous les cours')),allowed,
    label(t('Début de l’abonnement (facultatif)'),start),
    quiet(t('Le code reprend le prénom saisi et reste actif jusqu’à sa désactivation manuelle.')),
    wrap(make('button',{type:'submit',class:'primary',text:t('Générer un code')})),output);
  const renderRecords=async()=>{
    try{
      const rows=await api.accessCodes();
      records.replaceChildren(...(rows.length?rows.map(row=>{
        const status=row.revoked?t('Désactivé'):t('Actif');
        const subscriptionStart=make('input',{type:'date',value:row.subscriptionStart??''});
        const saveDate=button(t('Enregistrer la date'),async()=>{
          saveDate.disabled=true;
          try{await api.updateAccessDate(row.id,subscriptionStart.value);notify(t('Date enregistrée.'));}
          catch(error){handle(error);}
          finally{saveDate.disabled=false;}
        });
        const scope=row.all?t('Tous les cours'):[
          ...row.groups.map(id=>t(accessGroups[id])),...row.courseIds.map(id=>courses.find(c=>c.id===id)?.title).filter(Boolean)
        ].join(' · ');
        const revoke=button(t('Désactiver'),async()=>{
          revoke.disabled=true;
          try{await api.revokeAccessCode(row.id);await renderRecords();}
          catch(error){handle(error);revoke.disabled=false;}
        });
        return make('div',{class:'resource-row'},make('div',{class:'header-row'},
          make('div',{},make('strong',{text:row.label}),quiet(scope),quiet(status)),row.revoked?null:revoke),
          row.revoked?null:wrap(label(t('Début de l’abonnement (facultatif)'),subscriptionStart),saveDate));
      }):[quiet(t('Aucun code créé.'))]));
    }catch(error){records.replaceChildren(quiet(error.message));if(error.status===401)handle(error);}
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=form.querySelector('button[type=submit]');
    submit.disabled=true;
    try{
      const result=await api.createAccessCode({label:name.value,all:all.checked,groups,courseIds,subscriptionStart:start.value});
      const code=make('input',{type:'text',readOnly:true,value:result.code});
      output.replaceChildren(label(t('Code à transmettre à l’élève'),code),
        quiet(t('Copie le code maintenant. Il ne sera plus affiché après fermeture.')),
        button(t('Copier le code'),async()=>{
          try{await navigator.clipboard.writeText(result.code);notify(t('Code copié.'));}
          catch{code.select();}
        }));
      name.value='';
      start.value='';
      await renderRecords();
    }catch(error){output.replaceChildren(quiet(error.message));if(error.status===401)handle(error);}
    finally{submit.disabled=false;}
  };
  openModal(t('Gérer les codes d’accès'),make('div',{},form,title(t('Codes créés'),'h3'),records));
  void renderRecords();
}

function render() {
  stopCourseBackdrop?.();
  stopCourseBackdrop=null;
  courseTracks=new Map();
  controls=new Map();
  statusFields=new Map();
  clearURLs(pageURLs);
  const lobby=$('#login'), workspace=$('#workspace'), account=$('#account');
  const showLobby=!api.identity || Boolean(tour&&tourStage<3);
  document.body.classList.toggle('signed-out',showLobby);
  lobby.hidden=!showLobby;
  workspace.hidden=showLobby;
  workspace.inert=Boolean(tour&&tourStage!==8);
  renderTourGroups();
  account.replaceChildren();
  workspace.replaceChildren();
  if(showLobby)return;
  if(!tour)account.append(...[make('span',{class:'quiet',text:demo?t('Démonstration locale'):isAdmin()?t('Espace professeur'):t('Espace élèves')}),
    state.accessManagement?button(t('Gérer les codes d’accès'),manageAccess):null,
    button(t('Déconnexion'),()=>{if(acceptableChange())logout();},{class:'plain'})].filter(Boolean));
  const nav=make('nav',{'aria-label':t('Liste des cours')},[...state.courses]
    .filter(c=>!tour || tourStage===3 || !tourGroup || c.groups.includes(tourGroup))
    .sort((a,b)=>b.date.localeCompare(a.date)).map(c=>{
      const b=button('',()=>choose(c.id),{'aria-current':String(c.id===selected&&!draft)});
      b.append(make('span',{class:'date',text:formatDate(c.date)}),make('span',{class:'course-nav-title',text:c.title}));
      return b;
    }));
  const sidebar=make('aside',{class:'sidebar'},title(t('Les cours')),nav,isAdmin()?wrap(
    button(t('Nouveau cours'),()=>openNew(),{class:'primary'}),
    button(t('Nouvelle playlist'),newPlaylist)):null);
  const main=make('section',{class:'workspace-main'});
  const c=course();
  if(c){
    main.append(...(draft?renderEditCourse(c):renderCourse(c)).filter(Boolean));
  }else main.append(make('div',{class:'paper empty-carnet'},title(t('Carnet de cours'),'h1'),quiet(t('Aucun cours enregistré pour le moment.')),
    isAdmin()?button(t('Créer un cours'),()=>openNew(),{class:'primary'}):null));
  workspace.append(make('div',{class:'layout'},sidebar,main));
  const banner=$('.course-banner',main);
  if(banner)stopCourseBackdrop=mountHero(banner);
  if(lastPlayback)showPlaying(lastPlayback);
  cancelAnimationFrame(paintFrame);
  paintFrame=requestAnimationFrame(()=>{for(const u of controls.values())paint(u);});
}

function renderCourse(c) {
  const flyer=c.flyer?button('',()=>resourcePopup({asset:c.flyer,kind:'image',title:t('Flyer · ')+c.title}),{class:'flyer-button','aria-label':t('Agrandir le flyer')}):null;
  if(flyer){
    const img=make('img',{class:'flyer',alt:t('Flyer du cours')});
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
  const itinerary=dances.length?make('div',{class:'course-itinerary'},title(t('Danses du cours'),'h2'),
    make('ol',{},dances)):null;
  const background=make('div',{class:'gate-media','aria-hidden':'true'},
    make('img',{class:'gate-image gate-current',src:'accueil/danse.webp',alt:'',width:768,height:432}));
  const header=make('header',{class:'course-head course-banner'},background,make('div',{class:'course-banner-content'},make('div',{class:'header-row'},
    make('div',{},make('div',{class:'kicker',text:formatDate(c.date)}),title(c.title,'h1'),
      wrap(button(t('Infos sur les cours en ligne'),showZoomReel,{class:'primary zoom-trigger'}),isAdmin()?button(t('Modifier le cours'),startEdit,{class:'primary'}):null)),flyer),itinerary),
    make('button',{type:'button',class:'gate-motion',hidden:true,'aria-label':t('Mettre le fond animé en pause')}));
  return [header,renderPlayer('students',c.players.students),renderResources(c.resources),
    c.note?make('section',{class:'paper section-gap',...(tour?{id:'tour-course-notes'}:{})},title(t('Notes du cours')),make('p',{class:'session-note',text:c.note})):null,
    tour?make('div',{id:'tour-show'},renderPlayer('show',c.players.show)):renderComments(c),
    tour?null:renderPlayer('show',c.players.show)];
}
function renderResources(resources) {
  if(!resources?.length)return null;
  return make('section',{class:'paper section-gap'},title(t('Ressources du cours')),wrap(resources.map(item=>button(item.title||kinds[item.kind],()=>resourcePopup(item)))));
}
function renderComments(c) {
  const entries=(state.comments[c.id]||[]).slice();
  const list=make('div',{},entries.map(item=>make('article',{class:'comment'},
    make('strong',{text:item.name}),make('p',{text:item.message}))));
  const name=make('input',{placeholder:t('Prénom'),required:true,maxLength:100});
  const message=make('textarea',{placeholder:t('Ton commentaire'),required:true,maxLength:2000});
  const send=make('button',{class:'primary',text:t('Publier le commentaire')});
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
  }},make('div',{class:'field-grid'},label(t('Ton nom'),name),label(t('Commentaire'),message)),make('p',{},send));
  return make('section',{class:'paper section-gap'},title(t('Commentaires')),list,form);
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
function pauseButton(key) {
  return button(t('Pause'),()=>desk.togglePause(key),{disabled:true});
}
function updatePauseButton(control,enabled) {
  if(!control)return;
  control.disabled=!enabled||Boolean(desk.transportChange);
  const caption=t(enabled&&desk.paused?'Reprendre':'Pause');
  if(control.textContent!==caption)control.textContent=caption;
}
function showPlaying(event) {
  lastPlayback=event;
  for(const [key,{output,pause}] of statusFields){
    const text=event.player===key?event.message:event.player?'':event.message||'';
    if(output.textContent!==text)output.textContent=text;
    output.dataset.count=String(Boolean(event.countdown&&event.player===key));
    updatePauseButton(pause,event.player===key&&desk.transportReady);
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
    updatePauseButton(u.pause,u.key===event.player&&desk.transportReady&&(isCurrent||u.entry.id===event.entryId));
    u.card.classList.toggle('playing',isCurrent);
    if(isCurrent){
      if(!u.wasPlaying&&!waveforms.has(u.entry.asset)&&!state.assets[u.entry.asset]?.peaks)void waveFor(u.entry).catch(()=>{});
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
  const pause=isAdmin()?pauseButton(key):null;
  statusFields.set(key,{output,pause});
  const head=make('div',{class:'player-header'},make('div',{class:'header-row'},title(labels[key]),
    make('span',{class:'quiet',text:list.length+(list.length===1?t(' morceau'):t(' morceaux'))})),
    make('div',{class:'player-toolbar tools'},
      button(t('Tout lire'),()=>desk.play(key,list,playerSettings(key)),{class:'primary',disabled:!list.length}),
      pause,
      button(t('Arrêter'),()=>desk.stop(t('Lecture arrêtée.')),{disabled:!list.length}),
      check(t('Décompte de 5 s'),playbackOptions[key].enabled,value=>playbackOptions[key].enabled=value),
      check(t('Décompte sonore'),playbackOptions[key].audible,value=>playbackOptions[key].audible=value)),output);
  if(editing){
    head.append(wrap(button(t('Ajouter depuis la bibliothèque'),()=>pickFromLibrary(key,list)),
      dropButton(key,list)));
  }
  return make('section',{class:'player','aria-label':labels[key]},head,
    list.map((entry,i)=>renderTrack(key,list,entry,i,editing)),
    list.length?null:quiet(t('Aucun morceau dans ce lecteur.')));
}
function trackBarSlots(markers) {
  const slots=Array(7).fill(null), remaining=[];
  for(const mark of markers){
    const slot=Number(/^bar-([1-7])-/.exec(mark.id)?.[1])-1;
    if(Number.isNaN(slot)||slots[slot])remaining.push(mark);
    else slots[slot]=mark;
  }
  return {slots:slots.map(mark=>mark??remaining.shift()??null),remaining};
}
const barName=index=>t('Barre ')+(index+1);
function placeTrackBar(key,item,index) {
  const at=Math.round(currentPosition(key,item)*100)/100;
  const nextDraft=draft??structuredClone(course());
  const target=nextDraft.players[key].find(entry=>entry.id===item.id);
  if(!target||trackBarSlots(target.markers).slots[index])return;
  if(target.markers.some(mark=>Math.abs(mark.at-at)<.02))return notify(t('Il y a déjà un repère à cet endroit.'));
  // Keep the chosen number when the server sorts markers by time.
  target.markers.push({id:'bar-'+(index+1)+'-'+uid(),at,label:'',note:''});
  draft=nextDraft;
  render();
  controls.get(item.id)?.barButtons[index]?.focus({preventScroll:true});
  notify(barName(index)+' · '+clock(at,true)+t('. Enregistre le cours pour la conserver.'));
}
function duplicateTrack(item, sourcePlayer) {
  const source = course();
  const otherCourses = state.courses
    .filter(record => record.id !== source.id)
    .sort((a,b) => b.date.localeCompare(a.date));
  const destination = make('select', {}, [source,...otherCourses].map(record => make('option', {
    value:record.id, text:[formatDate(record.date),record.title || t('Nouveau cours')].join(' · ')
  })));
  const player = make('select', {},
    make('option',{value:'students',text:t('Lecteur des élèves'),selected:sourcePlayer==='show'}),
    make('option',{value:'show',text:t('Lecteur de représentation'),selected:sourcePlayer==='students'}));
  const feedback = make('p',{class:'note',role:'status'});
  const submit = button(t('Dupliquer'), async () => {
    if(busy)return;
    const sameCourse = destination.value===source.id;
    const target = sameCourse ? draft : structuredClone(state.courses.find(record => record.id===destination.value));
    const list = target?.players[player.value];
    if(!list)return;
    if(list.length>=100){
      feedback.textContent=t('Cette liste contient déjà 100 morceaux.');
      return;
    }
    list.push({...structuredClone(item),id:uid()});
    if(sameCourse){
      closeModal();
      render();
      notify(t('Morceau dupliqué dans le brouillon. Enregistre le cours.'));
      return;
    }
    busy=true;
    submit.disabled=true;
    try{
      const saved=await api.save(target);
      const index=state.courses.findIndex(record=>record.id===saved.id);
      if(index>=0)state.courses[index]=saved;
      closeModal();
      render();
      notify(t('Morceau dupliqué dans le cours choisi.'));
    }catch(error){
      if(error.status===401) handle(error);
      else feedback.textContent=error.message || t('Cette action n’a pas pu aboutir.');
    }finally{
      busy=false;
      submit.disabled=false;
    }
  },{class:'primary'});
  openModal(t('Dupliquer le morceau'),make('div',{},quiet(itemTitle(item)),
    make('div',{class:'field-grid'},label(t('Cours de destination'),destination),
      label(t('Lecteur de destination'),player)),feedback,wrap(submit)));
}

function renderTrack(key,list,item,index,editing) {
  const duration=trackDuration(item);
  const canvas=make('canvas',{class:'wave',tabIndex:0,role:'slider','aria-label':t('Position dans ')+itemTitle(item),
    'aria-valuemin':'0','aria-valuemax':String(duration)});
  const time=make('span',{class:'track-time'});
  const line=make('div',{class:'playline'});
  const card=make('article',{class:'track',tabIndex:-1});
  const progress=make('p',{class:'track-progress',role:'status'});
  const teacher=isAdmin();
  const pause=teacher?pauseButton(key):null;
  const ui={canvas,time,line,card,progress,entry:item,key,pause,barButtons:[],wasPlaying:false};
  controls.set(item.id,ui);
  const waveform=button(t('Afficher la forme d’onde'),async()=>{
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
    'aria-label':t('Position de ')+itemTitle(item),
    onchange:event=>{
      const target=Math.min(list.length,Math.max(1,Math.trunc(Number(event.target.value)||index+1)))-1;
      if(target!==index){list.splice(index,1);list.splice(target,0,item);render();}
      else event.target.value=index+1;
    }});
  const rowTitle=make('div',{class:'header-row track-head'},
    make('div',{class:'track-title'},make('span',{class:'track-number',text:String(index+1).padStart(2,'0')}),title(itemTitle(item),'h3')),
    editing?wrap(numberEdit,button(t('Dupliquer'),()=>duplicateTrack(item,key),{'aria-haspopup':'dialog'}),button(t('Retirer'),()=>{list.splice(index,1);desk.stop();render();})):
      key==='students'?make('span',{class:'sequence-label',text:item.used?t('Utilisé en cours'):t('Prévu, non utilisé')}):null);
  const markers=[...item.markers].sort((a,b)=>a.at-b.at);
  const {slots,remaining}=trackBarSlots(markers);
  if(teacher)ui.barButtons=slots.map((mark,i)=>button(
    barName(i)+' · '+(mark?clock(mark.at,true):t('Poser')),
    ()=>{
      if(!mark){placeTrackBar(key,item,i);return;}
      setCursor(mark.at);
      playFrom(key,item,mark.at);
    },{class:mark?'mark':'plain',title:mark?.note||mark?.label||'',disabled:!duration}));
  const generalMarks=teacher?remaining:markers;
  const markerLine=generalMarks.length?wrap(generalMarks.map((mark,i)=>button(t('Repère ')+(i+1)+' · '+(mark.label||clock(mark.at,true)),()=>{
    if(teacher){setCursor(mark.at);playFrom(key,item,mark.at);return;}
    const panel=make('div',{},quiet(clock(mark.at,true)),mark.note?make('p',{class:'session-note',text:mark.note}):null,
      wrap(button(t('Lire depuis ce repère'),()=>{closeModal();setCursor(mark.at);playFrom(key,item,mark.at);},{class:'primary'}),
      button(t('Placer le curseur ici'),()=>{setCursor(mark.at);closeModal();})));
    openModal(mark.label||t('Repère ')+(i+1),panel);
  },{class:'mark',title:mark.note||mark.label||clock(mark.at,true)}))):null;
  const start=button(t('Lire'),()=>playFrom(key,item,cursorOf(item),true),{class:'primary'});
  const restart=teacher?button(t('Repartir du début'),()=>{
    const beginning=item.start??0;
    setCursor(beginning);
    playFrom(key,item,beginning);
  }):null;
  const loops=make('details',{},make('summary',{text:t('Boucle entre deux points')}),loopEditor(key,item,markers));
  const resourceButtons=make('div',{class:'tools track-resources',role:'group','aria-label':t('Ressources de ')+itemTitle(item)},
    button(t('Carte de France'),()=>place(item),{'aria-haspopup':'dialog'}),
    Object.entries(trackResourceGroups)
      .filter(([kind])=>kind!=='link'||item.resources.some(resource=>resource.kind==='link'))
      .map(([kind,{label}])=>button(label,()=>trackResources(item,kind),{'aria-haspopup':'dialog'})));
  card.append(...[rowTitle,make('div',{class:'plot'},canvas,line),
    wrap(start,pause,restart,button(t('Arrêter'),()=>desk.stop(t('Lecture arrêtée.'))),time,waveform,
      markers.length?button(t('Lire au repère suivant'),()=>{
        const next=markers.find(x=>x.at>currentPosition(key,item)+.025);
        if(next){setCursor(next.at);playFrom(key,item,next.at);}
        else notify(t('Tu es au dernier repère.'));
      }):null),
    progress,teacher?make('div',{class:'tools',role:'group','aria-label':t('Barres de lecture')},ui.barButtons):null,
    markerLine,loops,item.details?make('p',{class:'session-note note',text:item.details}):null,
    resourceButtons,
    editing?trackEditor(key,list,item,index,setCursor):null].flat(Infinity).filter(Boolean));
  return card;
}
function loopEditor(key,item,markers) {
  const select=(selectedValue)=>make('select',{},make('option',{value:'',text:t('Saisie manuelle')}),
    markers.map((p,i)=>make('option',{value:String(i),text:(p.label||t('Repère ')+(i+1))+' · '+clock(p.at,true),selected:String(i)===selectedValue})));
  const a=make('input',{type:'text',inputMode:'decimal',value:clock(markers[0]?.at??cursorOf(item),true),'aria-label':t('Temps A')});
  const b=make('input',{type:'text',inputMode:'decimal',value:clock(markers[1]?.at??(item.end??trackDuration(item)),true),'aria-label':t('Temps B')});
  const from=select(markers.length?'0':''), to=select(markers.length>1?'1':'');
  from.onchange=()=>{if(from.value!=='')a.value=clock(markers[Number(from.value)].at,true);};
  to.onchange=()=>{if(to.value!=='')b.value=clock(markers[Number(to.value)].at,true);};
  a.oninput=()=>from.value='';
  b.oninput=()=>to.value='';
  return make('div',{},make('div',{class:'field-grid'},label(t('De A'),from),label(t('À B'),to),
    make('div',{},a,button(t('A au curseur'),()=>{a.value=clock(currentPosition(key,item),true);from.value='';})),
    make('div',{},b,button(t('B au curseur'),()=>{b.value=clock(currentPosition(key,item),true);to.value='';}))),
    make('p',{},button(t('Lancer la boucle'),()=>{
      const start=seconds(a.value),end=seconds(b.value);
      if(start===null||end===null||end<=start)return notify(t('Vérifie les deux bornes de la boucle.'));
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
  return label(caption,make('input',{type:'text',inputMode:'decimal',value:value===null?'':clock(value,true),placeholder:opts.optional?t('Fin du fichier'):'0:00',
    onchange:event=>{
      const v=seconds(event.target.value);
      if(v===null&&!opts.optional){event.target.value=clock(value??0,true);return notify(t('Indique un temps comme 1:23,50.'));}
      if(v===null&&event.target.value.trim()){event.target.value=value===null?'':clock(value,true);return notify(t('Indique un temps comme 1:23,50.'));}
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
    textField(t('Titre affiché'),item.title,value=>item.title=value,{maxLength:160}),
    textField(t('Commune ou région d’origine'),item.origin,value=>item.origin=value,{maxLength:180,placeholder:t('Exemple · Berry')}),
    timeField(t('Point de départ'),item.start,value=>{item.start=value;setCursor(value);updateClip();}),
    timeField(t('Point de fin'),item.end,value=>{item.end=value;updateClip();},{optional:true}),
    percentage(t('Volume du morceau (%)'),item.volume,value=>item.volume=value),
    timeField(t('Fondu de début hors superposition'),item.fadeIn??0,value=>item.fadeIn=Math.min(60,value)),
    timeField(t('Fondu de fin hors superposition'),item.fadeOut??0,value=>item.fadeOut=Math.min(60,value)),
    key==='students'?check(t('Utilisé pendant le cours'),item.used,value=>item.used=value):null,
    textarea(t('Note du morceau'),item.details,value=>item.details=value,{maxLength:3000}));
  const sectionMarks=make('div');
  const refreshMarks=()=>{
    const markers=[...item.markers].sort((a,b)=>a.at-b.at);
    const {slots}=trackBarSlots(markers);
    sectionMarks.replaceChildren(
      make('div',{},markers.map((m,i)=>{
        const slot=slots.indexOf(m);
        return make('div',{class:'edit-row'},
          timeField(slot<0?t('Repère ')+(i+1):barName(slot),m.at,value=>{
            m.at=Math.min(trackDuration(item),value);
            updateClip();
            const control=controls.get(item.id)?.barButtons[slot];
            if(control)control.textContent=barName(slot)+' · '+clock(m.at,true);
          }),
          textField(t('Nom'),m.label,value=>m.label=value,{maxLength:100}),
          textField(t('Note du repère'),m.note,value=>m.note=value,{maxLength:1000}),
          button(t('Supprimer'),()=>{
            item.markers=item.markers.filter(x=>x.id!==m.id);
            render();
            controls.get(item.id)?.card.querySelector('.bar-editor')?.setAttribute('open','');
          })
        );
      }))
    );
  };
  refreshMarks();
  const trans=item.transition;
  const next=list[index+1];
  const transition=next?details(t('Transition vers le morceau ')+(index+2),
    quiet(t('Le raccord commence à la fin choisie, moins la durée de superposition. Le morceau suivant commence à son propre point de départ.')),
    make('div',{class:'field-grid'},
      label(t('Superposition (secondes)'),make('input',{type:'number',min:0,max:60,step:.1,value:trans.overlap,
        onchange:e=>{trans.overlap=Math.max(0,Math.min(60,Number(e.target.value)||0));e.target.value=trans.overlap;}})),
      label(t('Effet sur le morceau sortant'),make('select',{onchange:e=>trans.effect=e.target.value},
        make('option',{value:'',text:t('Aucun'),selected:!trans.effect}),
        Object.entries(toolsText).map(([v,name])=>make('option',{value:v,text:name,selected:v===trans.effect})))),
      percentage(t('Volume du morceau sortant (%)'),trans.outVolume,value=>trans.outVolume=value),
      percentage(t('Volume du morceau entrant (%)'),trans.inVolume,value=>trans.inVolume=value),
      check(t('Fondu sortant'),trans.fadeOut,value=>trans.fadeOut=value),
      check(t('Fondu entrant'),trans.fadeIn,value=>trans.fadeIn=value)),
    make('p',{},button(t('Écouter le raccord'),()=>previewTransition(key,list,index)))):null;
  const barDetails=details(t('Repères et notes'),sectionMarks);
  barDetails.classList.add('bar-editor');
  return [details(t('Réglages du morceau'),main),barDetails,
    details(t('Vidéos, costumes, livres et liens'),resourceEditor(item.resources)),transition];
}
function editAssetField(caption,accept,kind,current,update) {
  const input=make('input',{type:'file',accept});
  const display=make('span',{class:'note',text:state.assets[current]?.name||t('Aucun fichier')});
  const remove=button(t('Retirer le fichier'),()=>{
    update('');
    display.textContent=t('Aucun fichier');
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
      const inlineTitle=textField(t('Titre'),r.title,value=>r.title=value,{maxLength:160});
      const type=label(t('Type'),make('select',{onchange:e=>{
        r.kind=e.target.value;
        r.asset='';
        renderRows();
      }},Object.entries(kinds).map(([key,text])=>make('option',{value:key,text,selected:r.kind===key}))));
      const setFile=r.kind==='image'||r.kind==='pdf';
      return make('div',{class:'resource-row'},
        make('div',{class:'field-grid'},type,inlineTitle,
          textField(t('Lien HTTP ou HTTPS'),r.url,value=>r.url=value,{type:'url',placeholder:'https://',maxLength:2000}),
          setFile?editAssetField(r.kind==='pdf'?t('Joindre un PDF'):t('Joindre une image'),r.kind==='pdf'?'.pdf':'image/png,image/jpeg,image/webp,image/gif',
            r.kind,r.asset,v=>r.asset=v):null),
        wrap((r.url||r.asset)?button(t('Voir la ressource'),()=>resourcePopup(r)):null,
          button(t('Retirer la ressource'),()=>{list.splice(index,1);renderRows();})));
    }),make('p',{},button(t('Ajouter une ressource'),()=>{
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
      title(t('Diapositive ')+(index+1),'h4'),
      make('div',{class:'field-grid'},textField(t('Titre'),s.title,value=>s.title=value,{maxLength:160}),
        textarea(t('Texte'),s.body,value=>s.body=value,{maxLength:1500}),
        textField(t('Vidéo de la diapositive'),s.video,value=>s.video=value,{type:'url',placeholder:t('Lien YouTube, Vimeo ou MP4'),maxLength:2000}),
        editAssetField(t('Image de la diapositive'),'image/png,image/jpeg,image/webp,image/gif','image',s.image,v=>s.image=v),
        textField(t('Lien du bouton'),s.link,value=>s.link=value,{type:'url',placeholder:t('Lien d’inscription, par exemple'),maxLength:2000}),
        textField(t('Texte du bouton'),s.linkLabel,value=>s.linkLabel=value,{maxLength:80})),
      quiet(t('Si une vidéo et une image sont renseignées, la diapositive affiche la vidéo.')),
      wrap(button(t('Retirer cette diapositive'),()=>{list.splice(index,1);draw();}))),
      ),make('p',{},button(t('Ajouter une diapositive'),()=>{
        list.push({id:uid(),title:'',body:'',video:'',link:'',linkLabel:'',image:''});draw();
      })));
  };
  draw();
  return box;
}
function renderEditCourse(c) {
  const header=make('header',{class:'course-head'},make('div',{class:'kicker',text:t('Espace professeur')}),
    title(c.title||t('Nouveau cours'),'h1'));
  return [header,make('section',{class:'paper section-gap'},title(t('Fiche du cours'),'h2'),
    make('div',{class:'field-grid'},
      textField(t('Titre du cours'),c.title,value=>c.title=value,{id:'course-title',maxLength:160,required:true}),
      label(t('Date du cours'),make('input',{type:'date',value:c.date,oninput:e=>c.date=e.target.value,required:true})),
      textarea(t('Notes du professeur'),c.note,value=>c.note=value,{maxLength:8000}),
      editAssetField(t('Flyer du cours'),'image/jpeg,image/png,image/webp,image/gif','image',c.flyer,value=>c.flyer=value)),
    state.accessManagement?accessChoices(Object.entries(accessGroups).map(([id,name])=>[id,t(name)]),c.groups??[],
      value=>c.groups=value,t('Groupes de cours')):null,
    details(t('Ressources du cours'),resourceEditor(c.resources)),
    details(t('Diaporama des cours en ligne'),slideEditor(c.slides),
      button(t('Prévisualiser le diaporama'),()=>lessonSlides(c)))),
    renderPlayer('students',c.players.students,true),renderPlayer('show',c.players.show,true),
    make('div',{class:'tools sticky-edit'},
      button(t('Enregistrer le cours'),saveCourse,{class:'primary',id:'save-course'}),
      button(t('Quitter le brouillon'),()=>{if(acceptableChange()){desk.stop();draft=null;render();}}))];
}

function pickFromLibrary(key,list) {
  const source=Object.values(state.assets).filter(x=>x.kind==='audio').sort((a,b)=>a.name.localeCompare(b.name,'fr'));
  const input=make('input',{type:'search',placeholder:t('Chercher par titre')});
  const hits=make('div',{class:'resource-row'});
  openModal(t('Bibliothèque audio'),make('div',{},label(t('Recherche'),input),hits,
    button(t('Importer des MP3'),()=>{closeModal();pickUploads(key,list);},{class:'primary'})));
  const draw=()=>{
    const normalize=text=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const filter=normalize(input.value.trim());
    const matching=source.filter(x=>normalize(x.name).includes(filter));
    hits.replaceChildren(...(matching.length?matching.map(a=>make('div',{class:'header-row resource-row'},
      make('div',{},a.name,quiet(clock(a.duration))),
      button(t('Ajouter'),()=>{
        if(list.length>=100)return notify(t('Cette liste contient déjà 100 morceaux.'));
        list.push(newEntry(a));
        closeModal();
        render();
        notify(t('Morceau ajouté.'));
      }))):[quiet(t('Aucun morceau trouvé.'))]));
  };
  input.oninput=draw;
  draw();
  input.focus();
}
function dropButton(key,list) {
  const target=button(t('Importer ou glisser des MP3'),()=>pickUploads(key,list),{class:'primary drop-audio'});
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
  if(busy)return notify(t('Attends la fin de l’import en cours.'));
  busy=true;
  let added=0;
  const skipped=[];
  try{
    for(const file of files){
      if(list.length>=100){skipped.push(file.name);continue;}
      if(!draft||list!==draft.players[key])break;
      notify(t('Import de ')+file.name);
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
      openModal(t('Résultat de l’import'),make('div',{},quiet(added+t(' morceau(x) ajouté(s).')),
        make('ul',{},skipped.map(name=>make('li',{text:name})))));
    }else notify(added+(added===1?t(' morceau ajouté.'):t(' morceaux ajoutés.')));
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
    const timer=setTimeout(()=>finish(new Error(t('Ouverture du MP3 trop longue.'))),12000);
    audio.preload='metadata';
    audio.onloadedmetadata=()=>{
      if(Number.isFinite(audio.duration)&&audio.duration>=.05)finish(null,audio.duration);
      else finish(new Error(t('Durée audio illisible.')));
    };
    audio.onerror=()=>finish(new Error(t('Ce fichier audio est illisible.')));
    audio.src=object;
  });
}
async function uploadAsset(file,kind) {
  if(file.size>64*1024*1024)throw new Error(t('Ce fichier dépasse 64 Mo.'));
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

const languageSelect=$('#site-language');
languageSelect.value=currentLanguage();
translatePage();
languageSelect.addEventListener('change',()=>{
  setLanguage(languageSelect.value);
  translatePage();
  const demoInfo=$('#demo-info');
  if(demo)demoInfo.textContent=t('Démo locale · code élève « danse-essai » · code professeur « onlineclases ».');
  document.dispatchEvent(new Event('che-language'));
  closeModal();
  if(tour){
    api=tourApi();
    void refresh().then(()=>{
      const previous=tourStage;
      updateTour();
      if(previous===tourStage){
        const [heading,description]=tourScenes[tourStage];
        $('#tour-step').textContent=t(heading);
        $('#tour-description').textContent=t(description);
        if(tourStage===6)setTimeout(()=>{if(tourStage===6)showZoomReel({guided:true});},100);
        repeatTourNarration();
      }
    });
  }else render();
});
$('#public-tour').addEventListener('click',tourOffer);
$('#tour-exit').addEventListener('click',closeTour);
$('#tour-voice').addEventListener('click',event=>{
  tourMuted=!tourMuted;
  event.currentTarget.setAttribute('aria-pressed',String(tourMuted));
  if(tourMuted)stopNarration();else repeatTourNarration();
});
$('#workspace').addEventListener('click',()=>{if(tour&&tourStage===8)stopNarration();},{capture:true});
window.addEventListener('storage',()=>{if(tour)updateTour();});
document.addEventListener('visibilitychange',()=>{
  if(!tour)return;
  if(document.hidden)stopNarration();
  else {updateTour();if(resumeVisit())repeatTourNarration();}
});
mountHero($('.gate-hero'));
$('#public-access-request').addEventListener('click',requestAccess);
$('#public-zoom').addEventListener('click',showZoomReel);
const loginForm=$('#login-form');
if (window.CHE_WAITING_FOR_SERVER === true && !demo) {
  loginForm.hidden = true;
  $('#server-pending').hidden = false;
}
if(demo){
  const info=$('#demo-info');
  info.hidden=false;
  info.textContent=t('Démo locale · code élève « danse-essai » · code professeur « onlineclases ».');
  loginForm.querySelector('[name=role]').value='admin';
}
loginForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=new FormData(loginForm);
  const feedback=$('#login-feedback');
  const submit=loginForm.querySelector('button');
  feedback.textContent=demo?t('Ouverture de la démonstration…'):t('Connexion…');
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
    feedback.textContent=t(error.message);
  }finally{submit.disabled=false;}
});
if(tour)void enterTour().catch(closeTour);
else if(api.identity)refresh().catch(()=>logout());
else {
  render();
  if(new URLSearchParams(location.search).get('visite')==='fin'){
    openModal(t('La visite est terminée'),make('div',{},quiet(t('Tu peux demander ton code pour accéder aux vrais cours.')),
      wrap(button(t('Demander un accès au carnet'),requestAccess,{class:'primary'}))));
  }
}
