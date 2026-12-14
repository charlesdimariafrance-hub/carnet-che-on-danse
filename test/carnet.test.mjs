import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp, rm, readdir, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server.mjs';
import {clock, seconds, planSequence, trimPlanForPreview} from '../public/audio.js';

test('raccords précis, ordre et aperçu',()=>{
  const rows=planSequence([
    {asset:'one',id:'a',start:20,end:134,transition:{overlap:4,outVolume:.72,inVolume:.81,effect:'scratch'}},
    {asset:'two',id:'b',start:18,end:50,transition:{overlap:30}},
    {asset:'one',id:'c',start:1,end:4}
  ],()=>180);
  assert.equal(rows[0].length,114);
  assert.equal(rows[1].at,110);
  assert.equal(rows[1].start,18);
  assert.equal(rows[1].incoming,4);
  assert.equal(rows[2].incoming,2.98);
  const preview=trimPlanForPreview(rows,0);
  assert.equal(preview[0].start,128);
  assert.equal(preview[1].at,2);
  assert.equal(preview[1].length,7);
  assert.equal(seconds('2:14,50'),134.5);
  assert.equal(seconds('1:82'),null);
  assert.equal(clock(59.999,true),'1:00.00');
});

test('code serveur, partage limité, 15 morceaux, médias dédupliqués, commentaires et redémarrage',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'che-danse-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const options={studentCode:'danse-test-valide',adminCode:'professeur-test-fort',
    sessionSecret:'local-test-signature-qui-ne-doit-pas-servir-en-production',dir,siteOrigin:'https://exemple.github.io'};
  async function listen(){
    const server=await createApp(options);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    return {server,url:'http://127.0.0.1:'+server.address().port};
  }
  let binding=await listen();
  t.after(()=>binding.server.close());
  const request=(path,options={})=>fetch(binding.url+path,options);
  const json=(method,body,token)=>({method,body:JSON.stringify(body),headers:{
    'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}});
  const auth=token=>({headers:{Authorization:'Bearer '+token}});
  const login=async(role,code)=>(await request('/api/session',json('POST',{role,code}))).json();
  assert.equal((await request('/')).status,200);
  assert.equal((await request('/api/state')).status,401);
  assert.equal((await request('/api/session',json('POST',{role:'admin',code:options.studentCode}))).status,401);
  const a=(await login('admin',options.adminCode)).token;
  let s=(await login('student',options.studentCode)).token;
  assert(a&&s);
  assert.equal((await request('/api/state',auth(a+'x'))).status,401);
  const upload=(n,token=a)=>request('/api/assets',{method:'POST',body:Buffer.from('ID3-échantillon-'+n),
    headers:{Authorization:'Bearer '+token,'X-Filename':encodeURIComponent('Morceau '+n+'.mp3'),
      'X-Asset-Kind':'audio','X-Duration':'130'}});
  assert.equal((await upload(1,s)).status,403);
  assert.equal((await request('/api/media/'+'1'.repeat(64))).status,401);
  const tracks=[];
  for(let n=1;n<=15;n++){
    const result=await upload(n);
    assert.equal(result.status,200);
    const asset=await result.json();
    tracks.push({id:'morceau-'+n,asset:asset.id,start:n,end:n+19,used:n!==3,
      markers:Array.from({length:10},(_,i)=>({id:'r'+i,at:i+1,note:'Changement '+i})),
      transition:{overlap:4,inVolume:.64,outVolume:.57,effect:'echo'},
      origin:'Berry',resources:[{kind:'link',url:'https://example.com/livre',title:'Livre'}]});
  }
  tracks[0].practice={loop:[2.25,8.5],bpm:111.5,phase:.85};
  const mediaPath='/api/media/'+tracks[0].asset;
  const duplicate=await (await upload(1)).json();
  assert.equal(duplicate.id,tracks[0].asset);
  assert.equal(await readdir(join(dir,'media')).then(rows=>rows.length),15);
  assert.equal((await request(mediaPath,auth(s))).status,404);
  assert.deepEqual(await (await request('/api/state',auth(s))).json().then(x=>x.assets),{});
  const course={title:'Cours de 15 morceaux',date:'2026-12-07',players:{students:tracks,show:tracks.slice(0,5)},
    slides:[{title:'Danse en vidéo',video:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      link:'https://example.org/inscription',linkLabel:'Inscription'},
    {title:'Lien invalide',video:'javascript:alert(1)'}]
  };
  assert.equal((await request('/api/courses/cours-1',json('PUT',course,s))).status,403);
  const added=await request('/api/courses/cours-1',json('PUT',course,a));
  assert.equal(added.status,200);
  assert.equal((await request('/api/courses/cours-1',json('PUT',course,a))).status,409);
  assert.equal((await request('/api/courses/cours-2',json('PUT',{...course,date:'2026-12-14'},a))).status,200);
  assert.equal((await request(mediaPath,auth(s))).status,200);
  assert.equal(await (await request(mediaPath,auth(s))).text(),'ID3-échantillon-1');
  assert.equal((await request('/api/courses/cours-1/comments',json('POST',{name:'Ariane',message:'Repère 2 compris.'},s))).status,201);
  const reply=await request('/api/state',{headers:{...auth(s).headers,Origin:options.siteOrigin}});
  assert.equal(reply.headers.get('access-control-allow-origin'),options.siteOrigin);
  const {courses}=await reply.json();
  assert.equal(courses[0].players.students.length,15);
  assert.deepEqual(courses[0].players.students[0].practice,tracks[0].practice);
  assert.equal((await request('/api/state',{headers:{...auth(s).headers,Origin:'https://autre.example'}})).headers.get('access-control-allow-origin'),null);
  const saved=JSON.parse(await readFile(join(dir,'index.json'),'utf8'));
  assert.equal(saved.courses[0].players.students[2].used,false);
  assert.equal(saved.courses[0].players.students[0].markers.length,10);
  assert.equal(saved.courses[0].players.students[0].transition.inVolume,.64);
  assert.equal(saved.courses[1].players.show[0].asset,saved.courses[0].players.students[0].asset);
  await new Promise(resolve=>binding.server.close(resolve));
  binding=await listen();
  s=(await login('student',options.studentCode)).token;
  const restored=await (await request('/api/state',auth(s))).json();
  assert.equal(restored.courses.length,2);
  assert.equal(restored.comments['cours-1'][0].message,'Repère 2 compris.');
  assert.equal(restored.courses[0].slides[0].video,course.slides[0].video);
  assert.equal(restored.courses[0].slides[0].link,course.slides[0].link);
  assert.equal(restored.courses[0].slides[1].video,'');
  assert.equal(Object.keys(restored.assets).length,15);
});

test('MP3 dans une Release publique, accès au carnet par code et fichier sans copie locale',async t=>{
  const {createGitHubMedia}=await import('../lib/github-media.mjs');
  const {createHash}=await import('node:crypto');
  const dir=await mkdtemp(join(tmpdir(),'che-release-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const repo='demo/carnet-che';
  const tag='bibliotheque-audio';
  const buffer=Buffer.from('ID3-piste-publique');
  const basename=createHash('sha256').update(buffer).digest('hex')+'.mp3';
  const repoUrl='https://api.github.com/repos/'+repo;
  const cdn='https://uploads.github.com/repos/'+repo+'/releases/15/assets';
  const published=new Map();
  let release=false;
  let uploads=0;
  let everWritten=false;
  const answer=(payload,status=200)=>new Response(JSON.stringify(payload),{status});
  const githubMedia=createGitHubMedia({repo,token:'exemple-de-test',tag,request:async(raw,options)=>{
    const url=new URL(raw);
    if(url.hostname==='github.com'){
      assert.equal(options,undefined,'Pas de jeton envoyé au téléchargement public');
      const data=published.get(url.pathname.split('/').at(-1));
      return data?new Response(data):answer({},404);
    }
    assert.equal(options.headers.Authorization,'Bearer exemple-de-test');
    if(raw===repoUrl)return answer({private:false,visibility:'public'});
    if(raw===repoUrl+'/releases/tags/'+tag)return release?answer({
      id:15,draft:false,upload_url:cdn+'{?name,label}'
    }):answer({},404);
    if(raw===repoUrl+'/releases'){
      assert.equal(options.method,'POST');
      release=true;
      return answer({id:15,draft:false,upload_url:cdn+'{?name,label}'},201);
    }
    if(raw.startsWith(cdn+'?')){
      const name=url.searchParams.get('name');
      assert.equal(name,basename);
      assert.equal(options.headers['Content-Type'],'audio/mpeg');
      if(everWritten)return answer({},422);
      everWritten=true;
      uploads++;
      published.set(name,options.body);
      return answer({id:4041,name,state:'uploaded',size:options.body.length},201);
    }
    if(raw===repoUrl+'/releases/15/assets?per_page=100&page=1'){
      return answer([{id:4041,name:basename,state:'uploaded',size:buffer.length}]);
    }
    throw Error('Requête inattendue '+raw);
  }});
  const settings={dir,studentCode:'secret-eleve-test',adminCode:'secret-professeur-test',
    sessionSecret:'secret-local-pour-le-test-de-publication',githubMedia};
  const server=await createApp(settings);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const api='http://127.0.0.1:'+server.address().port+'/api/';
  const login=async(role,code)=>fetch(api+'session',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({role,code})}).then(r=>r.json());
  const admin=(await login('admin',settings.adminCode)).token;
  async function upload(){
    const result=await fetch(api+'assets',{method:'POST',headers:{Authorization:'Bearer '+admin,
      'X-Asset-Kind':'audio','X-Duration':'90','X-Filename':'Danse.mp3'},body:buffer});
    assert.equal(result.status,200);
    return result.json();
  }
  const item=await upload();
  const copy=await upload();
  assert.equal(copy.id,item.id);
  assert.equal(uploads,1);
  assert.equal(published.size,1);
  assert.deepEqual(await readdir(join(dir,'media')),[]);
  assert.equal(item.remote.repo,repo);
  const noCode=await fetch(api+'media/'+item.id);
  assert.equal(noCode.status,401);
  const withCode=await fetch(api+'media/'+item.id,{headers:{Authorization:'Bearer '+admin}});
  assert.equal(await withCode.text(),buffer.toString());
  assert.equal(published.get(basename).toString(),buffer.toString());
  const recovered=await githubMedia.publish(buffer,{mime:'audio/mpeg',name:'Danse.mp3'},item.id);
  assert.equal(recovered.id,item.remote.id);
  assert.equal(uploads,1);
});
