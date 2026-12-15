import {createServer} from 'node:http';
import {createHash, createHmac, timingSafeEqual, randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve, join, extname} from 'node:path';
import {createGitHubMedia} from './lib/github-media.mjs';
import {openStore, assets, assetPattern, idPattern, detectMime, normalizeCourse, RequestError} from './lib/data.mjs';

const publicDirectory = fileURLToPath(new URL('./public/', import.meta.url));
const staticMime = {'.mp4':'video/mp4','.mp3':'audio/mpeg','.webp':'image/webp','.woff2':'font/woff2','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const pdfAssetPath=/^\/pdfjs\/(?:(?:cmaps|iccs|standard_fonts|wasm)\/)?[\w.-]+$/;
const pdfAssetMime={'.mjs':'text/javascript; charset=utf-8','.wasm':'application/wasm','.bcmap':'application/octet-stream',
  '.icc':'application/octet-stream','.pfb':'application/octet-stream','.ttf':'font/ttf'};
const digest = value => createHash('sha256').update(value).digest();
const equal = (a,b) => a.length === b.length && timingSafeEqual(a,b);

async function requestBody(request, max) {
  if (Number(request.headers['content-length']) > max) throw new RequestError(413,'Ce fichier est trop volumineux.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > max) throw new RequestError(413,'Ce fichier est trop volumineux.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function requestJson(request) {
  try {return JSON.parse(await requestBody(request, 2_000_000));}
  catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'Données illisibles.');
  }
}

export async function createApp(options) {
  const {studentCode, adminCode, sessionSecret, dir, siteOrigin = ''} = options;
  const adminMinimum = options.localDemo ? 8 : 16;
  if (!studentCode || !adminCode || studentCode.length < 8 || adminCode.length < adminMinimum ||
      studentCode === adminCode || !sessionSecret || sessionSecret.length < 32) {
    throw new Error('Configure STUDENT_CODE (8 caractères ou plus), ADMIN_CODE (16 ou plus) et SESSION_SECRET (32 ou plus).');
  }
  const codes = {student:digest(studentCode), admin:digest(adminCode)};
  const store = await openStore(dir, options.githubMedia);
  const failures = new Map();
  const deadline = 12 * 60 * 60 * 1000;
  const maxUpload = (options.maxUploadMiB || 64) * 1024 * 1024;

  function signature(body, role) {
    return createHmac('sha256',sessionSecret).update(codes[role]).update(body).digest();
  }
  function tokenFor(role) {
    const payload = Buffer.from(JSON.stringify({role,exp:Date.now()+deadline,nonce:randomUUID()})).toString('base64url');
    return payload+'.'+signature(payload,role).toString('base64url');
  }
  function roleFor(req) {
    try {
      const bearer = req.headers.authorization || '';
      if (!bearer.startsWith('Bearer ') || bearer.length > 1000) return '';
      const [body, proof, extra] = bearer.slice(7).split('.');
      if (extra !== undefined || !body || !proof) return '';
      const {role,exp} = JSON.parse(Buffer.from(body,'base64url').toString('utf8'));
      if (!Object.hasOwn(codes,role) || !Number.isFinite(exp) || exp<=Date.now()) return '';
      return equal(signature(body,role),Buffer.from(proof,'base64url')) ? role : '';
    } catch {return '';}
  }
  return createServer(async (req,res) => {
    const send = (status, body) => {
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(body));
    };
    const origin = req.headers.origin;
    if (siteOrigin && origin === siteOrigin) {
      res.setHeader('Access-Control-Allow-Origin',siteOrigin);
      res.setHeader('Vary','Origin');
    }
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    try {
      const path = new URL(req.url,'http://local').pathname;
      const method = req.method;
      if (!path.startsWith('/api/')) {
        const pdfAsset=pdfAssetPath.test(path);
        if (!['GET','HEAD'].includes(method) || !(pdfAsset || /^\/(?:(?:accueil|visite(?:\/audio)?)\/)?(?:[\w.-]+)?$/.test(path))) return send(404,{error:'Page introuvable.'});
        const file = join(publicDirectory,path === '/' ? 'index.html' : path.slice(1));
        const mime = (pdfAsset?pdfAssetMime:staticMime)[extname(file)];
        if (!mime) return send(404,{error:'Page introuvable.'});
        const fileInfo = await stat(file).catch(() => null);
        if (!fileInfo?.isFile()) return send(404,{error:'Page introuvable.'});
        res.writeHead(200,{'Content-Type':mime,'Content-Length':fileInfo.size,'Cache-Control':'no-cache'});
        if (method === 'HEAD') return res.end();
        return createReadStream(file).on('error',()=>res.destroy()).pipe(res);
      }
      res.setHeader('Cache-Control','private, no-store');
      if (method === 'OPTIONS') {
        res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Filename, X-Duration, X-Asset-Kind, X-Peaks','Access-Control-Max-Age':'3600'});
        return res.end();
      }
      if (path === '/api/session' && method === 'POST') {
        const body = await requestJson(req);
        const role = body?.role === 'admin' ? 'admin' : 'student';
        const now = Date.now();
        for (const [key,item] of failures) if (item.until <= now) failures.delete(key);
        const key = req.socket.remoteAddress+'|'+role;
        const failure = failures.get(key) ?? {attempts:0,until:now+15*60*1000};
        if (failure.attempts >= 10) return send(429,{error:'Trop d’essais. Réessaie dans quelques minutes.'});
        if (typeof body?.code !== 'string' || !equal(digest(body.code),codes[role])) {
          failure.attempts++;
          if (failures.size < 5000 || failures.has(key)) failures.set(key,failure);
          return send(401,{error:'Ce code est incorrect.'});
        }
        failures.delete(key);
        return send(200,{token:tokenFor(role),role});
      }

      const role = roleFor(req);
      if (!role) return send(401,{error:'Entre ton code pour accéder au carnet.'});
      if (path === '/api/state' && method === 'GET') {
        const state = store.read();
        if (role === 'admin') return send(200,{...state,role});
        const referenced = new Set();
        for (const course of state.courses) {
          [course.flyer,...course.slides.map(x=>x.image),...course.resources.map(x=>x.asset)].forEach(id=>referenced.add(id));
          for (const item of Object.values(course.players).flat()) {
            referenced.add(item.asset);
            item.resources.forEach(x=>referenced.add(x.asset));
          }
        }
        const available = Object.fromEntries(Object.entries(state.assets).filter(([id])=>referenced.has(id)));
        return send(200,{...state,assets:available,role});
      }
      if (path === '/api/assets' && method === 'POST') {
        if (role !== 'admin') return send(403,{error:'Cette action est réservée au professeur.'});
        const buffer = await requestBody(req,maxUpload);
        const mime = detectMime(buffer);
        const kind = assets.get(mime);
        if (!kind || req.headers['x-asset-kind'] !== kind) return send(415,{error:'Format de fichier non pris en charge.'});
        let name;
        try {name=decodeURIComponent(req.headers['x-filename'] || 'fichier').slice(0,240);}
        catch {return send(400,{error:'Le nom du fichier est illisible.'});}
        const duration = Number(req.headers['x-duration']) || 0;
        if (kind === 'audio' && (!Number.isFinite(duration) || duration < .05 || duration > 4*3600)) {
          return send(400,{error:'Durée audio non valide.'});
        }
        const rawPeaks = req.headers['x-peaks'] || '';
        const peaks = kind === 'audio' && /^[A-Za-z0-9+/]{640}$/.test(rawPeaks) ? rawPeaks : '';
        const asset = await store.media(buffer,{mime,kind,name,size:buffer.length,duration,peaks});
        return send(200,asset);
      }
      const media = path.match(/^\/api\/media\/([a-f0-9]{64})$/);
      if (media && method === 'GET') {
        const id = media[1];
        const state = store.read();
        const asset = state.assets[id];
        const included = course => course.flyer === id || course.slides.some(x=>x.image===id) ||
          course.resources.some(x=>x.asset===id) || Object.values(course.players).flat().some(x=>x.asset===id || x.resources.some(y=>y.asset===id));
        if (!asset || (role !== 'admin' && !state.courses.some(included))) return send(404,{error:'Fichier introuvable.'});
        if (asset.remote && !options.githubMedia) return send(503,{error:'La bibliothèque GitHub est à reconfigurer.'});
        const stream = asset.remote ? await options.githubMedia.open(asset.remote) : createReadStream(store.path(id));
        res.writeHead(200,{'Content-Type':asset.mime,'Content-Length':asset.size});
        return stream.on('error',()=>res.destroy()).pipe(res);
      }
      const edit = path.match(/^\/api\/courses\/([\w-]+)$/);
      if (edit && method === 'PUT' && idPattern.test(edit[1])) {
        if (role !== 'admin') return send(403,{error:'Cette action est réservée au professeur.'});
        const data = await requestJson(req);
        const result = await store.update(state => {
          const index = state.courses.findIndex(x=>x.id===edit[1]);
          const course = normalizeCourse({...data,id:edit[1]},state.assets);
          const revision = index<0 ? 0 : state.courses[index].revision;
          if (course.revision !== revision) throw new RequestError(409,'Ce cours a été modifié ailleurs. Recharge la page avant de réessayer.');
          course.revision++;
          if (index < 0) state.courses.push(course);
          else state.courses[index] = course;
          return course;
        });
        return send(200,result);
      }
      const comment = path.match(/^\/api\/courses\/([\w-]+)\/comments$/);
      if (comment && method === 'POST' && idPattern.test(comment[1])) {
        const body=await requestJson(req);
        const name=typeof body?.name==='string'?body.name.trim().slice(0,100):'';
        const message=typeof body?.message==='string'?body.message.trim().slice(0,2000):'';
        if (!name || !message) return send(400,{error:'Indique un nom et un commentaire.'});
        const result=await store.update(state => {
          if (!state.courses.some(x=>x.id===comment[1])) throw new RequestError(404,'Cours introuvable.');
          const list=state.comments[comment[1]]??=[];
          if (list.length >= 1000) throw new RequestError(409,'Cette page a atteint sa limite de commentaires.');
          const item={id:randomUUID(),name,message,role,time:new Date().toISOString()};
          list.push(item);
          return item;
        });
        return send(201,result);
      }
      return send(404,{error:'Page introuvable.'});
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (!(error instanceof RequestError)) console.error(error);
      return send(error.status || 500,{error:error.status ? error.message : 'Le serveur n’a pas pu terminer cette action.'});
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const demo = process.argv.includes('--demo');
  const port = Number(process.env.PORT || 8080);
  try {
    const githubMedia = !demo && (process.env.GITHUB_MEDIA_REPO || process.env.GITHUB_MEDIA_TOKEN)
      ? createGitHubMedia({
          repo:process.env.GITHUB_MEDIA_REPO, token:process.env.GITHUB_MEDIA_TOKEN,
          tag:process.env.GITHUB_MEDIA_TAG || 'bibliotheque-audio'
        }) : undefined;
    const server = await createApp({
      githubMedia,
      localDemo:demo,
      studentCode:demo?'danse-essai':process.env.STUDENT_CODE,
      adminCode:demo?'onlineclases':process.env.ADMIN_CODE,
      sessionSecret:demo?randomUUID()+randomUUID():process.env.SESSION_SECRET,
      siteOrigin:demo?'':process.env.SITE_ORIGIN,
      dir:resolve(demo?'./.demo-data':process.env.DATA_DIR || './data')
    });
    const host = demo ? '127.0.0.1' : process.env.HOST || '127.0.0.1';
    server.listen(port,host,()=>{
      console.log('Carnet disponible sur http://'+host+':'+port);
      if (demo) console.log('Essai local · code professeur : onlineclases · code élève : danse-essai');
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
