import {Readable} from 'node:stream';
import {RequestError, assetPattern} from './data.mjs';

const mimeExtensions=new Map([
  ['audio/mpeg','mp3'],['audio/wav','wav'],['audio/ogg','ogg'],['audio/mp4','m4a']
]);
const repoPattern=/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/;
const tagPattern=/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/;

export function createGitHubMedia({repo,token,tag='bibliotheque-audio',request=fetch}) {
  if(!repoPattern.test(repo||'')||!token||!tagPattern.test(tag)){
    throw new Error('Pour la bibliothèque publique, configure GITHUB_MEDIA_REPO, GITHUB_MEDIA_TOKEN et un tag valide.');
  }
  const api='https://api.github.com/repos/'+repo;
  const releases=api+'/releases';
  const headers={
    Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
    'User-Agent':'che-on-danse-carnet','X-GitHub-Api-Version':'2026-03-10'
  };
  let releasePromise;

  async function githubRequest(url,options={}){
    const {headers:extra,...rest}=options;
    try{
      return await request(url,{...rest,headers:{...headers,...extra},redirect:'error'});
    }catch{
      throw new RequestError(502,'GitHub n’a pas répondu à l’import du morceau.');
    }
  }
  async function requireOk(response,action){
    if(!response.ok)throw new RequestError(502,'GitHub a refusé '+action+' (HTTP '+response.status+').');
    return response.json();
  }
  function loadRelease(){
    return releasePromise??=(async()=>{
      const metadata=await requireOk(await githubRequest(api),'la vérification du dépôt');
      if(metadata.private || metadata.visibility!=='public'){
        throw new RequestError(409,'Le dépôt de la bibliothèque audio doit être public.');
      }
      let response=await githubRequest(releases+'/tags/'+encodeURIComponent(tag));
      if(response.status===404){
        response=await githubRequest(releases,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({tag_name:tag,name:'Bibliothèque audio · Che, on danse !',draft:false,prerelease:false})});
        if(response.status===422)response=await githubRequest(releases+'/tags/'+encodeURIComponent(tag));
      }
      const release=await requireOk(response,'l’ouverture de la bibliothèque');
      if(release.draft)throw new RequestError(409,'La bibliothèque audio GitHub est encore en brouillon.');
      const upload=new URL(release.upload_url.split('{',1)[0]);
      if(upload.origin!=='https://uploads.github.com' ||
          upload.pathname.toLowerCase()!==('/repos/'+repo+'/releases/'+release.id+'/assets').toLowerCase()){
        throw new Error('Adresse d’import GitHub inattendue.');
      }
      return {upload:upload.href,id:release.id};
    })().catch(error=>{releasePromise=undefined;throw error;});
  }
  async function findReleaseAsset(id,basename){
    for(let page=1;page<=10;page++){
      const response=await githubRequest(releases+'/'+id+'/assets?per_page=100&page='+page);
      const assets=await requireOk(response,'la recherche de morceaux');
      const match=assets.find(item=>item.name===basename && item.state==='uploaded');
      if(match)return match;
      if(assets.length<100)break;
    }
    return null;
  }
  function parseAsset(asset,basename){
    if(!Number.isSafeInteger(asset.id)||asset.id<=0||asset.state!=='uploaded'||asset.name!==basename){
      throw new Error('GitHub n’a pas confirmé l’import du morceau.');
    }
    return {type:'github-release',id:asset.id,repo,tag,name:basename};
  }
  return {
    async publish(buffer,info,sha){
      const extension=mimeExtensions.get(info.mime);
      if(!extension||!assetPattern.test(sha))throw new Error('Morceau audio incompatible.');
      const basename=sha+'.'+extension;
      const release=await loadRelease();
      const upload=new URL(release.upload);
      upload.searchParams.set('name',basename);
      upload.searchParams.set('label',info.name);
      const response=await githubRequest(upload.href,{method:'POST',headers:{'Content-Type':info.mime},
        body:buffer});
      if(response.status===422){
        const existing=await findReleaseAsset(release.id,basename);
        if(existing&&existing.size===buffer.length)return parseAsset(existing,basename);
      }
      return parseAsset(await requireOk(response,'l’ajout du morceau'),basename);
    },
    async open(remote){
      if(remote?.type!=='github-release'||!repoPattern.test(remote.repo||'')||!tagPattern.test(remote.tag||'')||
          !/^[0-9a-f]{64}\.(mp3|wav|ogg|m4a)$/.test(remote.name||'')){
        throw new Error('Adresse publique de l’audio invalide.');
      }
      const url='https://github.com/'+remote.repo+'/releases/download/'+encodeURIComponent(remote.tag)+'/'+remote.name;
      const response=await request(url);
      if(!response.ok||!response.body)throw new RequestError(502,'Le fichier audio est indisponible sur GitHub.');
      return Readable.fromWeb(response.body);
    }
  };
}
