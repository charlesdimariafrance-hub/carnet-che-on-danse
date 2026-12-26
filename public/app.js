import {isDiagramLink, canSyncDiagram, loadDiagram, openKineticPanel} from './kinetic.js?v=noel13';
import {cuesOf, isHiddenKind, lyricsOf, openLyricsPanel, packCues, packWords, toResources, wordsFrom} from './lyrics.js?v=noel13';
import {noelDancesFor, noelDiagram, noelEncore, noelFollows, noelLyricsFor, noelOriginFor, noelPage, noelSinging, noelTitle} from './noel-danses.js?v=noel13';
import { t, translatePage, currentLanguage, setLanguage, interfaceLocale } from './i18n.js?v=noel13';
import {AudioDesk, clock, seconds, planSequence, trimPlanForPreview} from './audio.js?v=compact1';
import {coursePart,courseFields,practiceFields,resourceKindFields,courseWithEdit,visiblePracticeLoop} from './course-edits.js?v=apply1';
import {coursesByMonth} from './course-menu.js?v=course-menu1';
import {audioDownloadList,buildAudioZip,downloadStem} from './audio-zip.js?v=course-zip1';
import {markColors, practiceRange, trackBarSlots} from './practice.js?v=compact1';
import {OnlineApi, DemoApi, OfflineApi, offlinePage, tourApi, previewMode, newCourse, newEntry, defaultSlides, uid} from './access.js?v=noel13';

import { mapOrigin } from './map-origin.js?v=noel13';
import { mountHero } from './hero.js?v=rythme';
import { hasVisited, resumeVisit, startVisit, finishVisit, startReview, resumeReview, finishReview, visitPhase, visitPoint, tourSubtitle, tourDiagramElapsed, narrate, stopNarration } from './tour.js?v=visite-partagee';

