import { t, currentLanguage } from './i18n.js?v=noel5';
import { packCourse, unpackCourse } from './lyrics.js?v=noel5';
export const uid=()=>crypto.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const core={version:1,courses:[],assets:{},comments:{}};
export const defaultSlides=[
  {id:'zoom',title:'Danser ensemble sur Zoom',body:'Les lundis, retrouve les danses traditionnelles françaises avec Che, on danse !',image:'',link:'',linkLabel:''},
  {id:'cours',title:'Apprendre les pas et les figures',body:'Bourrées, gavottes et autres danses de bal. On décompose les pas, puis on les remet en musique.',image:'',link:'',linkLabel:''},
  {id:'ressources',title:'Reprendre à ton rythme',body:'Retrouve les musiques, les partitions et les diagrammes du cours pour retravailler chez toi.',image:'',link:'',linkLabel:''}
];
const newTransition=()=>({overlap:0,outVolume:1,inVolume:1,fadeIn:true,fadeOut:true,effect:''});
export const newEntry=asset=>({id:uid(),asset:asset.id,title:'',used:true,start:0,end:null,volume:1,fadeIn:0,fadeOut:0,origin:'',details:'',markers:[],resources:[],transition:newTransition()});
export const newCourse=()=>({id:uid(),revision:0,date:new Date().toLocaleDateString('sv-SE'),title:'',note:'',flyer:'',resources:[],slides:structuredClone(defaultSlides),players:{students:[],show:[]}});

export function endpoint() {
  const raw=String(window.CHE_API||'').trim();
  return raw ? raw.replace(/\/+$/,'') : '';
}

export function previewMode() {
  return window.CHE_OFFLINE_DEMO===true || new URLSearchParams(location.search).get('demo')==='1';
}

const readSession=key=>{
  try{return JSON.parse(sessionStorage.getItem(key)||'null');}
  catch{return null;}
};
const writeSession=(key,value)=>{try{sessionStorage.setItem(key,JSON.stringify(value));}catch{}};

export class OnlineApi {
  constructor() { this.identity=readSession('che.identity'); }
  async request(path,options={}) {
    const {body,...rest}=options;
    const headers=new Headers(options.headers||{});
    if(this.identity?.token)headers.set('Authorization','Bearer '+this.identity.token);
    let payload=body;
    if(body && !(body instanceof Blob)){
      headers.set('Content-Type','application/json');
      payload=JSON.stringify(body);
    }
    if(!endpoint() && location.hostname.endsWith('.github.io'))throw new Error(t('Le serveur audio doit être configuré avant la connexion.'));
    const response=await fetch(endpoint()+'/api/'+path,{...rest,headers,body:payload,cache:'no-store'});
    if(!response.ok){
      let message=t('Le serveur est indisponible.');
      try {message=(await response.json()).error||message;}catch{}
      const error=new Error(t(message));
      error.status=response.status;
      throw error;
    }
    return path.startsWith('media/')?response.blob():response.json();
  }
  async login(role,code){
    this.identity=await this.request('session',{method:'POST',body:{role,code}});
    writeSession('che.identity',this.identity);
    return this.identity;
  }
  logout(){this.identity=null;writeSession('che.identity',null);}
  async state(){
    const data=await this.request('state');
    return {...data,courses:data.courses.map(unpackCourse)};
  }
  accessCodes(){return this.request('access-codes');}
  subscription(id){return this.request('courses/'+encodeURIComponent(id)+'/subscription');}
  createAccessCode(body){return this.request('access-codes',{method:'POST',body});}
  updateAccessCode(id,changes){return this.request('access-codes/'+encodeURIComponent(id),{method:'PUT',body:changes});}
  revokeAccessCode(id){return this.request('access-codes/'+encodeURIComponent(id),{method:'PUT'});}
  asset(id,signal){return this.request('media/'+encodeURIComponent(id),{signal});}
  async save(course){return unpackCourse(await this.request('courses/'+course.id,{method:'PUT',body:packCourse(course)}));}
  comment(id,data){return this.request('courses/'+id+'/comments',{method:'POST',body:data});}
  upload(file,kind,duration,peaks=''){
    return this.request('assets',{method:'POST',body:file,headers:{
      'X-Filename':encodeURIComponent(file.name),'X-Asset-Kind':kind,'X-Duration':String(duration),'X-Peaks':peaks
    }});
  }
}

