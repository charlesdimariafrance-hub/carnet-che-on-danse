import assert from 'node:assert/strict';
import {test} from 'node:test';
import {audioDownloadList,buildAudioZip} from '../public/audio-zip.js';

const entries=[
  {asset:'b',title:'Branle d’Écosse'},
  {asset:'p',title:'Pavane / Belle qui tient ma vie'},
  {asset:'b',title:'Branle, boucle à 0:20'},
  {asset:'image',title:'Portrait'},
  {asset:'c',title:'BRANLE D’ÉCOSSE'},
  {asset:'b',title:'Branle, dernière boucle'}
];
const assets={
  b:{kind:'audio',mime:'audio/mpeg',name:'source.mp3'},
  p:{kind:'audio',mime:'audio/wav',name:'pavane.wav'},
  c:{kind:'audio',mime:'audio/mpeg',name:'autre-version.mp3'},
  image:{kind:'image',mime:'image/png',name:'portrait.png'}
};

test('garde la première occurrence de chaque enregistrement dans l’ordre du cours',()=>{
  assert.deepEqual(audioDownloadList(entries,assets,'Morceau'),[
    {id:'b',file:'Branle d’Écosse.mp3'},
    {id:'p',file:'Pavane Belle qui tient ma vie.wav'},
    {id:'c',file:'BRANLE D’ÉCOSSE (2).mp3'}
  ]);
});

test('génère une archive UTF-8 avec les octets d’origine et le bon ordre',async()=>{
  const list=audioDownloadList(entries,assets,'Morceau');
  const fetches=[], phases=[];
  const zip=await buildAudioZip(list,id=>{
    fetches.push(id);
    return new Blob([id==='b'?'123456789':id]);
  },{onFile:(...phase)=>phases.push(phase)});
  assert.deepEqual(fetches,['b','p','c']);
  assert.deepEqual(phases,[[1,3],[2,3],[3,3]]);
  const bytes=new Uint8Array(await zip.arrayBuffer()), fields=new DataView(bytes.buffer);
  const end=bytes.length-22;
  assert.equal(fields.getUint32(end,true),0x06054b50);
  assert.equal(fields.getUint16(end+10,true),3);
  assert.equal(fields.getUint32(14,true),0xcbf43926);
  const decoder=new TextDecoder();
  let central=fields.getUint32(end+16,true);
  for(const [index,track] of list.entries()){
    assert.equal(fields.getUint32(central,true),0x02014b50);
    assert.equal(fields.getUint16(central+8,true),0x0800);
    const size=fields.getUint32(central+24,true), nameLength=fields.getUint16(central+28,true);
    assert.equal(decoder.decode(bytes.slice(central+46,central+46+nameLength)),track.file);
    const offset=fields.getUint32(central+42,true);
    assert.equal(fields.getUint32(offset,true),0x04034b50);
    assert.equal(decoder.decode(bytes.slice(offset+30+nameLength,offset+30+nameLength+size)),
      index===0?'123456789':track.id);
    central+=46+nameLength;
  }
  assert.equal(central,end);
});