const $=(selector,root=document)=>root.querySelector(selector);
const demo=previewMode();
const visitParams=new URLSearchParams(location.search);
const visitParam=visitParams.get('visite');
const sharedVisit=visitParam==='partage';
if(sharedVisit)setLanguage(visitParams.get('lang'));
const accountApi=window.CHE_COURS?new OfflineApi():demo?new DemoApi():new OnlineApi();
let teacherReview=visitParam==='prof'&&!demo&&accountApi.identity?.role==='admin';
const resumeActiveTour=()=>teacherReview||sharedVisit?resumeReview(sessionStorage,sharedVisit):resumeVisit();
let tour=teacherReview||sharedVisit||visitParam==='1'?resumeActiveTour():null;
if(visitParam==='1'&&!tour)history.replaceState(null,'',location.pathname+'?visite=fin');
if(visitParam==='prof'&&!tour){
  teacherReview=false;
  history.replaceState(null,'',location.pathname);
}
let api=accountApi;
let tourStage=-1,tourTimer,tourMuted=false;
const tourPanel=$('#tour-panel');
const tourGroups=$('#tour-groups');
let tourTarget,tourPointer,tourDiagram,tourClient;
const modal=$('#modal'), modalBody=$('#modal-body');
const labels={get students(){return t('Lecteur des élèves');},get show(){return t('Lecteur de représentation');}};
const kinds={get video(){return t('Vidéo');},get image(){return t('Image ou costume');},get pdf(){return t('PDF ou livre');},get link(){return t('Lien');},get diagram(){return t('Diagramme cinétique');}};
const toolsText={get scratch(){return 'Scratch';},get echo(){return t('Écho court');},get filter(){return t('Filtre passe-bas');}};
const notifyNode=$('#notice');
let state={assets:{},courses:[],comments:{}}, selected='', draft=null, noticeTimer=0, busy=false;
let cleanupMap=null, stopCourseBackdrop=null, courseZipRequest=null, subscriptionTimer=0;
let courseTracks=new Map(), lastPlayback;
let stopSlideshow=null;
let openedSlide=null, modalURLs=new Set(), pageURLs=new Set(), paintFrame=0;
let pdfPreviewRequest=null;
let controls=new Map(), statusFields=new Map();
let kineticSession=null;
let lyricsSession=null;
const lyricsDrafts=new Map();
const cursors=new Map(), waveforms=new Map(), analysis=new Map(), practiceOptions=new Map(), playbackOptions={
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
function formatDate(date,locale=interfaceLocale()) {
  if(!date)return '';
  const value=new Date(date+'T12:00:00');
  return Number.isNaN(value.getTime())?date:new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',year:'numeric'}).format(value);
}
const itemTitle=item=>{
  const name=item.title||state.assets[item.asset]?.name.replace(/\.[^.]+$/,'')||t('Morceau');
  return course()?.date===noelDate?noelTitle(name,state.assets[item.asset]?.duration):name;
};
const isAdmin=()=>api.identity?.role==='admin';
const course=()=>draft||state.courses.find(c=>c.id===selected);
const playerSettings=(key,useCountdown=true)=>({count:useCountdown&&playbackOptions[key].enabled?5:0,audible:playbackOptions[key].audible});
const trackDuration=item=>state.assets[item.asset]?.duration||0;
const cursorOf=item=>cursors.get(item.id)??item.start??0;
const currentPosition=(key,item)=>desk.position(key,item.id)??cursorOf(item);
const hasUnsaved=()=>draft&&JSON.stringify(draft)!==JSON.stringify(state.courses.find(c=>c.id===draft.id));
const acceptableChange=()=>!hasUnsaved()||window.confirm(t('Quitter ce brouillon ? Les modifications de cette fiche ne seront pas enregistrées.'));
const dateInput=()=>new Date().toLocaleDateString('sv-SE');
const accessViewKey='che.access-view';
function readAccessView() {
  try{return JSON.parse(sessionStorage.getItem(accessViewKey)||'null');}
  catch{return null;}
}
function writeAccessView(view) {
  try{
    if(view)sessionStorage.setItem(accessViewKey,JSON.stringify(view));
    else sessionStorage.removeItem(accessViewKey);
  }catch{}
}

async function refresh(){
  state=await api.state();
  for(const record of state.courses)
    for(const track of Object.values(record.players??{}).flat())
      for(const resource of track.resources??[])
        if(isDiagramLink(resource))resource.kind='diagram';
  if(!state.courses.some(c=>c.id===selected)) selected=[...state.courses].sort((a,b)=>b.date.localeCompare(a.date))[0]?.id||'';
  render();
}
function logout() {
  desk.stop();
  desk.dropCache();
  waveforms.clear();
  analysis.clear();
  practiceOptions.clear();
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
  if(!acceptableChange())return false;
  desk.stop();
  draft=null;
  selected=id;
  render();
  return true;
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

async function applyCoursePart(track,fields,values,report=notify) {
  if(!isAdmin())return false;
  if(busy){
    report(t('Attends la fin de l’enregistrement ou de l’import en cours.'));
    return false;
  }
  const local=course(), currentView=track?.entry??local;
  if(!local||!currentView)return false;
  const base=state.courses.find(item=>item.id===local.id);
  if(!coursePart(base,track)){
    if(draft!==local)return false;
    fields.write(currentView,values);
    report(t('Modification gardée dans le brouillon. Enregistre le nouveau cours ou morceau.'));
    return true;
  }
  const snapshot=JSON.stringify(fields.read(currentView));
  const candidate=courseWithEdit(base,track,fields,values);
  const client=api, identity=api.identity;
  busy=true;
  try{
    const saved=await client.save(candidate);
    if(api!==client||api.identity!==identity)return false;
    const index=state.courses.findIndex(item=>item.id===saved.id);
    if(index>=0)state.courses[index]=saved;
    const normalized=fields.read(coursePart(saved,track));
    const openDraft=draft?.id===saved.id?draft:null;
    const liveView=track?(controls.get(track.id)?.courseId===saved.id?controls.get(track.id).entry:null):null;
    for(const view of new Set([currentView,coursePart(openDraft,track),liveView])){
      if(view&&JSON.stringify(fields.read(view))===snapshot)fields.write(view,normalized);
    }
    if(openDraft)openDraft.revision=saved.revision;
    report(t('Modifications enregistrées.'));
    return true;
  }catch(error){
    if(error?.status===401)handle(error);
    else report(t(error?.message||'Cette action n’a pas pu aboutir.'));
    return false;
  }finally{busy=false;}
}

function applyButton(action,caption=t('Appliquer')) {
  const control=button(caption,async()=>{
    control.disabled=true;
    try{await action();}
    finally{control.disabled=false;}
  });
  return control;
}

function clearMap() {
  cleanupMap?.();
  cleanupMap=null;
}
function clearModalFiles() {
  pdfPreviewRequest?.abort();
  pdfPreviewRequest=null;
  clearURLs(modalURLs);
}
function openModal(heading,content) {
  writeAccessView(null);
  stopSlideshow?.();
  stopSlideshow=null;
  clearMap();
  openedSlide=null;
  clearModalFiles();
  $('#modal-title').textContent=heading;
  modalBody.replaceChildren(content);
  if(!modal.open)modal.showModal();
}
function closeModal(){if(modal.open)modal.close();}
$('#close-modal').onclick=closeModal;
modal.addEventListener('close',()=>{
  writeAccessView(null);
  stopSlideshow?.();
  stopSlideshow=null;
  clearMap();
  openedSlide=null;
  modalBody.replaceChildren();
  clearModalFiles();
  if(document.fullscreenElement===modal)document.exitFullscreen?.().catch(()=>{});
});

function mediaFrame(src,name) {
  return make('iframe',{src,title:name,loading:'lazy',allow:'fullscreen; picture-in-picture',allowFullscreen:true,referrerPolicy:'strict-origin-when-cross-origin'});
}
function place(item,track) {
  const origin=(item.origin || '').trim() || builtInOrigin(item);
  const country=origin==='France';
  const query=origin || 'France';
  const leaflet=window.L;
  const external='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(origin&&!country?query+', France':query);
  const mapNode=make('div',{class:'origin-map',role:'region','aria-label':t('Carte de France avec origine du morceau')});
  const status=make('p',{class:'quiet','aria-live':'polite',text:country?t('France, sans lieu précis.'):origin?t('Recherche du lieu…'):t('Aucun lieu d’origine indiqué.')});
  const closer=button('+',()=>map.zoomIn(1,{animate:false}),{'aria-label':t('Agrandir la carte'),title:t('Agrandir la carte')});
  const wider=button('−',()=>map.zoomOut(1,{animate:false}),{'aria-label':t('Réduire la carte'),title:t('Réduire la carte')});
  const france=button(t('Toute la France'),()=>map.fitBounds(franceBounds,frameOptions()));
  const locate=origin&&!country?button(t('Voir l’origine'),()=>{
    if(position)map.setView(position.latLng,position.regional?8:12,{animate:false});
  },{disabled:true}):null;
  const controls=wrap(closer,wider,france,locate);
  const originInput=isAdmin()&&track?make('input',{value:origin,maxLength:180,placeholder:t('Exemple · Berry')}):null;
  const originField=originInput?make('div',{class:'resource-apply'},label(t('Commune ou région d’origine'),originInput),
    wrap(applyButton(async()=>{
      if(await applyCoursePart(track,courseFields('origin'),{origin:originInput.value.trim()})&&originInput.isConnected){
        place(item,track);
      }
    }))):null;
  openModal(t('Carte de France · ')+itemTitle(item),make('div',{},
    originField??(origin?make('p',{text:t('Origine indiquée — ')+origin}):null),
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
  if(!origin||country)return;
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
    else if(item.kind==='pdf')await fillPdf(item,content,blob,url,open);
    else if(item.kind==='video'){
      const src=videoEmbed(url);
      content.replaceChildren(src?mediaFrame(src,item.title||t('Vidéo')):quiet(t('La vidéo s’ouvre chez son hébergeur.')),open);
    }else if(item.kind==='diagram'&&blob){
      const filename=state.assets[item.asset]?.name||'diagramme.json';
      const external=safeLink(item.url);
      content.replaceChildren(wrap(
        external?link(t('Ouvrir le lecteur du diagramme'),external):null,
        make('a',{href:url,download:filename,class:'button',text:t('Télécharger le diagramme JSON')})));
    }else content.replaceChildren(open);
  }catch(error){if(content.isConnected)content.replaceChildren(quiet(t(error.message)));}
}
async function fillPdf(item,content,blob,url,open) {
  const request=new AbortController();
  pdfPreviewRequest=request;
  if(blob){
    const name=state.assets[item.asset]?.name||item.title||'Document';
    open.append(make('a',{href:url,download:/\.pdf$/i.test(name)?name:name+'.pdf',
      class:'button',text:t('Télécharger le PDF')}));
  }
  const preview=make('div',{class:'pdf-preview'},quiet(t('Ouverture…')));
  content.replaceChildren(preview,open);
  try{
    const {showPdfPreview}=await import('./pdf-preview.js?v=pdf1');
    if(request.signal.aborted)return;
    const source=blob?{data:new Uint8Array(await blob.arrayBuffer())}:{url};
    await showPdfPreview(preview,source,{make,button,t,signal:request.signal,title:item.title||'PDF'});
  }catch{
    if(!request.signal.aborted)preview.replaceChildren(quiet(t('Aperçu du PDF indisponible. Ouvre ou télécharge le document.')));
  }
}
const labanBranlesPdf={
  title:'Branles Renaissance - appuis Laban',
  kind:'pdf',
  asset:window.CHE_COURS?'laban/branles-renaissance-appuis-laban.pdf':'',
  url:new URL('./laban/branles-renaissance-appuis-laban.pdf',import.meta.url).href
};
const noelDate='2026-12-25';
/* Textes d'époque recomposés, proposés avec leur danse dans le cours du 25 décembre 2026. */
const noelBooks={
  official:[
    ['Arbeau · caractères anciens','arbeau/arbeau-official-caracteres-anciens.pdf'],
    ['Arbeau · français d’aujourd’hui','arbeau/arbeau-official-francais.pdf']],
  contredanse:[
    ['Les Sauvages · caractères anciens','rameau/sauvages-caracteres-anciens.pdf'],
    ['Les Sauvages · français d’aujourd’hui','rameau/sauvages-francais.pdf']]
};
function booksFor(item){
  if(course()?.date!==noelDate)return [];
  return noelDancesFor([item.title,state.assets[item.asset]?.name].filter(Boolean).join(' ')).flatMap(dance=>noelBooks[dance.id]??[])
    .map(([name,file])=>({title:t(name),kind:'pdf',asset:window.CHE_COURS?file:'',url:new URL('./'+file,import.meta.url).href}));
}
function hasLabanBranles(item){
  const name=[item.title,state.assets[item.asset]?.name].filter(Boolean).join(' ')
    .normalize('NFD').replace(/\p{Diacritic}/gu,'');
  return /\borchesographie\b|\bbran(?:s)?le\s+d['’\s]+avignon(?:e[sz])?\b/i.test(name);
}

/* Diagrammes de la classe de Noël : seulement dans le cours du 25 décembre 2026. */
function builtInDiagrams(item){
  if(course()?.date!==noelDate)return [];
  return noelDancesFor([item.title,state.assets[item.asset]?.name].filter(Boolean).join(' '))
    .map(dance=>({kind:'diagram',title:t(dance.title),url:'',asset:'',dance}));
}

/* Paroles prêtes de la classe de Noël, tant que le professeur n'a rien enregistré à la place. */
function builtInLyrics(item){
  if(course()?.date!==noelDate)return [];
  return noelLyricsFor([item.title,state.assets[item.asset]?.name].filter(Boolean).join(' '),trackDuration(item));
}
function builtInOrigin(item){
  if(course()?.date!==noelDate)return [];
  return noelOriginFor([item.title,state.assets[item.asset]?.name].filter(Boolean).join(' '));
}

const trackResourceGroups={
  video:{get label(){return t('Vidéos');},get empty(){return t('Aucune vidéo associée à ce morceau.');}},
  image:{get label(){return t('Images');},get empty(){return t('Aucune photo ou image de costume associée à ce morceau.');}},
  pdf:{get label(){return t('Livres et PDF');},get empty(){return t('Aucun livre ou PDF associé à ce morceau.');}},
  link:{get label(){return t('Liens');},get empty(){return t('Aucun lien associé à ce morceau.');}},
  diagram:{get label(){return t('Diagramme cinétique');},get empty(){return t('Aucun diagramme associé à ce morceau.');}}
};
function trackResources(item,kind,track,message='') {
  const group=trackResourceGroups[kind];
  const resources=item.resources.filter(resource=>resource.kind===kind && (resource.url || resource.asset));
  const content=make('div',{class:'resource-popup'});
  openModal(group.label+' · '+itemTitle(item),content);
  if(isAdmin()&&track){
    const status=make('p',{class:'note',role:'status',text:message,hidden:!message});
    const report=text=>{status.textContent=text;status.hidden=!text;};
    const pending=structuredClone(resources);
    const form=resourceEditor(pending,kind,report);
    const edit=details(t('Modifier les ressources'),form,
      wrap(applyButton(async()=>{
        report('');
        const values=checkedResources(form,pending,report);
        if(!values)return;
        if(!values.length&&!resources.length){
          report(t('Ajoute un lien ou joins un fichier avant d’appliquer.'));
          return;
        }
        if(await applyCoursePart(track,resourceKindFields(kind),values,report)&&content.isConnected)
          trackResources(item,kind,track,status.textContent);
      })));
    edit.open=!resources.length;
    content.append(edit,status);
  }
  if(!isAdmin()&&message)content.append(quiet(message));
  const available=kind==='pdf'?[...resources,...booksFor(item),...(hasLabanBranles(item)?[labanBranlesPdf]:[])]:
    kind==='diagram'?[...resources,...builtInDiagrams(item)]:resources;
  if(!available.length){
    content.append(quiet(group.empty));
    return;
  }
  const choices=make('div',{class:'tools resource-choices',role:'group','aria-label':group.label+' du morceau'});
  const viewer=make('div');
  const buttons=available.map((resource,index)=>button(resource.title||kinds[kind]+' '+(index+1),
    ()=>show(resource,index),{'aria-pressed':'false'}));
  function show(resource,index) {
    clearModalFiles();
    buttons.forEach((control,i)=>control.setAttribute('aria-pressed',String(i===index)));
    // Replace the preview node so earlier downloads can't display after switching.
    const panel=make('div');
    viewer.replaceChildren(panel);
    if(!resource.dance)void fillResource(resource,panel);
    if(kind==='diagram'&&track&&(resource.dance||canSyncDiagram(resource,state.assets))){
      viewer.append(button(t('Ouvrir le diagramme avec le Player'),()=>{
        // Let the dialog finish closing before focusing the floating panel.
        modal.addEventListener('close',()=>setKineticDiagram(track,true,resource),{once:true});
        closeModal();
      }));
    }
  }
  if(kind==='diagram'&&available.length===1){
    const name=available[0].title;
    if(name)content.append(quiet(name));
  }else{
    choices.append(...buttons);
    content.append(choices);
  }
  content.append(viewer);
  show(available[0],0);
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
    clearModalFiles();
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

function renderTourGroups(){
  tourGroups.hidden=!tour || (tourStage!==1&&tourStage!==2);
  if(tourGroups.hidden)return;
  tourGroups.replaceChildren(title(t('Les groupes de cours')),make('div',{class:'tour-drawers'},
    Object.values(accessGroups).map(name=>make('p',{class:'tour-drawer',text:t(name)}))));
  if(tourStage===2)tourGroups.append(quiet(t('Trois mois coûtent 3 000 ARS en Argentine et 2 USD depuis l’étranger.')));
}

const tourSelectors={
  welcome:'.gate-intro',language:'#site-language',groups:'#tour-groups',
  code:'#login [name=code]',price:'#tour-groups .note',
  class:'.course-itinerary',menu:'#course-picker',
  player:'#workspace .player-toolbar',marks:'#workspace .practice-marks',
  speed:'#workspace .practice-sliders input',map:'#workspace .track-resources button',
  resources:'#workspace .track-resources',diagram:'#tour-diagram',online:'.zoom-trigger',show:'#tour-show .player-toolbar',
  explore:'#workspace .player',
};

function pointTourAt(point) {
  const target=$(tourSelectors[point]);
  if(target!==tourTarget){
    tourTarget?.classList.remove('tour-pointed');
    tourTarget=target;
    target?.classList.add('tour-pointed');
    target?.scrollIntoView({block:'center',behavior:'instant'});
  }
  if(!tourPointer)return;
  tourPointer.hidden=!target||tourStage===8;
  if(tourPointer.hidden)return;
  const box=target.getBoundingClientRect();
  tourPointer.style.left=Math.max(0,Math.min(innerWidth-24,box.left+Math.min(box.width*.5,40)))+'px';
  tourPointer.style.top=Math.max(0,Math.min(innerHeight-24,box.top+Math.min(box.height*.65,54)))+'px';
}

function closeTour(){
  if(!tour)return;
  clearInterval(tourTimer);
  stopNarration();
  desk.stop();
  desk.dropCache();
  if(teacherReview||sharedVisit)finishReview(sessionStorage,sharedVisit);
  else finishVisit(tour);
  location.replace(location.pathname+(teacherReview||sharedVisit?'':'?visite=fin'));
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

function renderTourDiagram(record) {
  if(tourStage!==5)return null;
  const track=record.players.students.find(item=>/pavane/i.test(itemTitle(item))&&
    item.resources.some(resource=>resource.kind==='diagram'));
  const ui=controls.get(track?.id);
  if(!ui)return null;
  const source=track.resources.find(resource=>resource.kind==='diagram');
  const url=new URL(source.url);
  url.searchParams.set('integre','1');
  url.searchParams.set('lang',currentLanguage());
  const duration=trackDuration(track)||220;
  const frame=make('iframe',{src:url.href,title:t('Diagramme cinétique synchronisé'),tabIndex:-1});
  const timeline=make('div',{class:'tour-diagram-timeline'});
  const section=make('section',{id:'tour-diagram',class:'paper',hidden:true},
    title(itemTitle(track)),frame,timeline);
  tourDiagram={section,frame,timeline,ui,duration,origin:url.origin};
  if(!state.assets[track.asset]?.peaks)void waveFor(track).catch(()=>{});
  return section;
}

function updateTour(){
  if(!tour)return;
  if(!resumeActiveTour()){closeTour();return;}
  const now=Date.now(), language=currentLanguage(), elapsed=now-tour.startedAt;
  const phase=visitPhase(tour.startedAt,now,language);
  const secondsLeft=Math.ceil(phase.remaining/1000);
  $('#tour-clock').textContent=String(Math.floor(secondsLeft/60))+':'+String(secondsLeft%60).padStart(2,'0');
  if(phase.stage!==tourStage){
    tourStage=phase.stage;
    if(tourStage===3)selected=(state.courses.find(c=>c.id==='tour-brunch'&&c.players.students.length)
      ??state.courses.find(c=>c.players.students.length))?.id;
    if(tourStage===5||tourStage===8)selected='tour-renaissance';
    tourPanel.classList.toggle('tour-interactive',phase.interactive);
    $('#tour-voice').hidden=phase.interactive||!window.Audio;
    render();
    if(phase.interactive)stopNarration();else repeatTourNarration();
  }
  const caption=phase.interactive?t('À toi d’essayer'):tourSubtitle(elapsed,language);
  const description=$('#tour-description');
  if(description.textContent!==caption)description.textContent=caption;
  if(phase.interactive&&tourPointer.hidden)return;
  const diagramElapsed=tourDiagramElapsed(elapsed,language);
  if(tourStage===5&&tourDiagram&&diagramElapsed>=0){
    const {section,frame,timeline,ui,duration,origin}=tourDiagram;
    if(section.hidden){
      ui.diagramToggle.checked=true;
      timeline.append(ui.canvas.closest('.practice-plot'),
        make('div',{class:'tour-diagram-transport'},ui.diagramToggle.closest('label'),ui.time));
      section.hidden=false;
      paint(ui);
    }
    const time=Math.min(74+diagramElapsed/1000,duration);
    updateCursor(ui,time);
    frame.contentWindow?.postMessage({che:'sync',t:time,playing:true,rate:1},origin);
    pointTourAt('diagram');
    return;
  }
  pointTourAt(visitPoint(tourStage,elapsed,language));
  if(phase.interactive)tourTarget?.classList.remove('tour-pointed');
}

async function enterTour(){
  if(!tour)return;
  api=tourClient??tourApi();
  tourPanel.hidden=false;
  tourPointer=make('span',{class:'tour-pointer','aria-hidden':'true',hidden:true});
  document.body.append(tourPointer);
  document.body.classList.add('tour-active');
  $('.site-header').querySelector('.site-signatures').inert=true;
  $('.public-access').inert=true;
  $('#account').inert=true;
  $('#login').inert=true;
  $('#tour-voice').hidden=!window.Audio;
  await refresh();
  updateTour();
  tourTimer=setInterval(updateTour,250);
}

function tourOffer({review=false}={}){
  if(review&&(demo||!isAdmin()||!acceptableChange()))return;
  if(!review&&!sharedVisit&&hasVisited()){
    openModal(t('Visite de cinq minutes'),make('div',{},
      quiet(t('La visite a déjà été utilisée dans ce navigateur.')),
      wrap(button(t('Demander un accès au carnet'),requestAccess,{class:'primary'}))));
    return;
  }
  const problem=make('p',{role:'status'});
  const start=button(t('Commencer la visite'),async()=>{
    start.disabled=true;
    try{
      tourClient=tourApi();
      await tourClient.state();
      if(!start.isConnected||!modal.open)return;
      if(review&&(!isAdmin()||demo))return;
      teacherReview=review;
      tour=review||sharedVisit?startReview(sessionStorage,sharedVisit):await startVisit();
      if(!tour){tourOffer();return;}
      if(!sharedVisit)history.replaceState(null,'',location.pathname+(review?'?visite=prof':'?visite=1'));
      closeModal();
      desk.stop();
      await enterTour();
      $('#tour-exit').focus({preventScroll:true});
    }catch{
      problem.textContent=t('Pour lancer la visite, autorise le stockage local du navigateur.');
      start.disabled=false;
    }
  },{class:'primary'});
  openModal(t(review?'Revoir la visite':'Visite de cinq minutes'),make('div',{},
    quiet(t(review||sharedVisit?'Deux minutes de visite commentée, puis trois minutes pour essayer le lecteur.':
      'Deux minutes de visite commentée, puis trois minutes pour essayer les boutons. Une visite par navigateur.')),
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
    const request=t('Bonjour ! Je souhaite un accès de trois mois à ce groupe du Carnet : ') + t(accessGroups[group.value]) + '. ';
    const paymentNote=local?t('Je joins mon justificatif de virement de 3 000 ARS.'):t('Comment puis-je régler les 2 USD depuis l’étranger ?');
    contact.href='https://wa.me/5491127723816?text='+encodeURIComponent(request+paymentNote);
  };
  group.onchange=payment.onchange=update;
  update();
  openModal(t('Demander un accès au carnet'),make('div',{},
    quiet(t('L’accès dure trois mois à partir de la date convenue après validation du paiement.')),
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
const accessCalendar=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'
});
const accessDate=(value,last=false)=>Number.isFinite(value)?accessCalendar.format(value-(last?1:0)):'';
function accessStatus(row) {
  if(row.revoked)return t('Désactivé');
  if(row.validFrom>Date.now())return t('À venir');
  if(row.expiresAt==null)return t('Sans échéance');
  const minutes=Math.ceil((row.expiresAt-Date.now())/60000);
  if(minutes<=0)return t('Accès expiré');
  const number=(value,unit)=>new Intl.NumberFormat(interfaceLocale(),{style:'unit',unit,unitDisplay:'short'}).format(value);
  if(minutes<60)return number(minutes,'minute');
  const hours=Math.floor(minutes/60);
  if(hours<24)return number(hours,'hour')+(minutes%60?' '+number(minutes%60,'minute'):'');
  return number(Math.floor(hours/24),'day')+(hours%24?' '+number(hours%24,'hour'):'');
}

function manageAccess(restore={}) {
  const view={rowId:restore.rowId??'',classId:restore.classId??'',courseId:selected};
  const selectRow=(rowId='',classId='')=>{
    view.rowId=rowId;
    view.classId=classId;
    writeAccessView(view);
  };
  const output=make('div',{role:'status'});
  const records=make('div',{},quiet(t('Chargement des codes…')));
  const name=make('input',{type:'text',required:true,maxLength:120});
  let groups=[],courseIds=[];
  const all=make('input',{type:'checkbox'});
  const start=make('input',{type:'date'});
  const options=Object.entries(accessGroups).map(([id,name])=>[id,t(name)]);
  const courses=[...state.courses].sort((a,b)=>b.date.localeCompare(a.date));
  const startField=label(t('Début de l’abonnement (facultatif)'),start);
  const classHint=quiet(t('Le même code servira pour les classes attribuées à cet élève.'));
  const showDates=()=>{
    const renaissance=!all.checked&&(groups.includes('renaissance')||
      courses.some(c=>courseIds.includes(c.id)&&c.groups?.includes('renaissance')));
    startField.hidden=renaissance;
    classHint.hidden=!renaissance;
    if(renaissance)start.value='';
  };
  const allowed=make('div',{},accessChoices(options,[],value=>{groups=value;showDates();},t('Groupes de cours')),
    details(t('Cours individuels'),
      accessChoices(courses.map(c=>[c.id,formatDate(c.date)+' · '+c.title]),[],value=>{courseIds=value;showDates();},t('Cours individuels'))));
  all.onchange=()=>{allowed.hidden=all.checked;showDates();};
  showDates();
  const form=make('form',{},label(t('Nom de l’élève ou du groupe'),name),
    make('label',{class:'check'},all,t('Tous les cours')),allowed,startField,classHint,
    wrap(make('button',{type:'submit',class:'primary',text:t('Générer un code')})),output);
  const renderRecords=async()=>{
    try{
      const rows=await api.accessCodes();
      if(!records.isConnected)return;
      if(!rows.length){records.replaceChildren(quiet(t('Aucun code créé.')));return;}
      const numbered=row=>row.renaissance&&/^[0-9]{2}$/.test(row.label);
      const hasEnd=row=>row.classAccess
        ?row.classAccess.some(entry=>entry.expiresAt!=null)
        :row.expiresAt!=null;
      const datedNumbers=new Set(rows.filter(row=>numbered(row)&&!row.revoked&&hasEnd(row)).map(row=>row.label));
      const roster=rows.filter(row=>!(numbered(row)&&datedNumbers.has(row.label)&&!hasEnd(row)));
      const headers=['Nom de l’élève ou du groupe','Code','Classe de Renaissance','Début de l’accès','Fin de l’accès','Temps restant','Payé','WhatsApp','Actions'];
      const table=make('table',{class:'access-table'},make('thead',{},make('tr',{},
        headers.map(header=>make('th',{scope:'col',text:t(header)})))),make('tbody',{},roster.map(row=>
          accessTableRow(row,courses,renderRecords))));
      records.replaceChildren(make('div',{class:'access-table-scroll',tabIndex:0,
        'aria-label':t('Codes créés')},table));
      if(view.rowId)selectRow();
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
        result.renaissance?null:quiet(t('Copie le code maintenant. Il ne sera plus affiché après fermeture.')),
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
  /* Lien gratuit : un code qui n'ouvre que le cours du 25 décembre 2026, porté par l'adresse (jamais envoyé dans la requête de page). */
  const noel=course()?.date===noelDate?course():state.courses.find(item=>item.date===noelDate);
  const freeOutput=make('div',{role:'status'});
  const free=noel?make('div',{},button(t('Créer le lien gratuit du 25 décembre'),async event=>{
    const control=event.currentTarget;
    control.disabled=true;
    try{
      const result=await api.createAccessCode({label:t('Noël · lien gratuit'),all:false,groups:[],courseIds:[noel.id],subscriptionStart:''});
      const address=make('input',{type:'text',readOnly:true,value:location.origin+location.pathname+'#noel='+encodeURIComponent(result.code)});
      freeOutput.replaceChildren(label(t('Lien à envoyer'),address),
        quiet(t('Ce lien ouvre seulement le cours du 25 décembre. Pour l’arrêter, désactive « Noël · lien gratuit » dans la liste.')),
        button(t('Copier le lien'),async()=>{
          try{await navigator.clipboard.writeText(address.value);notify(t('Lien copié.'));}
          catch{address.select();}
        },{class:'primary'}));
      await renderRecords();
    }catch(error){freeOutput.replaceChildren(quiet(error.message));control.disabled=false;if(error.status===401)handle(error);}
  },{class:'primary'}),' ',offlineButton(noel),freeOutput):null;
  openModal(t('Gérer les codes d’accès'),make('div',{class:'access-roster'},free,title(t('Codes créés'),'h3'),records,
    details(t('Créer un nouveau code'),form)));
  writeAccessView(view);
  void renderRecords();
}

function offlineButton(record){
  const progress=make('span',{class:'quiet',role:'status'});
  return make('span',{},button(t('Télécharger pour l’ordinateur, sans internet'),async event=>{
    const control=event.currentTarget;
    control.disabled=true;
    try{
      const page=await offlinePage(record,state,id=>api.asset(id),(current,total)=>{progress.textContent=' '+current+'/'+total;});
      make('a',{href:objectURL(page,pageURLs),download:'Navidad 25 de diciembre.html'}).click();
      progress.textContent=' '+t('C’est prêt : ouvre le fichier « Navidad 25 de diciembre ».');
    }catch(error){progress.textContent=' '+t(error.message);if(error.status===401)handle(error);}
    finally{control.disabled=false;}
  }),progress);
}

function accessTableRow(row,courses,refresh) {
  const rowName=row.studentName||row.label;
  const scope=row.all?t('Tous les cours'):[
    ...row.groups.map(id=>accessGroups[id]?t(accessGroups[id]):id),
    ...row.courseIds.map(id=>courses.find(course=>course.id===id)?.title).filter(Boolean)
  ].join(' · ');
  const classList=row.classAccess;
  const single=classList?.length===1?classList[0]:null;
  const startDate=classList?single?.startDate:row.subscriptionStart??(row.renaissance?accessDate(row.validFrom??row.startsAt):'');
  const endDate=classList?single?.endDate:row.subscriptionEnd??accessDate(row.expiresAt,true);
  const remaining=row.revoked?accessStatus(row):classList?
    single?accessStatus(single):classList.length?classList.length+' '+t('classes attribuées'):t('Aucune classe attribuée'):
    accessStatus(row);
  const choices=courses.filter(course=>course.groups?.includes('renaissance'));
  const courseTitle=courses.find(course=>course.id===(single?.courseId??row.courseIds[0]))?.title;
  const courseCaption=classList?.length>1?classList.length+' '+t('classes attribuées'):courseTitle||'–';
  const canEditDates=!row.revoked;
  const aria=caption=>t(caption)+' · '+rowName;
  const errorText=make('p',{class:'quiet access-row-error',role:'status',hidden:true});
  const showError=error=>{
    errorText.textContent=error?.message??'';
    errorText.hidden=!error;
    if(error?.status===401)handle(error);
  };
  const name=make('input',{type:'text',value:rowName,maxLength:120,hidden:true,
    'aria-label':aria('Nom de l’élève ou du groupe')});
  const code=make('input',{type:'text',value:row.code??'',maxLength:128,autocomplete:'off',hidden:true,
    'aria-label':aria('Code')});
  const start=make('input',{type:'date',hidden:true,'aria-label':aria('Début de l’accès')});
  const end=make('input',{type:'date',hidden:true,'aria-label':aria('Fin de l’accès')});
  const coursePicker=make('select',{hidden:true,'aria-label':aria('Classe de Renaissance')},
    make('option',{value:'',text:t('Choisir un cours')}),
    [...coursesByMonth(choices)].map(([month,items])=>make('optgroup',{label:month},
      items.map(course=>make('option',{value:course.id,text:formatDate(course.date)+' · '+course.title})))));
  let initialStart='',initialEnd='',existing,editing='';
  const setDates=()=>{
    const course=choices.find(item=>item.id===coursePicker.value);
    existing=classList?.find(entry=>entry.courseId===course?.id);
    const legacy=course&&!classList&&(!row.courseIds.length||row.courseIds.includes(course.id));
    initialStart=start.value=existing?.startDate??((legacy&&startDate)||course?.date||'');
    initialEnd=end.value=existing?.endDate??((legacy&&endDate)||'');
    start.disabled=end.disabled=!course;
    save.disabled=!course;
  };
  coursePicker.onchange=setDates;
  const reset=()=>{
    name.hidden=code.hidden=coursePicker.hidden=start.hidden=end.hidden=true;
    nameButton.hidden=codeButton.hidden=courseButton.hidden=startButton.hidden=endButton.hidden=false;
    save.hidden=cancel.hidden=true;
    save.disabled=false;
    editing='';
    showError();
  };
  const edit=(field,trigger)=>{
    if(recordRow.dataset.saving)return;
    reset();
    editing=field;
    activeTrigger=trigger;
    save.hidden=cancel.hidden=false;
    let focus;
    if(field==='name'){
      name.value=rowName;
      nameButton.hidden=true;
      name.hidden=false;
      focus=name;
    }else if(field==='code'){
      code.value=row.code??'';
      codeButton.hidden=true;
      code.hidden=false;
      focus=code;
    }else if(row.renaissance){
      coursePicker.value=single?.courseId??choices.find(item=>row.courseIds.includes(item.id))?.id??(choices.length===1?choices[0].id:'');
      coursePicker.hidden=start.hidden=end.hidden=false;
      courseButton.hidden=startButton.hidden=endButton.hidden=true;
      setDates();
      focus=coursePicker.value&&field!=='course'?(field==='end'?end:start):coursePicker;
    }else{
      initialStart=start.value=startDate??'';
      start.hidden=false;
      startButton.hidden=true;
      focus=start;
    }
    focus.focus();
    if(focus===name||focus===code)focus.select();
  };
  let activeTrigger=null;
  const abort=()=>{
    if(recordRow.dataset.saving)return;
    reset();
    activeTrigger?.focus();
  };
  const submit=async()=>{
    const fields={};
    if(editing==='name'){
      const value=name.value.trim();
      if(!value){name.focus();return;}
      if(value!==rowName)fields.studentName=value;
    }else if(editing==='code'){
      const value=code.value.trim().toUpperCase();
      if(!value){code.focus();return;}
      if(value!==row.code)fields.code=value;
    }else if(row.renaissance&&coursePicker.value&&(!existing||start.value!==initialStart||end.value!==initialEnd)){
      fields.classAccess={courseId:coursePicker.value,startDate:start.value,endDate:end.value};
    }else if(!row.renaissance&&editing==='start'&&start.value!==initialStart){
      fields.subscriptionStart=start.value;
    }
    if(!Object.keys(fields).length){abort();return;}
    await update(fields);
  };
  const controls=make('div',{class:'access-row-actions'});
  const save=button(t('Enregistrer'),()=>void submit(),{hidden:true,class:'primary'});
  const cancel=button(t('Annuler'),abort,{hidden:true});
  const revoke=row.revoked?null:button(t('Désactiver'),()=>void update(null));
  const update=async fields=>{
    if(recordRow.dataset.saving)return;
    recordRow.dataset.saving='true';
    showError();
    const enabled=[...recordRow.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
    enabled.forEach(control=>{control.disabled=true;});
    try{
      if(fields)await api.updateAccessCode(row.id,fields);
      else await api.revokeAccessCode(row.id);
      await refresh();
      notify(t('Accès mis à jour.'));
    }catch(error){showError(error);}
    finally{
      enabled.forEach(control=>{control.disabled=false;});
      delete recordRow.dataset.saving;
    }
  };
  const control=(caption,field,label,editable=true)=>editable
    ?button(caption,()=>edit(field,controlNodes[field]),{'aria-label':aria(label)})
    :make('span',{text:caption});
  const controlNodes={};
  const nameButton=controlNodes.name=control(rowName,'name','Nom de l’élève ou du groupe',row.renaissance);
  const codeButton=controlNodes.code=control(row.code??'–','code','Code',row.renaissance&&!row.revoked);
  const courseButton=controlNodes.course=control(courseCaption,'course','Accès par classe',row.renaissance&&canEditDates);
  const startButton=controlNodes.start=control(startDate?formatDate(startDate):'–','start','Début de l’accès',canEditDates);
  const endButton=controlNodes.end=control(endDate?formatDate(endDate):'–','end','Fin de l’accès',row.renaissance&&canEditDates);
  const paid=make('input',{type:'checkbox',checked:row.paid===true,'aria-label':aria('Payé')});
  paid.onchange=async()=>{
    if(recordRow.dataset.saving){paid.checked=row.paid===true;return;}
    const checked=paid.checked;
    paid.disabled=true;
    recordRow.dataset.saving='true';
    showError();
    try{
      const saved=await api.updateAccessCode(row.id,{paid:checked});
      if(saved.paid!==checked)throw new Error(t('Paiement non enregistré.'));
      row.paid=checked;
    }catch(error){
      paid.checked=row.paid===true;
      showError(error);
    }finally{
      paid.disabled=false;
      delete recordRow.dataset.saving;
    }
  };
  const copyCell=make('td',{class:'access-copy-cell'});
  const copyButtons=['fr','es','en'].map(language=>button(t('Copier')+' '+language.toUpperCase(),
    ()=>copyAccessMessage(row,rowName,courses,startDate,endDate,language,copyCell),
    {lang:language,disabled:!row.code||row.revoked,'aria-label':t('Copier le message WhatsApp',language)+' '+language.toUpperCase()+' · '+rowName}));
  copyCell.append(make('div',{class:'access-copy-buttons'},copyButtons));
  controls.append(save,cancel,...(revoke?[revoke]:[]));
  const recordRow=make('tr',{onkeydown:event=>{
    if(!editing||recordRow.dataset.saving)return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();abort();}
    if(event.key==='Enter'&&(event.target===name||event.target===code)){
      event.preventDefault();
      void submit();
    }
  }},
    make('th',{scope:'row'},nameButton,name,quiet(rowName!==row.label?[row.label,scope].filter(Boolean).join(' · '):scope)),
    make('td',{class:'access-code'},codeButton,code),
    make('td',{class:'access-course'},courseButton,coursePicker),
    make('td',{class:'access-date'},startButton,start),
    make('td',{class:'access-date'},endButton,end),
    make('td',{text:remaining}),make('td',{class:'access-paid'},paid),copyCell,
    make('td',{},controls,errorText));
  return recordRow;
}

async function copyAccessMessage(row,name,courses,startDate,endDate,language,cell) {
  const translate=key=>t(key,language);
  const displayDate=date=>date?formatDate(date,interfaceLocale(language)):'–';
  const lines=[translate('Bonjour')+' '+name+' !',''];
  const addCourse=course=>{
    const title=/^(danzas renacentistas(?: y medievales)?|danses (?:de la renaissance(?: et du moyen âge)?|renaissance et médiévales)|renaissance(?: and medieval)? dances)$/i.test(course.title)
      ?translate('Danses de la Renaissance et du Moyen Âge'):translate(course.title);
    const headingDate=course.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const date=headingDate?headingDate.slice(1).reverse().join('/'):displayDate(course.date);
    lines.push('*Player · '+translate('Cours du')+' '+date+' · '+title+'*');
  };
  const addDates=(from,to)=>lines.push(
    translate('Début de l’accès')+' : '+displayDate(from),
    translate('Fin de l’accès')+' : '+(to?displayDate(to):translate('Sans échéance')));
  const legacyCourses=courses.filter(course=>row.courseIds.includes(course.id));
  const current=courses.find(course=>course.id===selected);
  if(!row.classAccess&&!legacyCourses.length&&current
    &&(row.all||current.groups?.some(group=>row.groups.includes(group))))legacyCourses.push(current);
  if(row.classAccess?.length){
    for(const entry of row.classAccess){
      const course=courses.find(item=>item.id===entry.courseId);
      if(course)addCourse(course);
      else lines.push(entry.courseId);
      addDates(entry.startDate,entry.endDate);
      lines.push('');
    }
  }else if(row.classAccess){
    lines.push(translate('Aucune classe attribuée'),'');
  }else{
    for(const course of legacyCourses)addCourse(course);
    if(!legacyCourses.length)lines.push('*'+translate('Ton accès au carnet de cours')+'*');
    addDates(startDate||accessDate(row.validFrom??row.startsAt),endDate);
    lines.push('');
  }
  lines.push(translate('Ton code')+' : '+row.code,
    translate('Paiement')+' : '+translate(row.paid?'Payé':'Non confirmé'),
    '',
    '*'+translate('Dans le Player')+'*',
    '- '+translate('Toutes les musiques du cours'),
    '- '+translate('Les vidéos pour comprendre les danses'),
    '',
    '*'+translate('Ressources facultatives selon le cours')+'*',
    ...['Partitions','Documents PDF et extraits de livres','Diagrammes cinétiques',
      'Documents en notation Laban','Informations complémentaires'].map(item=>'- '+translate(item)),
    '',
    '*'+translate('Appuie sur le lien ci-dessous pour ouvrir le Player.')+'*',
    translate('Dans l’espace élèves, saisis ton code en majuscules ou en minuscules.'),
    'https://cheondanse.com/circle');
  const message=lines.join('\n');
  cell.querySelector('textarea')?.remove();
  try{
    await navigator.clipboard.writeText(message);
    notify(t('Message copié.',language));
  }catch{
    const field=make('textarea',{value:message,readOnly:true,rows:6,'aria-label':translate('Message à copier')});
    cell.append(field);
    field.select();
  }
}

function subscriptionNotice(classId) {
  let info=state.subscriptions?.[classId];
  if(!info||isAdmin()||tour)return null;
  const name=make('strong'), start=make('span'), end=make('span'), remaining=make('strong');
  const notice=make('div',{class:'subscription-notice'},name,start,end,
    make('span',{},t('Temps restant pour cette classe')+' ',remaining));
  const paintSubscription=()=>{
    name.hidden=!info.name;
    name.textContent=info.name;
    start.textContent=t('Début de l’accès')+' '+formatDate(info.startDate);
    end.textContent=t('Fin de l’accès')+' '+(info.endDate?formatDate(info.endDate):t('Sans échéance'));
    remaining.textContent=accessStatus(info);
  };
  let checking=false;
  const update=async()=>{
    if(checking||!notice.isConnected)return;
    checking=true;
    try{
      const fresh=await api.subscription(classId);
      if(!notice.isConnected)return;
      if(fresh.subscription)info=state.subscriptions[classId]=fresh.subscription;
      if(!fresh.subscription||info.expiresAt!=null&&info.expiresAt<=Date.now()||info.validFrom>Date.now()){
        desk.stop();
        await refresh();
        notify(t('L’accès à cette classe n’est plus actif.'));
      }else paintSubscription();
    }catch(error){
      if(!notice.isConnected)return;
      if(error?.status===401)handle(error);
      else if(error?.status===404){
        desk.stop();
        try{await refresh();notify(t('L’accès à cette classe n’est plus actif.'));}
        catch(refreshError){if(refreshError.status===401)handle(refreshError);}
      }
    }finally{checking=false;}
  };
  subscriptionTimer=window.setInterval(update,30000);
  paintSubscription();
  return notice;
}

function render(restoreLaban=null) {
  closeLabanWindow();
  closeKineticDiagram();
  tourDiagram=null;
  courseZipRequest?.abort();
  courseZipRequest=null;
  window.clearInterval(subscriptionTimer);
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
    isAdmin()&&!demo?button(t('Revoir la visite'),()=>tourOffer({review:true})):null,
    state.accessManagement?button(t('Gérer les codes d’accès'),()=>manageAccess()):null,
    button(t('Déconnexion'),()=>{if(acceptableChange())logout();},{class:'plain'})].filter(Boolean));
  const courseMenu=renderCourseMenu();
  const main=make('section',{class:'workspace-main'});
  const c=course();
  if(c){
    main.append(...(draft?renderEditCourse(c):renderCourse(c)).filter(Boolean));
  }else main.append(make('div',{class:'paper empty-carnet'},title(t('Carnet de cours'),'h1'),quiet(t('Aucun cours enregistré pour le moment.')),
    isAdmin()?button(t('Créer un cours'),()=>openNew(),{class:'primary'}):null));
  workspace.append(make('div',{class:'layout'},courseMenu,main));
  const banner=$('.course-banner',main);
  if(banner)stopCourseBackdrop=mountHero(banner);
  if(lastPlayback)showPlaying(lastPlayback);
  if(restoreLaban){
    const track=controls.get(restoreLaban.id);
    if(track?.key===restoreLaban.key)track.openLaban?.(restoreLaban.danceId);
  }
  cancelAnimationFrame(paintFrame);
  paintFrame=requestAnimationFrame(()=>{for(const u of controls.values())paint(u);});
}

function renderCourseMenu() {
  const months=coursesByMonth(state.courses);
  const selection=draft?draft.id:selected;
  const current=state.courses.find(record=>record.id===selection);
  let month=current?.date?.slice(0,7)??months.keys().next().value;
  const multiple=months.size>1;
  const courseList=make('select',{id:'course-picker','aria-label':t('Choisir un cours'),
    onchange:event=>{
      if(!event.target.value)return;
      if(choose(event.target.value))$('#course-picker')?.focus({preventScroll:true});
      else refreshOptions();
    }});
  const refreshOptions=()=>{
    const courses=months.get(month)??[];
    const listed=courses.some(record=>record.id===selection);
    courseList.replaceChildren(
      make('option',{value:'',text:t('Choisir un cours'),disabled:true,selected:!listed}),
      ...courses.map(record=>make('option',{
        value:record.id,selected:record.id===selection,
        text:[record.date?(multiple?String(Number(record.date.slice(8,10))):formatDate(record.date)):'',record.title].filter(Boolean).join(' · ')
      }))
    );
  };
  refreshOptions();
  const monthFormat=new Intl.DateTimeFormat(interfaceLocale(),{month:'short',year:'numeric',timeZone:'UTC'});
  const period=multiple?make('select',{class:'course-month','aria-label':t('Mois des cours'),
    onchange:event=>{month=event.target.value;refreshOptions();}},
    [...months.keys()].map(value=>make('option',{
      value,selected:month===value,text:value?monthFormat.format(new Date(value+'-01T12:00:00Z')):t('Sans date')
    }))):null;
  if(!months.size&&!isAdmin())return null;
  return make('div',{class:'course-menu'},
    months.size?make('nav',{class:'course-selectors','aria-label':t('Liste des cours')},period,courseList):null,
    isAdmin()?make('div',{class:'tools course-menu-actions'},
      button(t('Nouveau cours'),()=>openNew()),
      button(t('Nouvelle playlist'),newPlaylist)):null);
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
  const players=renderPlayer('students',c.players.students,false,c.id);
  return [header,tour?renderTourDiagram(c):null,players,renderResources(c.resources),
    c.note?make('section',{class:'paper section-gap',...(tour?{id:'tour-course-notes'}:{})},title(t('Notes du cours')),make('p',{class:'session-note',text:c.note})):null,
    tour?make('div',{id:'tour-show'},renderPlayer('show',c.players.show)):renderComments(c),
    tour?null:renderPlayer('show',c.players.show),renderMusicDownload(c)];
}
function renderMusicDownload(c) {
  const caption=t('Télécharger les musiques (ZIP)');
  if(tour)return make('footer',{class:'paper section-gap course-download'},wrap(
    make('button',{type:'button',class:'primary',text:caption,disabled:true}),
    make('span',{class:'quiet',text:t('Disponible dans les cours avec un code d’accès.')})));
  const tracks=audioDownloadList([...c.players.students,...c.players.show],state.assets,t('Morceau'));
  if(!tracks.length)return null;
  const progress=make('span',{class:'quiet',role:'status'});
  const cancel=button(t('Annuler'),()=>courseZipRequest?.abort(),{hidden:true});
  const ready=make('a',{class:'button primary',text:caption,hidden:true});
  const prepare=button(caption,async()=>{
    if(courseZipRequest)return;
    const controller=new AbortController(), client=api;
    courseZipRequest=controller;
    prepare.disabled=true;
    cancel.hidden=false;
    try{
      const archive=await buildAudioZip(tracks,(id,signal)=>client.asset(id,signal),{
        signal:controller.signal,
        onFile:(current,total)=>{progress.textContent=t('Préparation du ZIP…')+' '+current+'/'+total;}
      });
      if(courseZipRequest!==controller)return;
      ready.href=objectURL(archive,pageURLs);
      ready.download=downloadStem(c.title,t('Musiques du cours'))+'.zip';
      prepare.hidden=true;
      ready.hidden=false;
      ready.click();
      progress.textContent=t('ZIP prêt.');
      ready.focus({preventScroll:true});
    }catch(error){
      if(controller.signal.aborted){
        progress.textContent='';
      }else{
        progress.textContent=error instanceof RangeError?t('Ce cours dépasse la taille maximale d’un ZIP.'):t('Le ZIP n’a pas pu être créé. Réessaie.');
        if(error?.status===401)handle(error);
      }
    }finally{
      if(courseZipRequest===controller)courseZipRequest=null;
      cancel.hidden=true;
      prepare.disabled=false;
    }
  },{class:'primary'});
  return make('footer',{class:'paper section-gap course-download'},wrap(prepare,ready,cancel,progress));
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
  const loop=u.loopPreview===undefined?visiblePracticeLoop(u.entry,isAdmin()):u.loopPreview;
  u.loopBand.hidden=!loop;
  if(loop){
    u.loopBand.style.left=100*loop[0]/duration+'%';
    u.loopBand.style.width=100*(loop[1]-loop[0])/duration+'%';
  }
  const start=u.entry.start??0, end=u.entry.end??duration;
  if(start>0||end<duration){
    ctx.fillStyle='#d0e0f1';
    ctx.fillRect(w*start/duration,0,w*(end-start)/duration,h);
  }
  if(u.options.view!=='wave'&&u.history){
    paintPitch(ctx,u,w,h);
    paintMarks(ctx,u,w,h,duration);
    return;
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
  paintMarks(ctx,u,w,h,duration);
}
function paintMarks(ctx,u,w,h,duration) {
  const {slots,remaining}=trackBarSlots(practiceMarkers(u));
  for(const mark of remaining){
    ctx.fillStyle='#A8262F';
    ctx.fillRect(Math.min(w-2,w*mark.at/duration),0,2,h);
  }
  slots.forEach((mark,i)=>{
    if(!mark)return;
    ctx.fillStyle=markColors[i];
    ctx.fillRect(Math.min(w-2,w*mark.at/duration),0,2,h);
  });
}
function paintPitch(ctx,u,w,h) {
  const {heat,notes,frames,bands,firstMidi}=u.history;
  const step=w/frames, bandHeight=h/bands;
  ctx.fillStyle='#e0eaf5';
  ctx.fillRect(0,0,w,h);
  if(u.options.view==='heat'){
    for(let x=0;x<frames;x++){
      for(let band=0;band<bands;band++){
        const value=heat[x*bands+band]/255;
        if(value<.16)continue;
        ctx.fillStyle=value>.65?`rgba(168,38,47,${value})`:`rgba(38,52,79,${value})`;
        ctx.fillRect(x*step,h-(band+1)*bandHeight,Math.max(1,step+.25),Math.max(1,bandHeight+.25));
      }
    }
    return;
  }
  ctx.fillStyle='#8DBBE3';
  for(let midi=36;midi<firstMidi+bands;midi+=12)ctx.fillRect(0,h-(midi-firstMidi)*bandHeight,w,1);
  ctx.fillStyle='#A8262F';
  notes.forEach((note,i)=>{
    if(note>=firstMidi&&note<firstMidi+bands)ctx.fillRect(i*step,h-(note-firstMidi)*bandHeight,Math.max(2,step+.25),2);
  });
}
function updateCursor(u,timePosition) {
  if(!u)return;
  const duration=trackDuration(u.entry)||1;
  u.line.style.left=Math.min(99.9,100*timePosition/duration)+'%';
  u.canvas.setAttribute('aria-valuenow',String(Math.round(timePosition*100)/100));
  const time=clock(timePosition)+' / '+clock(duration);
  if(u.time.textContent!==time)u.time.textContent=time;
  u.position=timePosition;
  updateNote(u,timePosition);
}
function updateNote(u, at) {
  if(!u.note)return;
  u.note.hidden=u.options.view!=='notes';
  if(u.note.hidden)return;
  const notes=u.history?.notes;
  const index=Math.floor(at/Math.max(.01,trackDuration(u.entry))*(notes?.length??0));
  const midi=notes?.[Math.max(0,Math.min(notes.length-1,index))];
  const names=currentLanguage()==='en'?
    ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']:
    ['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
  const result=midi?names[midi%12]+(Math.floor(midi/12)-1):'–';
  if(u.note.textContent!==result)u.note.textContent=result;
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
  for(const [key,{output,pause,jumps}] of statusFields){
    const text=event.player===key?event.message:event.player?'':event.message||'';
    if(output.textContent!==text)output.textContent=text;
    output.dataset.count=String(Boolean(event.countdown&&event.player===key));
    updatePauseButton(pause,event.player===key&&desk.transportReady);
    for(const jump of jumps??[]){
      const active=event.player===key&&(event.entryId===jump.dataset.track||event.active?.some(row=>row.id===jump.dataset.track));
      if(active)jump.setAttribute('aria-current','true');
      else jump.removeAttribute('aria-current');
    }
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
    const selectedTrack=u.key===event.player&&(isCurrent||u.entry.id===event.entryId);
    updatePauseButton(u.pause,selectedTrack&&desk.transportReady);
    const playing=selectedTrack&&!desk.paused;
    u.start.classList.toggle('active-play',playing);
    const caption=t(playing?'Repartir du début':'Lire');
    if(u.start.textContent!==caption)u.start.textContent=caption;
    u.card.classList.toggle('playing',playing);
    if(isCurrent){
      if(!u.wasPlaying)void loadTempo(u);
      if(!u.wasPlaying&&!waveforms.has(u.entry.asset)&&!state.assets[u.entry.asset]?.peaks)void waveFor(u.entry).catch(()=>{});
      if(event.ended)cursors.set(u.entry.id,now);
      if(!u.pendingSeek)updateCursor(u,now);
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

function previewTransition(key,list,index) {
  const rows=trimPlanForPreview(planSequence(list,track=>state.assets[track]?.duration||0),index);
  desk.play(key,[],{rows});
}
function renderPlayer(key,list,editing=false,classId=null) {
  const output=make('p',{class:'play-status',role:'status'});
  const pause=isAdmin()?pauseButton(key):null;
  statusFields.set(key,{output,pause});
  const head=make('div',{class:'player-header'},make('div',{class:'header-row'},title(labels[key]),
    make('span',{class:'quiet',text:list.length+(list.length===1?t(' morceau'):t(' morceaux'))})),
    key==='students'&&!editing?subscriptionNotice(classId):null,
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
  const tracks=list.map((entry,i)=>renderTrack(key,list,entry,i,editing));
  const jumps=tracks.map((track,i)=>button(String(i+1),()=>{
    track.scrollIntoView({block:'start'});
    track.focus({preventScroll:true});
  },{'aria-label':String(i+1)+' · '+itemTitle(list[i]),
    title:itemTitle(list[i]),dataset:{track:list[i].id}}));
  statusFields.get(key).jumps=jumps;
  return make('section',{class:'player','aria-label':labels[key]},head,
    tracks.length?make('div',{class:'player-body'},
      make('div',{class:'player-tracks'},tracks),
      make('nav',{class:'track-rail','aria-label':t('Accès aux pistes')},jumps)):
      quiet(t('Aucun morceau dans ce lecteur.')));
}
const barName=index=>t('Barre ')+(index+1);

function optionsFor(item) {
  if(!practiceOptions.has(item.id)){
    let marks=[];
    if(!isAdmin()&&!demo&&!tour){
      try{
        marks=JSON.parse(localStorage.getItem('che-practice-'+item.id)||'[]')
          .filter(mark=>/^bar-[1-8]-/.test(mark?.id)&&Number.isFinite(mark.at)&&mark.at>=0)
          .slice(0,8);
      }catch{}
    }
    practiceOptions.set(item.id,{marks,mode:'',view:'wave',rate:1,db:0,click:false});
  }
  return practiceOptions.get(item.id);
}
function practiceMarkers(u) {
  if(isAdmin())return u.entry.markers;
  const {slots}=trackBarSlots(u.entry.markers);
  return [...u.entry.markers,...u.options.marks.filter(mark=>!slots[Number(mark.id[4])-1])];
}

function startPractice(u, at, {fromMark=false, count=false, seek=false}={}) {
  const {key,entry,options}=u, duration=trackDuration(entry);
  if(!duration)return;
  at=Math.max(0,Math.min(duration-.05,at));
  u.pendingSeek=false;
  const current=seek&&desk.player===key&&desk.trackId===entry.id ? desk.practice : null;
  const range=current&&at>=current.start&&at<current.end ?
    {start:current.start,end:current.end,loop:current.loop,offset:at} :
    practiceRange(entry,duration,at,practiceMarkers(u),fromMark?options.mode:'',!fromMark&&!seek&&Boolean(visiblePracticeLoop(entry,isAdmin())));
  cursors.set(entry.id,range.offset??range.start);
  updateCursor(u,cursorOf(entry));
  void desk.playPractice(key,entry,range,{...playerSettings(key,count),rate:options.rate,db:options.db,
    click:options.click?tempoOf(u):null});
  void loadTempo(u);
}

function refreshBar(u,index) {
  const mark=trackBarSlots(practiceMarkers(u)).slots[index], control=u.barButtons[index];
  control.replaceChildren(document.createTextNode(String(index+1)),make('small',{text:mark?clock(mark.at):'–'}));
  control.title=(mark?.label||barName(index))+(mark?' · '+clock(mark.at)+(mark.note?' · '+mark.note:''):' · '+t('Poser'));
  control.setAttribute('aria-label',control.title);
  control.dataset.set=String(Boolean(mark));
}

function useBar(u,index) {
  const existing=trackBarSlots(practiceMarkers(u)).slots[index];
  if(existing){
    if(existing.note)notify(existing.note);
    startPractice(u,existing.at,{fromMark:true});
    return;
  }
  const at=Math.max(0,Math.min(trackDuration(u.entry)-.05,currentPosition(u.key,u.entry)));
  if(practiceMarkers(u).some(mark=>Math.abs(mark.at-at)<.02))return notify(t('Il y a déjà un repère à cet endroit.'));
  const mark={id:'bar-'+(index+1)+'-'+uid(),at,label:'',note:''};
  if(isAdmin()){
    if(!draft){
      draft=structuredClone(course());
      const target=draft.players[u.key].find(entry=>entry.id===u.entry.id);
      if(!target)return;
      target.markers.push(mark);
      render();
      u=controls.get(u.entry.id);
    }else{
      u.entry.markers.push(mark);
      u.refreshMarkEditor?.();
    }
    notify(t('Pour partager ce repère, ouvre les repères et clique sur Appliquer.'));
  }else{
    u.options.marks.push(mark);
    if(!tour&&!demo){
      try{localStorage.setItem('che-practice-'+u.entry.id,JSON.stringify(u.options.marks));}catch{}
    }
  }
  refreshBar(u,index);
  paint(u);
  u.barButtons[index].focus({preventScroll:true});
  startPractice(u,mark.at,{fromMark:true});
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
  const loopBand=make('div',{class:'loop-band',hidden:true,'aria-hidden':'true'});
  const card=make('article',{class:'track',tabIndex:-1});
  const progress=make('p',{class:'track-progress',role:'status'});
  const teacher=isAdmin();
  const options=optionsFor(item);
  let u;
  const pause=button(t('Pause'),()=>{
    if(u.pendingSeek){
      u.pendingSeek=false;
      startPractice(u,cursorOf(item),{seek:true});
    }else void desk.togglePause(key);
  },{disabled:true,class:'practice-pause'});
  const start=button(t('Lire'),()=>{
    const playing=desk.player===key&&!desk.paused&&(desk.trackId===item.id||u.wasPlaying);
    u.pendingSeek=false;
    const position=playing ? item.start??0 : cursorOf(item);
    startPractice(u,position>=duration-.05?item.start??0:position,{count:!playing,seek:!playing&&u.manualCursor});
    u.manualCursor=false;
  },{class:'primary',disabled:!duration});
  const note=make('output',{class:'practice-note',hidden:true,'aria-label':t('Notes estimées')});
  u={canvas,time,line,loopBand,card,progress,entry:item,key,courseId:course()?.id, id:item.id,pause,start,options,note,barButtons:[],wasPlaying:false};
  controls.set(item.id,u);
  const setCursor=value=>{
    const at=Math.max(0,Math.min(duration,value));
    cursors.set(item.id,at);
    u.manualCursor=true;
    updateCursor(u,at);
    if(desk.player===key&&(desk.trackId===item.id||u.wasPlaying)){
      if(desk.paused)u.pendingSeek=true;
      else startPractice(u,at,{seek:true});
    }
  };
  u.seek=setCursor;
  canvas.addEventListener('click',event=>{
    const box=canvas.getBoundingClientRect();
    setCursor((event.clientX-box.left)*duration/box.width);
  });
  canvas.addEventListener('pointermove',event=>{
    if(options.view!=='notes'||!u.history)return;
    const box=canvas.getBoundingClientRect();
    updateNote(u,(event.clientX-box.left)*duration/box.width);
  });
  canvas.addEventListener('pointerleave',()=>updateNote(u,u.position??0));
  canvas.addEventListener('keydown',event=>{
    const values={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,Home:-duration,End:duration};
    if(Object.hasOwn(values,event.key)){
      event.preventDefault();
      setCursor((u.position??cursorOf(item))+values[event.key]);
    }
  });
  updateCursor(u,cursorOf(item));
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
  const {remaining}=trackBarSlots(markers);
  u.barButtons=markColors.map((color,index)=>{
    const control=button('',()=>useBar(u,index),{class:'mark practice-mark',disabled:!duration});
    control.style.setProperty('--mark-color',color);
    return control;
  });
  u.barButtons.forEach((_,index)=>refreshBar(u,index));
  const markerLine=remaining.length?wrap(remaining.map(mark=>button(
    mark.label||clock(mark.at),()=>startPractice(u,mark.at,{fromMark:true}),
    {class:'mark',title:mark.note||mark.label||clock(mark.at)}))):null;
  const modeControls={};
  const modeDetail=(mode,short,caption)=>{
    const field=make('input',{type:'checkbox',checked:options.mode===mode,onchange:event=>{
      options.mode=event.target.checked?mode:'';
      for(const [name,control] of Object.entries(modeControls)){
        control.field.checked=name===options.mode;
        control.disclosure.dataset.selected=String(control.field.checked);
      }
    }});
    const disclosure=make('details',{class:'practice-mode',dataset:{selected:String(field.checked)}},
      make('summary',{text:short,title:caption}),make('label',{class:'check'},field,caption));
    modeControls[mode]={field,disclosure};
    return disclosure;
  };
  const modes=make('div',{class:'practice-modes'},
    modeDetail('finish',t('FIN'),t('Arrêter au repère suivant')),
    modeDetail('loop',t('BOUC'),t('Répéter jusqu’au repère suivant')));
  u.bpmButton=button('BPM',async()=>{
    options.click=!options.click;
    const requested=options.click;
    updateTempoButton(u);
    if(!requested){
      desk.updatePractice(key,item.id,{click:null});
      return;
    }
    // Unlock sound within the tap even if tempo analysis is still running.
    if(desk.player!==key||desk.trackId!==item.id){
      const at=currentPosition(key,item);
      startPractice(u,at>=duration-.05?(item.start??0):at);
    }
    await loadTempo(u);
    if(!options.click)return;
    if(!tempoOf(u)){
      options.click=false;
      updateTempoButton(u);
      notify(t('Tempo indéterminé.'));
    }
    desk.updatePractice(key,item.id,{click:options.click?tempoOf(u):null});
  },{class:'practice-bpm','aria-pressed':String(options.click),disabled:!duration});
  updateTempoButton(u);
  const view=make('select',{'aria-label':t('Vue du signal audio'),class:'practice-view',
    onchange:async event=>{
      options.view=event.target.value;
      updateNote(u,u.position??0);
      paint(u);
      if(options.view!=='wave'){
        view.disabled=true;
        progress.textContent=t('Analyse des hauteurs…');
        try{
          u.history=await analysisFor(item,true);
          updateNote(u,u.position??0);
          paint(u);
        }catch(error){handle(error);}
        finally{
          if(progress.textContent===t('Analyse des hauteurs…'))progress.textContent='';
          view.disabled=false;
        }
      }else if(!state.assets[item.asset]?.peaks)void waveFor(item).catch(handle);
    }},
    [['wave','Onde'],['heat','Spectrogramme'],['notes','Notes estimées']].map(([value,caption])=>
      make('option',{value,text:t(caption),selected:options.view===value})));
  if(options.view!=='wave')void analysisFor(item,true).then(history=>{u.history=history;updateNote(u,u.position??0);paint(u);},()=>{});
  const sliders=make('div',{class:'practice-sliders'},
    practiceSlider(u,'rate',t('Vitesse'),.5,1,.05,value=>Math.round(value*100)+' %'),
    practiceSlider(u,'db',t('Volume'),-36,6,1,value=>(value>0?'+':'')+value+' dB'));
  const loops=teacher?make('details',{class:'teacher-loop'},make('summary',{text:t('Boucle entre deux points')}),
    loopEditor(u)):null;
  const tempoEditor=teacher?make('details',{class:'teacher-tempo'},make('summary',{text:t('Corriger le BPM')}),editTempo(u)):null;
  const resourceButtons=make('div',{class:'tools track-resources',role:'group','aria-label':t('Ressources de ')+itemTitle(item)},
    button(t('Carte de France'),()=>place(item,u),{'aria-haspopup':'dialog'}),
    labanButton(u),
    Object.entries(trackResourceGroups)
      .filter(([kind])=>teacher||kind!=='link'||item.resources.some(resource=>resource.kind==='link'))
      .map(([kind,{label}])=>button(label,()=>trackResources(item,kind,u),{'aria-haspopup':'dialog'})));
  const diagramCheck=check(t('Diagramme synchronisé'),false,enabled=>setKineticDiagram(u,enabled));
  u.diagramToggle=diagramCheck.querySelector('input');
  if(teacher||lyricsOf(item).length||builtInLyrics(item).length){
    const lyrics=button(t('Paroles'),()=>openLyrics(u,lyrics));
    resourceButtons.append(lyrics);
  }
  resourceButtons.append(diagramCheck);
  card.append(...[rowTitle,make('div',{class:'plot practice-plot'},canvas,loopBand,line),
    make('div',{class:'tools practice-transport'},start,pause,time,u.bpmButton,view,note),
    make('div',{class:'practice-marks'},u.barButtons),modes,sliders,
    progress,markerLine,loops,tempoEditor,item.details?make('p',{class:'session-note note',text:item.details}):null,
    resourceButtons,
    editing?trackEditor(key,list,item,index,setCursor):null].flat(Infinity).filter(Boolean));
  return card;
}



const labanDances=[
 ['Branle double','7d2ae31c-c135-49b5-974b-594b22a4aa6a'],
 ['Branle simple','f064bdb3-c5d0-49fa-bcfb-744dc58bd6c5'],
 ['Branle du Haut-Barrois','8b1ef20a-b298-4bd6-85ee-edb2e04e48aa'],
 ['Branle gai','888d0ab1-2f1b-4012-a444-8c62667a3955'],
 ['Branle ornements','45d2f2a1-1cdc-4425-9eef-a51d0d73ca88']
];
const labanComparer='https://atelier-choregraphie.vercel.app/laban-comparer.html';
const labanStorageKey='che-laban-window-v1';
const labanMinSize=260;
let labanSession=null;

function closeLabanWindow(restoreFocus=false){
  const session=labanSession;
  labanSession=null;
  session?.dispose(restoreFocus);
}

function labanButton(track){
  const item=track.entry;
  const name=[item.title,state.assets[item.asset]?.name].filter(Boolean).join(' ')
    .normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const match=/haut[\s-]*barrois/.test(name)?2:/\bgai\b/.test(name)?3:
    /ornement/.test(name)&&!/double|simple/.test(name)?4:/\bdouble\b/.test(name)?0:/\bsimple\b/.test(name)?1:-1;
  if(match<0&&!/orchesographie|archeozographie|bran(?:s)?le.*(?:chevaux|avignon)/.test(name))return null;
  const danceId=labanDances[Math.max(0,match)][1];
  const control=button('Laban',()=>openLabanWindow(track,control,danceId,true),{'aria-haspopup':'dialog'});
  track.openLaban=id=>openLabanWindow(track,control,id);
  return control;
}

function openLabanWindow(track,control,danceId,focus=false){
  closeLabanWindow();
  const lang=currentLanguage();
  const labels={
    fr:{partition:'Comparateur Laban',opacity:'Opacité',close:'Fermer Laban',move:'Déplacer',resize:'Redimensionner'},
    es:{partition:'Comparador Laban',opacity:'Opacidad',close:'Cerrar Laban',move:'Mover',resize:'Cambiar tamaño'},
    en:{partition:'Laban comparison',opacity:'Opacity',close:'Close Laban',move:'Move',resize:'Resize'}
  }[lang];
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(labanStorageKey)||'{}')??{};}catch{}
  const value=(key,fallback)=>Number.isFinite(saved[key])?saved[key]:fallback;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  let x=value('x',20),y=value('y',40),w=value('w',480),h=value('h',560);
  let opacity=clamp(value('opacity',100),20,100);
  const panel=make('section',{class:'laban-panel',role:'dialog','aria-label':labels.partition});
  const apply=()=>Object.assign(panel.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',opacity:String(opacity/100)});
  const fit=()=>{
    w=clamp(w,labanMinSize,innerWidth);
    h=clamp(h,labanMinSize,innerHeight);
    x=clamp(x,0,innerWidth-w);
    y=clamp(y,0,innerHeight-h);
    apply();
  };
  const save=()=>{
    try{localStorage.setItem(labanStorageKey,JSON.stringify({x,y,w,h,opacity}));}catch{}
  };
  const range=make('input',{type:'range',min:20,max:100,value:opacity,title:labels.opacity,'aria-label':labels.opacity});
  range.addEventListener('input',()=>{
    opacity=Number(range.value);
    apply();
    save();
  });
  const close=button('×',()=>closeLabanWindow(true),{'aria-label':labels.close});
  const bar=make('div',{class:'laban-bar'},range,close);
  const url=new URL(labanComparer);
  url.search=new URLSearchParams({lang,sel:danceId});
  const frame=make('iframe',{class:'laban-frame',title:labels.partition,allow:'autoplay',src:url.href});
  panel.append(make('div',{class:'laban-surface'},bar,frame));
  panel.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      event.preventDefault();
      closeLabanWindow(true);
    }
  });

  window.addEventListener('resize',fit);
  labanSession={id:track.id,key:track.key,danceId,dispose(restoreFocus){
    window.removeEventListener('resize',fit);
    panel.remove();
    if(restoreFocus)control.focus({preventScroll:true});
  }};

  function drag(handle,edge=''){
    handle.addEventListener('pointerdown',event=>{
      if(!event.isPrimary||event.button!==0||(!edge&&event.target.closest('input,select,button')))return;
      event.preventDefault();
      const {pointerId,clientX,clientY}=event;
      const left=x,top=y,right=x+w,bottom=y+h;
      handle.setPointerCapture(pointerId);
      const move=event=>{
        if(event.pointerId!==pointerId)return;
        const dx=event.clientX-clientX,dy=event.clientY-clientY;
        if(!edge){
          x=clamp(left+dx,0,innerWidth-w);
          y=clamp(top+dy,0,innerHeight-h);
        }else{
          if(edge.includes('n')){y=clamp(top+dy,0,bottom-labanMinSize);h=bottom-y;}
          if(edge.includes('s'))h=clamp(bottom+dy-top,labanMinSize,innerHeight-top);
          if(edge.includes('w')){x=clamp(left+dx,0,right-labanMinSize);w=right-x;}
          if(edge.includes('e'))w=clamp(right+dx-left,labanMinSize,innerWidth-left);
        }
        apply();
      };
      const end=()=>{
        handle.removeEventListener('pointermove',move);
        save();
      };
      handle.addEventListener('pointermove',move);
      handle.addEventListener('lostpointercapture',end,{once:true});
    });
  }
  drag(bar);
  for(const edge of ['n','s','e','w','ne','nw','se','sw']){
    const handle=make('div',{class:'laban-grip',dataset:{edge},title:labels.resize,'aria-hidden':'true'});
    panel.append(handle);
    drag(handle,edge);
  }
  // The move target beside each resize corner keeps both gestures available on touchscreens.
  for(const corner of ['ne','nw','se','sw']){
    const handle=make('div',{class:'laban-move-grip',dataset:{corner},title:labels.move,text:'✥','aria-hidden':'true'});
    panel.append(handle);
    drag(handle);
  }
  fit();
  document.body.append(panel);
  if(focus)close.focus({preventScroll:true});
}

function setKineticDiagram(track,enabled,resource) {
  if(!track.card.isConnected)return;
  if(enabled)void syncKineticDiagram(track,resource);
  else if(kineticSession?.track===track)closeKineticDiagram();
}

function closeKineticDiagram() {
  const session=kineticSession;
  if(!session)return;
  if(session.panel)session.panel.destroy();
  else{
    kineticSession=null;
    session.controller.abort();
    session.track.diagramToggle.checked=false;
  }
}

function trackTransport(track) {
  const active=()=>desk.player===track.key&&(desk.trackId===track.id||track.wasPlaying);
  return {
    state(){
      if(!track.card.isConnected)return null;
      const playing=active()&&!desk.paused;
      const time=track.pendingSeek?cursorOf(track.entry):desk.position(track.key,track.id)??track.position??cursorOf(track.entry);
      return {playing,time,rate:track.options?.rate||1,disabled:active()?track.pause.disabled:track.start.disabled};
    },
    toggle(){
      if(active()&&!track.pause.disabled)track.pause.click();
      else if(!active())track.start.click();
    },
    seek(time){track.seek(time);}
  };
}

function openLyrics(track,control) {
  lyricsSession?.destroy();
  const {entry}=track;
  let words=(isAdmin()&&lyricsDrafts.get(entry.id))||lyricsOf(entry);
  if(!words.length)words=builtInLyrics(entry);
  const noel=course()?.date===noelDate,name=[entry.title,state.assets[entry.asset]?.name].filter(Boolean).join(' ');
  const encore=words=>noel?noelEncore(name,trackDuration(entry),words):words;
  const singing=noel?noelSinging(name,trackDuration(entry)):null;
  words=encore(words);
  lyricsSession=openLyricsPanel({
    words,
    transport:trackTransport(track),make,button,t,clock,title:itemTitle(entry),
    save:isAdmin()?async(words,report)=>{
      let rows;
      try{rows=words.length?toResources('lyrics',packWords(words),uid):[];}
      catch(error){report(t(error.message));return false;}
      const saved=await applyCoursePart(track,resourceKindFields('lyrics'),rows,report);
      if(saved)lyricsDrafts.delete(entry.id);
      return saved;
    }:null,
    prepare:singing&&(text=>{
      const words=singing(text);
      return words&&encore(words);
    }),
    onChange:words=>lyricsDrafts.set(entry.id,words),
    onClose(restoreFocus){
      lyricsSession=null;
      if(restoreFocus&&control.isConnected)control.focus({preventScroll:true});
    }
  });
}

/* Horloge propre à un diagramme qui n'est pas calé sur la musique du morceau. */
function freeTransport(track,duration=Infinity) {
  let from=0,since=0,playing=false;
  const time=()=>Math.min(duration,from+(playing?(performance.now()-since)/1000:0));
  const start=()=>{since=performance.now();};
  return {
    state(){
      if(!track.card.isConnected)return null;
      if(playing&&time()>=duration){from=duration;playing=false;}
      return {playing,time:time(),rate:1,disabled:false};
    },
    toggle(){from=time()>=duration?0:time();playing=!playing;start();},
    seek(next){from=Math.max(0,Math.min(duration,next));start();}
  };
}

async function syncKineticDiagram(track,selectedResource) {
  closeKineticDiagram();
  track.diagramToggle.checked=true;
  const source=selectedResource??track.entry.resources.find(item=>canSyncDiagram(item,state.assets))??builtInDiagrams(track.entry)[0];
  if(!source){
    track.diagramToggle.checked=false;
    trackResources(track.entry,'diagram',track,t('Joins le fichier JSON du diagramme pour le synchroniser.'));
    return;
  }
  const controller=new AbortController(),client=api;
  const session={track,controller};
  kineticSession=session;
  try{
    const practice=track.entry.practice??{};
    const cues=cuesOf(track.entry);
    const diagram=source.dance?.page?noelPage(source.dance,t):source.dance?noelDiagram(source.dance,{cues,bpm:cues.length?practice.bpm:0,
      end:trackDuration(track.entry),name:[track.entry.title,state.assets[track.entry.asset]?.name].filter(Boolean).join(' ')},t):
      await loadDiagram(source,(id,signal)=>client.asset(id,signal),controller.signal);
    if(kineticSession!==session||!track.card.isConnected)return;
    session.panel=openKineticPanel({diagram,make,button,t,clock,title:source.title||diagram.name,trackTitle:itemTitle(track.entry),
      transport:trackTransport(track),
      free:source.dance?{transport:freeTransport(track,source.dance.duration),
        active:()=>!noelFollows(source.dance,trackDuration(track.entry),diagram)}:null,
      saveCues:source.dance&&!source.dance.page&&isAdmin()?(cues,report)=>applyCoursePart(track,resourceKindFields('cues'),
        cues.length?toResources('cues',packCues(cues),uid):[],report):null,
      onClose(restoreFocus){
        if(kineticSession!==session)return;
        kineticSession=null;
        track.diagramToggle.checked=false;
        if(restoreFocus)track.diagramToggle.focus({preventScroll:true});
      }});
  }catch(error){
    if(kineticSession!==session)return;
    closeKineticDiagram();
    notify(t(error?.message||'Le diagramme n’a pas pu être chargé.'));
  }
}

function practiceSlider(u,key,caption,min,max,step,format) {
  const value=make('output',{text:format(u.options[key])});
  const field=make('input',{type:'range',min,max,step,value:u.options[key],
    'aria-label':caption,'aria-valuetext':value.textContent,oninput:event=>{
      u.options[key]=Number(event.target.value);
      value.textContent=format(u.options[key]);
      field.setAttribute('aria-valuetext',value.textContent);
      desk.updatePractice(u.key,u.entry.id,{[key]:u.options[key]});
    }});
  return make('label',{class:'practice-slider'},make('span',{},caption,value),field);
}

function analysisFor(item,history) {
  const key=item.asset+(history?':pitch':':tempo');
  if(analysis.has(key))return analysis.get(key);
  const task=desk.buffer(item.asset).then(buffer=>new Promise((resolve,reject)=>{
    const stride=Math.max(1,Math.floor(buffer.sampleRate/10500)), rate=buffer.sampleRate/stride;
    const length=Math.floor((history?buffer.length:Math.min(buffer.length,buffer.sampleRate*120))/stride);
    const samples=new Float32Array(length);
    const channels=Array.from({length:Math.min(2,buffer.numberOfChannels)},(_,i)=>buffer.getChannelData(i));
    for(let i=0;i<length;i++){
      let sum=0;
      for(const channel of channels)for(let j=0;j<stride;j++)sum+=channel[i*stride+j];
      samples[i]=sum/(stride*channels.length);
    }
    const worker=new Worker(new URL('./audio-analysis.js?v=compact1',import.meta.url),{type:'module'});
    worker.onmessage=event=>{worker.terminate();resolve(event.data);};
    worker.onerror=()=>{worker.terminate();reject(new Error(t('Analyse audio indisponible.')));};
    worker.postMessage({samples,rate,history},[samples.buffer]);
  })).catch(error=>{analysis.delete(key);throw error;});
  analysis.set(key,task);
  if(analysis.size>20)analysis.delete(analysis.keys().next().value);
  return task;
}

function tempoOf(u) {
  const {bpm,phase}=u.entry.practice??{};
  const value=bpm??u.tempo?.bpm;
  return value ? {bpm:value,phase:phase??u.tempo?.phase??0} : null;
}
function updateTempoButton(u){
  const tempo=tempoOf(u);
  u.bpmButton.textContent=tempo?Math.round(tempo.bpm*10)/10+' BPM':'BPM';
  u.bpmButton.setAttribute('aria-pressed',String(u.options.click));
  u.bpmButton.title=t('Écouter la pulsation');
}
async function loadTempo(u){
  try{
    const {tempo}=await analysisFor(u.entry,false);
    for(const target of controls.values()){
      if(target.entry.asset!==u.entry.asset)continue;
      target.tempo=tempo;
      updateTempoButton(target);
      if(target.options.click)desk.updatePractice(target.key,target.entry.id,{click:tempoOf(target)});
    }
  }catch{}
}

async function savePracticeSettings(u,values) {
  if(!await applyCoursePart(u,practiceFields(...Object.keys(values)),values))return false;
  updateTempoButton(u);
  desk.updatePractice(u.key,u.entry.id,{click:u.options.click?tempoOf(u):null});
  paint(u);
  return true;
}

function editTempo(u) {
  const settings=u.entry.practice??{};
  const bpm=make('input',{type:'number',min:35,max:240,step:.1,value:settings.bpm??'',
    placeholder:t('Automatique')});
  const phase=make('input',{type:'text',inputMode:'decimal',value:settings.phase==null?'':clock(settings.phase,true),
    placeholder:t('Automatique')});
  return wrap(label('BPM',bpm),label(t('Premier battement'),phase),applyButton(async()=>{
    const value=bpm.valueAsNumber, at=seconds(phase.value);
    if((bpm.value&&!bpm.checkValidity())||(phase.value.trim()&&(at===null||at<0||at>trackDuration(u.entry)))){
      return notify(t('Vérifie le tempo et le premier battement.'));
    }
    await savePracticeSettings(u,{bpm:Number.isFinite(value)?value:null,phase:at});
  }));
}

function loopEditor(u) {
  const {entry}=u, bounds=entry.practice?.loop;
  const {slots,remaining}=trackBarSlots(practiceMarkers(u));
  const markers=[
    ...slots.flatMap((mark,slot)=>mark?[{mark,label:barName(slot)}]:[]),
    ...remaining.map((mark,index)=>({mark,label:t('Repère ')+(index+1)})),
  ];
  const points=['A','B'].map((point,index)=>{
    const caption=t('Temps '+point);
    const field=make('input',{type:'text',inputMode:'decimal',placeholder:'—',
      value:bounds?clock(bounds[index],true):'','aria-label':caption,oninput:preview});
    const name=t(point+' au curseur');
    const capture=button(point,()=>{
      // The transport can still report its old time after seeking while paused.
      field.value=clock(u.position??cursorOf(entry),true);
      preview();
    },{'aria-label':name,title:name});
    const choices=markers.map(({mark,label},option)=>make('option',{
      value:String(option),text:(mark.label||label)+' · '+clock(mark.at)}));
    const pick=choices.length?make('select',{'aria-label':t('Repère pour '+point),onchange:event=>{
      const select=event.target;
      if(select.value==='')return;
      field.value=clock(markers[Number(select.value)].mark.at,true);
      select.value='';
      preview();
    }},make('option',{value:'',text:t('Repère')}),choices):null;
    return {field,node:make('div',{class:'loop-point'},capture,field,pick)};
  });
  const save=make('input',{type:'checkbox',checked:Boolean(bounds)&&entry.practice?.loopShared!==false});

  function readRange() {
    const [start,end]=points.map(({field})=>seconds(field.value));
    const duration=trackDuration(entry);
    if(start===null||end===null||start<0||end>duration+.01||
      Math.min(end,duration)-start+.000001<.1)return null;
    return [start,Math.min(end,duration)];
  }

  function preview() {
    u.loopPreview=readRange();
    paint(u);
  }

  function checkedRange() {
    const range=readRange();
    if(!range)notify(t('Vérifie les deux bornes de la boucle.'));
    return range;
  }

  const clear=applyButton(async()=>{
    if(await savePracticeSettings(u,{loop:null,loopShared:true})){
      for(const {field} of points)field.value='';
      u.loopPreview=undefined;
      paint(u);
      clear.hidden=true;
      save.checked=false;
    }
  },t('Retirer la boucle'));
  clear.hidden=!bounds;
  return make('div',{},make('div',{class:'loop-points'},points.map(({node})=>node)),
    wrap(make('label',{class:'check'},save,t('Partager cette boucle avec les élèves')),
      button(t('Lancer la boucle'),()=>{
        const range=checkedRange();
        if(!range)return;
        const [start,end]=range;
        void desk.playPractice(u.key,entry,{start,end,loop:true},{rate:u.options.rate,db:u.options.db,
          click:u.options.click?tempoOf(u):null});
      }),
      applyButton(async()=>{
        const loop=checkedRange();
        if(loop&&await savePracticeSettings(u,{loop,loopShared:save.checked}))clear.hidden=false;
      }),clear));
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
            const ui=controls.get(item.id);
            if(ui&&slot>=0)refreshBar(ui,slot);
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
  const ui=controls.get(item.id);
  if(ui)ui.refreshMarkEditor=refreshMarks;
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
  const barDetails=details(t('Repères et notes'),sectionMarks,wrap(applyButton(async()=>{
    if(await applyCoursePart(ui,courseFields('markers'),{markers:item.markers})){
      refreshMarks();
      ui.barButtons.forEach((_,slot)=>refreshBar(ui,slot));
      paint(ui);
    }
  })));
  barDetails.classList.add('bar-editor');
  const settings=courseFields('title','origin','start','end','volume','fadeIn','fadeOut','used','details');
  const saveSettings=applyButton(async()=>{
    if(item.end!==null&&item.end<=item.start)return notify(t('La fin du passage doit suivre son début pour « ')+itemTitle(item)+' ».');
    if(await applyCoursePart(ui,settings,settings.read(item))){
      ui.card.querySelector('.track-title h3').textContent=itemTitle(item);
      updateClip();
    }
  });
  if(transition)transition.append(wrap(applyButton(()=>applyCoursePart(ui,courseFields('transition'),{transition:item.transition}))));
  return [details(t('Réglages du morceau'),main,wrap(saveSettings)),barDetails,
    details(t('Vidéos, costumes, livres et liens'),resourcesWithApply(item,ui)),transition];
}
function editAssetField(caption,accept,kind,current,update,report=notify) {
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
    }catch(error){
      if(error?.status===401)handle(error);
      else report(t(error?.message||'Cette action n’a pas pu aboutir.'));
    }
    finally{input.value='';input.disabled=false;}
  };
  return make('div',{},label(caption,input),wrap(display,remove));
}
function resourceEditor(list,fixedKind=null,report=notify) {
  const box=make('div');
  const renderRows=()=>{
    box.replaceChildren(...list.map((r,index)=>{
      if(isHiddenKind(r.kind))return '';
      const inlineTitle=textField(t('Titre'),r.title,value=>r.title=value,{maxLength:160});
      const type=fixedKind?null:label(t('Type'),make('select',{onchange:e=>{
        r.kind=e.target.value;
        r.asset='';
        renderRows();
      }},Object.entries(kinds).map(([key,text])=>make('option',{value:key,text,selected:r.kind===key}))));
      const files={
        pdf:['Joindre un PDF','.pdf'],
        image:['Joindre une image','image/png,image/jpeg,image/webp,image/gif'],
        diagram:['Joindre un diagramme JSON','.json,application/json']
      };
      const fileSpec=files[r.kind];
      return make('div',{class:'resource-row'},
        make('div',{class:'field-grid'},type,inlineTitle,
          textField(t('Lien HTTP ou HTTPS'),r.url,value=>r.url=value,{type:'url',placeholder:'https://',maxLength:r.kind==='diagram'?16000:2000}),
          fileSpec?editAssetField(t(fileSpec[0]),fileSpec[1],r.kind,r.asset,v=>r.asset=v,report):null),
        wrap((r.url||r.asset)?button(t('Voir la ressource'),()=>resourcePopup(r)):null,
          button(t('Retirer la ressource'),()=>{list.splice(index,1);renderRows();})));
    }),make('p',{},button(t('Ajouter une ressource'),()=>{
      list.push({id:uid(),title:'',kind:fixedKind??'video',url:'',asset:''});renderRows();
    })));
  };
  renderRows();
  box.refresh=renderRows;
  return box;
}
function checkedResources(box,list,report=notify) {
  if(box.querySelector('input[type=file]:disabled')){
    report(t('Attends la fin de l’envoi du fichier.'));
    return null;
  }
  if(list.some(r=>r.url.trim()&&!safeLink(r.url.trim()))){
    report(t('Vérifie les liens HTTP ou HTTPS.'));
    return null;
  }
  if(list.some(r=>r.title?.trim()&&!r.url.trim()&&!r.asset)){
    report(t('Ajoute un lien ou joins un fichier à chaque ressource titrée.'));
    return null;
  }
  return list.map(r=>({...r,url:r.url.trim()})).filter(r=>r.url||r.asset);
}

function resourcesWithApply(item,track) {
  const editor=resourceEditor(item.resources);
  return [editor,wrap(applyButton(async()=>{
    const values=checkedResources(editor,item.resources);
    if(values&&await applyCoursePart(track,courseFields('resources'),{resources:values}))editor.refresh();
  }))];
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
    details(t('Ressources du cours'),resourcesWithApply(c,null)),
    details(t('Diaporama des cours en ligne'),slideEditor(c.slides),
      button(t('Prévisualiser le diaporama'),()=>lessonSlides(c)))),
    renderPlayer('students',c.players.students,true),renderPlayer('show',c.players.show,true),renderMusicDownload(c),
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
      repeatTourNarration();
      updateTour();
    });
  }else render(labanSession);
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
  else {updateTour();if(resumeActiveTour())repeatTourNarration();}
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
async function openFreeLink(){
  const feedback=$('#login-feedback');
  feedback.textContent=t('Connexion…');
  try{
    await api.login('student',decodeURIComponent(location.hash.slice('#noel='.length)));
    await refresh();
    const noel=state.courses.find(item=>item.date===noelDate);
    if(noel&&selected!==noel.id){selected=noel.id;render();}
    feedback.textContent='';
  }catch(error){
    api.logout();
    feedback.textContent=t(error.message);
  }
}
if(tour)void enterTour().catch(closeTour);
else if(sharedVisit){
  render();
  tourOffer();
}
else if(window.CHE_COURS){
  refresh().catch(error=>{render();$('#login-feedback').textContent=error.message;});
}
else if(location.hash.startsWith('#noel=')&&!isAdmin()){
  render();
  void openFreeLink();
}
else if(api.identity){
  const view=isAdmin()?readAccessView():null;
  if(view?.courseId)selected=view.courseId;
  refresh().then(()=>{
    if(view&&isAdmin()&&state.accessManagement)manageAccess(view);
  }).catch(()=>logout());
}
else {
  render();
  if(new URLSearchParams(location.search).get('visite')==='fin'){
    openModal(t('La visite est terminée'),make('div',{},quiet(t('Tu peux demander ton code pour accéder aux vrais cours.')),
      wrap(button(t('Demander un accès au carnet'),requestAccess,{class:'primary'}))));
  }
}
