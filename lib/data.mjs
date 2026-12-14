import {mkdir, readFile, writeFile, rename, link, unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';

export const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;
export const assetPattern = /^[0-9a-f]{64}$/;
export const assets = new Map([
  ['audio/mpeg', 'audio'], ['audio/wav', 'audio'], ['audio/ogg', 'audio'], ['audio/mp4', 'audio'],
  ['image/jpeg', 'image'], ['image/png', 'image'], ['image/webp', 'image'], ['image/gif', 'image'],
  ['application/pdf', 'pdf']
]);

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const empty = () => ({courses: [], assets: {}, comments: {}});

export async function openStore(dir, githubMedia) {
  const media = join(dir, 'media');
  const filename = join(dir, 'index.json');
  await mkdir(media, {recursive:true, mode:0o700});
  let current;
  try { current = JSON.parse(await readFile(filename, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; current = empty(); }
  let queue = Promise.resolve();
  return {
    read: () => current,
    path: id => join(media, id),
    update(change) {
      const operation = queue.then(async () => {
        const next = structuredClone(current);
        const result = await change(next);
        const temp = join(dir, 'index-' + randomUUID() + '.tmp');
        try {
          await writeFile(temp, JSON.stringify(next), {mode:0o600, flag:'wx'});
          await rename(temp, filename);
        } catch (error) {
          await unlink(temp).catch(() => {});
          throw error;
        }
        current = next;
        return result;
      });
      queue = operation.catch(() => {});
      return operation;
    },
    async media(buffer, metadata) {
      const id = createHash('sha256').update(buffer).digest('hex');
      return this.update(async state => {
        const currentAsset = state.assets[id];
        if (currentAsset && !currentAsset.peaks && metadata.peaks) currentAsset.peaks = metadata.peaks;
        if (githubMedia && metadata.kind === 'audio' && !currentAsset?.remote) {
          const remote = await githubMedia.publish(buffer, metadata, id);
          return state.assets[id] = {id, ...metadata, ...currentAsset, remote};
        }
        if (currentAsset) return currentAsset;
        const temporary = join(media, randomUUID() + '.tmp');
        try {
          await writeFile(temporary, buffer, {mode:0o600, flag:'wx'});
          await link(temporary, join(media, id)).catch(error => {
            if (error.code !== 'EEXIST') throw error;
          });
        } finally {
          await unlink(temporary).catch(() => {});
        }
        return state.assets[id] = {id, ...metadata};
      });
    }
  };
}

const string = (value, max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const number = (value, minimum, maximum, fallback = minimum) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(maximum, Math.max(minimum, value)) : fallback;
const list = (value, max) => Array.isArray(value) ? value.slice(0,max) : [];
const plain = value => value && typeof value === 'object' ? value : {};
const id = value => typeof value === 'string' && idPattern.test(value) ? value : randomUUID();

function linkUrl(value) {
  try {
    const url = new URL(string(value,2000));
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function normalizeCourse(input, library) {
  const data = plain(input);
  const title = string(data.title,160);
  const date = string(data.date,10);
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date) {
    throw new RequestError(400,'Un titre et une date valides sont nécessaires.');
  }
  function resource(value) {
    const item = plain(value);
    const asset = library[item.asset];
    const kind = ['video','link','pdf','image','diagram'].includes(item.kind) ? item.kind : 'link';
    return {
      id:id(item.id), kind, title:string(item.title,160), url:linkUrl(item.url),
      asset: asset?.kind === kind ? asset.id : ''
    };
  }
  function track(value) {
    const item = plain(value);
    const audio = library[item.asset];
    if (audio?.kind !== 'audio') throw new RequestError(400,'Un morceau de cette liste est introuvable.');
    const duration = audio.duration;
    const start = number(item.start,0,Math.max(0,duration-.05));
    const trans = plain(item.transition);
    const practice = plain(item.practice);
    const bounds = list(practice.loop,2);
    const a = number(bounds[0],0,duration);
    const b = number(bounds[1],0,duration);
    const loop = bounds.length===2 && b-a+.000001>=.1 ? [a,b] : null;
    return {
      id:id(item.id), asset:audio.id, title:string(item.title,160), used:item.used !== false,
      start, end:item.end === null || item.end === undefined ? null : number(item.end,start+.05,duration,duration),
      volume:number(item.volume,0,1,1), fadeIn:number(item.fadeIn,0,60), fadeOut:number(item.fadeOut,0,60),
      origin:string(item.origin,180), details:string(item.details,3000),
      ...(item.practice ? {practice:{
        loop, bpm:number(practice.bpm,35,240,null), phase:number(practice.phase,0,duration,null),
        ...(loop&&practice.loopShared===false ? {loopShared:false} : {})
      }} : {}),
      markers:list(item.markers,200).map(raw => {
        const mark=plain(raw);
        return {id:id(mark.id), at:number(mark.at,0,duration), label:string(mark.label,100), note:string(mark.note,1000)};
      }).sort((a,b)=>a.at-b.at),
      resources:list(item.resources,50).map(resource).filter(x=>x.url || x.asset),
      transition:{
        overlap:number(trans.overlap,0,60), outVolume:number(trans.outVolume,0,1,1),
        inVolume:number(trans.inVolume,0,1,1), fadeOut:trans.fadeOut !== false,
        fadeIn:trans.fadeIn !== false, effect:['scratch','echo','filter'].includes(trans.effect) ? trans.effect : ''
      }
    };
  }
  function unique(items) {
    const seen = new Set();
    return items.map(item => {
      if (seen.has(item.id)) item.id = randomUUID();
      seen.add(item.id);
      return item;
    });
  }
  const flyer = library[data.flyer]?.kind === 'image' ? data.flyer : '';
  return {
    id:id(data.id), revision:number(data.revision,0,Number.MAX_SAFE_INTEGER), title,date,
    note:string(data.note,8000), flyer,
    resources:unique(list(data.resources,60).map(resource)).filter(x=>x.url || x.asset),
    slides:list(data.slides,25).map(raw => {
      const slide=plain(raw);
      return {id:id(slide.id), title:string(slide.title,160), body:string(slide.body,1500),
        image:library[slide.image]?.kind === 'image' ? slide.image : '',
        video:linkUrl(slide.video), link:linkUrl(slide.link), linkLabel:string(slide.linkLabel,80)};
    }),
    players:{
      students:unique(list(data.players?.students,100).map(track)),
      show:unique(list(data.players?.show,100).map(track))
    }
  };
}

export function detectMime(buffer) {
  const head = buffer.subarray(0,32);
  const ascii = (n,k) => head.subarray(n,k).toString('ascii');
  if (ascii(0,4)==='RIFF' && ascii(8,12)==='WAVE') return 'audio/wav';
  if (ascii(0,4)==='OggS') return 'audio/ogg';
  if (ascii(0,3)==='ID3' || (head[0]===0xff && (head[1]&0xe0)===0xe0 && (head[1]&0x06)!==0)) return 'audio/mpeg';
  if (ascii(4,8)==='ftyp') return 'audio/mp4';
  if (ascii(0,5)==='%PDF-') return 'application/pdf';
  if (head[0]===0xff && head[1]===0xd8 && head[2]===0xff) return 'image/jpeg';
  if (head.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (ascii(0,4)==='RIFF' && ascii(8,12)==='WEBP') return 'image/webp';
  if (/^GIF8[79]a$/.test(ascii(0,6))) return 'image/gif';
  return '';
}
