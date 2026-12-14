const extensions = {
  'audio/mpeg':'mp3', 'audio/wav':'wav', 'audio/x-wav':'wav', 'audio/ogg':'ogg', 'audio/mp4':'m4a'
};
const encoder = new TextEncoder();
const maxZip32 = 0xffffffff;
const crcTable = Uint32Array.from({length:256}, (_, index) => {
  let value = index;
  for(let bit=0;bit<8;bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

export function downloadStem(value, fallback) {
  let name = String(value??'').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,' ').replace(/ +/g,' ').trim();
  name = [...name].slice(0,160).join('').replace(/^[. ]+|[. ]+$/g,'');
  if(/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(name))name='_'+name;
  return name||fallback;
}

export function audioDownloadList(entries, assets, fallback) {
  const seen = new Set(), names = new Set(), tracks = [];
  for(const entry of entries){
    const id = entry.asset, asset = assets[id];
    if(seen.has(id)||asset?.kind!=='audio')continue;
    seen.add(id);
    const original = asset.name??'';
    const extension = extensions[asset.mime]??/\.(mp3|wav|ogg|m4a)$/i.exec(original)?.[1]?.toLowerCase();
    if(!extension)continue;
    const title = (entry.title?.trim()||original).replace(/\.(mp3|wav|ogg|m4a)$/i,'');
    const stem = downloadStem(title,fallback);
    let file = stem+'.'+extension;
    for(let copy=2;names.has(file.toLowerCase());copy++)file=stem+' ('+copy+').'+extension;
    names.add(file.toLowerCase());
    tracks.push({id,file});
  }
  return tracks;
}

async function crc32(blob,signal) {
  const reader = blob.stream().getReader();
  let crc = 0xffffffff;
  try{
    while(true){
      signal?.throwIfAborted();
      const {done,value} = await reader.read();
      if(done)return (crc ^ 0xffffffff) >>> 0;
      for(let i=0;i<value.length;i++)crc=(crc >>> 8)^crcTable[(crc^value[i])&255];
    }
  }finally{
    await reader.cancel();
    reader.releaseLock();
  }
}

function fileHeader(name,size,crc,offset) {
  const central = offset!==undefined, fixed = central?46:30;
  const header = new Uint8Array(fixed+name.length);
  const fields = new DataView(header.buffer);
  const first = central?6:4;
  fields.setUint32(0,central?0x02014b50:0x04034b50,true);
  if(central)fields.setUint16(4,20,true);
  fields.setUint16(first,20,true);
  fields.setUint16(first+2,0x0800,true); // UTF-8 filenames, stored audio.
  fields.setUint16(first+8,33,true); // Earliest valid DOS date.
  fields.setUint32(first+10,crc,true);
  fields.setUint32(first+14,size,true);
  fields.setUint32(first+18,size,true);
  fields.setUint16(first+22,name.length,true);
  if(central)fields.setUint32(42,offset,true);
  header.set(name,fixed);
  return header;
}

export async function buildAudioZip(tracks,fetchAudio,{signal,onFile}={}) {
  const files=[], directory=[];
  let offset=0, directorySize=0;
  if(tracks.length>=0xffff)throw new RangeError('ZIP32');
  for(const [index,track] of tracks.entries()){
    signal?.throwIfAborted();
    onFile?.(index+1,tracks.length);
    const blob = await fetchAudio(track.id,signal);
    const name = encoder.encode(track.file);
    const end = offset+30+name.length+blob.size;
    directorySize+=46+name.length;
    if(end+directorySize+22>=maxZip32)throw new RangeError('ZIP32');
    const crc = await crc32(blob,signal);
    files.push(fileHeader(name,blob.size,crc),blob);
    directory.push(fileHeader(name,blob.size,crc,offset));
    offset=end;
  }
  signal?.throwIfAborted();
  const footer=new DataView(new ArrayBuffer(22));
  footer.setUint32(0,0x06054b50,true);
  footer.setUint16(8,tracks.length,true);
  footer.setUint16(10,tracks.length,true);
  footer.setUint32(12,directorySize,true);
  footer.setUint32(16,offset,true);
  return new Blob([...files,...directory,footer.buffer],{type:'application/zip'});
}