/* Version sans internet : un seul cours, rangé dans le dossier avec ses fichiers (voir scripts/build-offline.mjs). */
export class OfflineApi {
  constructor(){this.identity={role:'student'};}
  async login(){return this.identity;}
  logout(){}
  async state(){return {...structuredClone(window.CHE_COURS),role:'student'};}
  asset(id){
    return new Promise((resolve,reject)=>{
      const file=window.CHE_COURS.files[id],script=document.createElement('script');
      const fail=()=>{script.remove();reject(new Error(t('Fichier indisponible.')));};
      if(!file)return fail();
      script.src=file;
      script.onerror=fail;
      script.onload=()=>{
        const [type,text]=window.CHE_FICHIER;
        window.CHE_FICHIER=null;
        script.remove();
        resolve(new Blob([Uint8Array.from(atob(text),letter=>letter.charCodeAt(0))],{type}));
      };
      document.head.append(script);
    });
  }
  async comment(){throw new Error(t('Les commentaires demandent internet.'));}
}

/* Fichiers du dossier sans internet : le site, le cours et ses médias. */
export async function offlineFiles(course,state,fetchAsset,signal) {
  const site=await fetch(new URL('hors-ligne/liste.json',document.baseURI),{signal,cache:'no-cache'});
  if(!site.ok)throw new Error(t('Fichier indisponible.'));
  const list=await site.json(),entries=Object.values(course.players).flat();
  const ids=[...new Set([course.flyer,...course.slides.map(slide=>slide.image),...course.resources.map(item=>item.asset),
    ...entries.flatMap(entry=>[entry.asset,...entry.resources.map(item=>item.asset)])])].filter(id=>state.assets[id]);
  const files=Object.fromEntries(ids.map((id,index)=>[id,'fichiers/'+(index+1)+'.js']));
  const data={courses:[course],assets:Object.fromEntries(ids.map(id=>[id,state.assets[id]])),comments:{},files};
  const encoded=async id=>{
    const blob=await fetchAsset(id,signal);
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
    return new Blob(['window.CHE_FICHIER=['+JSON.stringify(state.assets[id].mime||blob.type)+',"',url.slice(url.indexOf(',')+1),'"];']);
  };
  const folder='Navidad 25 de diciembre/';
  return [
    ...list.map(([from,to])=>({file:folder+to,id:async()=>{
      const response=await fetch(new URL(from,document.baseURI),{signal});
      if(!response.ok)throw new Error(t('Fichier indisponible.'));
      return response.blob();
    }})),
    {file:folder+'cours.js',id:async()=>new Blob(['window.CHE_COURS='+JSON.stringify(data)+';'])},
    ...ids.map(id=>({file:folder+files[id],id:()=>encoded(id)}))];
}

function testSound(pitch,duration) {
  const rate=22050,length=duration*rate,b=new ArrayBuffer(44+length*2),d=new DataView(b);
  const stamp=(start,s)=>[...s].forEach((letter,i)=>d.setUint8(start+i,letter.charCodeAt(0)));
  stamp(0,'RIFF');d.setUint32(4,36+length*2,true);stamp(8,'WAVE');stamp(12,'fmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);
  d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
  stamp(36,'data');d.setUint32(40,length*2,true);
  const melody=[0,2,4,7,4,2,0,-5,0,4,7,9,7,4,2,0];
  for(let i=0;i<length;i++){
    const t=i/rate, n=Math.floor(t/.32), beat=(t%.32), hz=pitch*2**(melody[n%melody.length]/12);
    const p=2*Math.PI*hz*beat;
    const value=(Math.sin(p)+.33*Math.sin(2*p)+.11*Math.sin(3*p))*
      Math.min(beat/.012,1)*Math.exp(-6*beat)*Math.min(1,(duration-t)/.1);
    d.setInt16(44+i*2,Math.round(value*8700),true);
  }
  return new Blob([b],{type:'audio/wav'});
}

function demoSeed() {
  const state=structuredClone(core);
  const dates=[['2026-12-07','Repères et enchaînements'],['2026-11-30','Reprise des pas de base']];
  const assets=[
    {id:'exercice-1',kind:'audio',name:'Exercice sonore · 1.wav',mime:'audio/wav',duration:16},
    {id:'exercice-2',kind:'audio',name:'Exercice sonore · 2.wav',mime:'audio/wav',duration:13}
  ];
  const music=window.CHE_SAMPLE_MP3;
  if(music)assets.unshift({id:'peldrut',kind:'audio',name:'Peldrút · Lo quintal e Lo Peiron.mp3',mime:'audio/mpeg',duration:187.402449,peaks:window.CHE_SAMPLE_PEAKS||''});
  assets.forEach(asset=>state.assets[asset.id]=asset);
  dates.forEach(([date,title],index)=>{
    const course={...newCourse(),id:'demonstration-'+index,date,title,revision:1};
    const [a,b]=assets.slice(-2);
    const sample=newEntry(a);
    sample.title='Exercice sonore 1';
    sample.markers=[{id:'start',at:2,label:'Changement de pas',note:'Exemple de note sur un repère.'},
      {id:'end',at:8,label:'Fin de la figure',note:'Ces deux repères peuvent servir de bornes de boucle.'}];
    const unused={...newEntry(b),title:'Exercice sonore 2',used:false};
    course.players.students=[sample,unused];
    if(music && index===0)course.players.students.unshift({...newEntry(assets[0]),title:'Peldrút · Lo quintal e Lo Peiron'});
    course.players.show=[
      {...structuredClone(sample),id:uid(),end:9,transition:{...newTransition(),overlap:2,effect:'filter',outVolume:.8}},
      {...structuredClone(unused),id:uid(),start:2,end:11}
    ];
    course.note='Séance de démonstration. Les exercices sonores servent à essayer le lecteur.';
    state.courses.push(course);
  });
  return state;
}

const atelierPavane={
  page:'https://atelier-choregraphie.vercel.app/danse.html?d=0a219cbf-209e-4830-8a88-cb23e71a4d07',
  audio:'https://atelier-choregraphie.vercel.app/sons/pavane-musique.mp3',
  title:'Pavane — Belle qui tient ma vie',
  pdf:{
    fr:['Pavane française','Pavane_francaise.pdf'],
    es:['Pavana francesa','Pavana_francesa.pdf'],
    en:['French Pavane','French_Pavane.pdf']
  },
};

export function tourApi(){
  const mediaEndpoint=endpoint()+'/api/tour';
  const catalog=fetch(mediaEndpoint,{cache:'no-store',signal:AbortSignal.timeout(4500)})
    .then(response=>response.ok?response.json():null).catch(()=>null);
  return {
    identity:{role:'student'},
    async state(){
      const manifest=await catalog;
      const assets={...manifest?.assets};
      const examples=[
        ['brunch','Danses du brunch'],
        ['renaissance','Danses de la Renaissance et du Moyen Âge'],
        ['historical','Danses historiques'],
        ['lycee','Danses françaises au Lycée']
      ];
      const courses=examples.map(([group,title])=>{
        const {students=[],show=[]}=manifest?.themes?.[group]??{};
        const course={...newCourse(),id:'tour-'+group,date:'',title:t(title),groups:[group],
          players:{students:students.map(track=>({...track,id:'tour-'+group+'-students-'+track.id})),
            show:(show.length?show:students.slice(0,2))
              .map(track=>({...track,id:'tour-'+group+'-show-'+track.id}))}};
        if(group==='renaissance'){
          const index=course.players.students.findIndex(track=>/pavane/i.test(track.title||assets[track.asset]?.name||''));
          const pavane=index>=0?course.players.students.splice(index,1)[0]:null;
          const language=currentLanguage();
          const [title,file]=Object.hasOwn(atelierPavane.pdf,language)?atelierPavane.pdf[language]:atelierPavane.pdf.es;
          const pdf={id:'tour-pavane-pdf',kind:'pdf',title,
            url:new URL('visite/pdf/'+file,import.meta.url).href};
          if(pavane){
            pavane.resources=[...(pavane.resources??[])];
            if(!pavane.resources.some(resource=>resource.kind==='diagram'))
              pavane.resources.push({id:'tour-pavane-diagram',kind:'diagram',title:atelierPavane.title,url:atelierPavane.page});
            pavane.resources.push(pdf);
            course.players.students.unshift(pavane);
          }else{
            const fallback={id:'tour-pavane-atelier',kind:'audio',name:atelierPavane.title+'.mp3',mime:'audio/mpeg',duration:220};
            assets[fallback.id]=fallback;
            course.players.students.unshift({...newEntry(fallback),id:'tour-pavane',title:atelierPavane.title,
              resources:[{id:'tour-pavane-diagram',kind:'diagram',title:atelierPavane.title,url:atelierPavane.page},pdf]});
          }
        }
        return course;
      });
      return {courses,assets,comments:{}};
    },
    async asset(id,signal){
      const manifest=await catalog;
      const url=id==='tour-pavane-atelier'?atelierPavane.audio:
        Object.hasOwn(manifest?.assets??{},id)?mediaEndpoint+'/media/'+encodeURIComponent(id):null;
      if(url){
        const headers=url.startsWith(mediaEndpoint+'/media/')&&manifest?.accessToken
          ? {Authorization:'Bearer '+manifest.accessToken} : undefined;
        const response=await fetch(url,{signal,headers});
        if(response.ok)return response.blob();
      }
      throw new Error(t('Fichier indisponible.'));
    }
  };
}

function openDemoDatabase() {
  return new Promise((resolve,reject)=>{
    if(!window.indexedDB)return reject(new Error(t('Stockage indisponible')));
    const req=indexedDB.open('che-danse-demo',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('media');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function demoDatabase(op,id,blob) {
  const db=await openDemoDatabase();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('media',op==='get'?'readonly':'readwrite');
      const request=op==='get'?tx.objectStore('media').get(id):tx.objectStore('media').put(blob,id);
      tx.oncomplete=()=>resolve(request.result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close();}
}
export class DemoApi {
  constructor() {
    this.identity=readSession('che.demo.identity');
    this.files=new Map();
    try{this.data=JSON.parse(localStorage.getItem('che.demo.data'))||demoSeed();}
    catch{this.data=demoSeed();}
    if(window.CHE_SAMPLE_MP3&&!this.data.assets.peldrut){
      const original=demoSeed();
      this.data.assets.peldrut=original.assets.peldrut;
      const course=this.data.courses.find(x=>x.id==='demonstration-0');
      if(course)course.players.students.unshift(original.courses[0].players.students[0]);
    }
  }
  persist(){try{localStorage.setItem('che.demo.data',JSON.stringify(this.data));}catch{}}
  async login(role,code){
    if((role==='admin'?'onlineclases':'danse-essai')!==code)throw new Error(t('Ce code est incorrect.'));
    this.identity={role};
    writeSession('che.demo.identity',this.identity);
    return this.identity;
  }
  logout(){this.identity=null;writeSession('che.demo.identity',null);}
  async state(){return {...structuredClone(this.data),role:this.identity.role};}
  async asset(id) {
    if(id==='exercice-1')return testSound(220,16);
    if(id==='exercice-2')return testSound(294,13);
    if(id==='peldrut'&&window.CHE_SAMPLE_MP3){
      const bytes=Uint8Array.from(atob(window.CHE_SAMPLE_MP3),c=>c.charCodeAt(0));
      return new Blob([bytes],{type:'audio/mpeg'});
    }
    const blob=this.files.get(id)||await demoDatabase('get',id).catch(()=>null);
    if(!blob)throw new Error(t('Ajoute de nouveau le fichier dans la démonstration.'));
    return blob;
  }
  async save(course){
    const saved={...structuredClone(course),revision:(course.revision||0)+1};
    const index=this.data.courses.findIndex(x=>x.id===saved.id);
    if(index<0)this.data.courses.push(saved);
    else this.data.courses[index]=saved;
    this.persist();
    return saved;
  }
  async upload(file,kind,duration,peaks=''){
    const buffer=await file.arrayBuffer();
    const sha=await crypto.subtle?.digest('SHA-256',buffer);
    const id=sha?[...new Uint8Array(sha)].map(x=>x.toString(16).padStart(2,'0')).join(''):file.name+':'+file.size;
    if(this.data.assets[id]&&!this.files.has(id)){
      const stored=await demoDatabase('get',id).catch(()=>null);
      if(stored)this.files.set(id,stored);
    }
    if(!this.files.has(id)){
      this.files.set(id,file);
      await demoDatabase('put',id,file).catch(()=>null);
    }
    const asset=this.data.assets[id]??={id,name:file.name,mime:file.type,kind,size:file.size,duration,peaks};
    this.persist();
    return asset;
  }
  async comment(id,data){
    const item={id:uid(),...data,role:this.identity.role,time:new Date().toISOString()};
    (this.data.comments[id]??=[]).push(item);
    this.persist();
    return item;
  }
}
