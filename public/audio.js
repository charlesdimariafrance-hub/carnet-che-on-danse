import {practicePosition} from './practice.js?v=compact1';
import { t } from './i18n.js?v=compact1';
export function seconds(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0,value) : null;
  const raw=String(value??'').trim().replace(',','.');
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) return Number(raw);
  if (/^\d+:[0-5]?\d(\.\d+)?$/.test(raw)) {
    const [minutes,remainder]=raw.split(':').map(Number);
    return minutes*60+remainder;
  }
  return null;
}
export function clock(value=0, precise=false) {
  const hundredths=Math.round(Math.max(0,value)*100);
  const whole=Math.floor(hundredths/100);
  return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0')+
    (precise?'.'+String(hundredths%100).padStart(2,'0'):'');
}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

export function planSequence(entries, getDuration) {
  const rows=entries.map(entry=>{
    const duration=getDuration(entry.asset);
    const start=clamp(entry.start??0,0,Math.max(0,duration-.05));
    const end=clamp(entry.end??duration,start+.05,duration);
    return {entry,start,end,length:end-start,at:0,incoming:0,overlap:0};
  });
  for(let i=0;i<rows.length-1;i++){
    const row=rows[i], next=rows[i+1];
    row.overlap=clamp(row.entry.transition?.overlap??0,0,
      Math.max(0,Math.min(row.length-row.incoming-.02,next.length-.02)));
    next.incoming=row.overlap;
    next.at=row.at+row.length-row.overlap;
  }
  return rows;
}

export function trimPlanForPreview(rows, index) {
  if(index<0 || index>=rows.length-1) return [];
  const pair=structuredClone(rows.slice(index,index+2));
  const first=pair[0], next=pair[1];
  const offset=Math.min(first.length, Math.max(0,first.length-first.overlap-2));
  first.start+=offset;
  first.length-=offset;
  first.at=0;
  first.incoming=0;
  next.at=first.length-first.overlap;
  next.incoming=first.overlap;
  next.length=Math.min(next.length, first.overlap+3);
  next.end=next.start+next.length;
  next.overlap=0;
  return pair;
}

export class AudioDesk {
  constructor(fetchAsset, duration, onState) {
    this.fetchAsset=fetchAsset;
    this.duration=duration;
    this.onState=onState;
    this.cache=new Map();
    this.generation=0;
    this.nodes=new Set();
  }
  get context() {
    return this.audioContext??=new (window.AudioContext||window.webkitAudioContext)();
  }
  async activate() {
    if(this.transportChange)await this.transportChange;
    const context=this.context;
    if(context.state==='running')return;
    // Start a silent sample within the same tap that requests playback.
    const silent=context.createBufferSource();
    silent.buffer=context.createBuffer(1,1,context.sampleRate);
    silent.connect(context.destination);
    silent.onended=()=>silent.disconnect();
    silent.start(0);
    let timeout;
    try {
      await Promise.race([
        context.resume(),
        new Promise((_,reject)=>{
          timeout=window.setTimeout(()=>reject(new Error(t('Le son est bloqué par le navigateur. Reste sur cette page et touche de nouveau Lire.'))),5000);
        })
      ]);
    } finally {
      window.clearTimeout(timeout);
    }
    if(context.state!=='running')throw new Error(t('Le navigateur a mis le son en pause. Touche de nouveau Lire.'));
  }
  async buffer(id) {
    if(this.cache.has(id)) {
      const entry=this.cache.get(id);
      this.cache.delete(id);
      this.cache.set(id,entry);
      return entry;
    }
    const controller=new AbortController();
    let timeout;
    const load=async()=>{
      const data=await this.fetchAsset(id,controller.signal);
      const bytes=await data.arrayBuffer();
      return new Promise((resolve,reject)=>{
        this.context.decodeAudioData(bytes,resolve,reject)?.then(resolve,reject);
      });
    };
    const deadline=new Promise((_,reject)=>{
      timeout=window.setTimeout(()=>{
        reject(new Error(t('Le chargement audio a pris trop de temps. Réessaie.')));
        controller.abort();
      },30000);
    });
    const request=Promise.race([load(),deadline]).finally(()=>window.clearTimeout(timeout));
    this.cache.set(id,request);
    if(this.cache.size>4) this.cache.delete(this.cache.keys().next().value);
    request.catch(()=>{if(this.cache.get(id)===request)this.cache.delete(id);});
    return request;
  }
  dropCache() { this.cache.clear(); }

  position(player,entryId) {
    if(this.player!==player)return undefined;
    if(this.trackId===entryId&&this.practice)return practicePosition(this.practice,this.context.currentTime);
    return this.current?.find(row=>row.id===entryId)?.time;
  }

  async togglePause(player) {
    if(this.player!==player||!this.transportReady||this.transportChange)return;
    const generation=this.generation;
    const pause=!this.paused;
    const change=Promise.resolve().then(()=>pause?this.context.suspend():this.context.resume());
    this.transportChange=change;
    try {
      await change;
      if(generation===this.generation)this.paused=pause;
    } catch(error) {
      if(generation===this.generation)this.stop(t('Lecture impossible. ')+(error?.message||''));
    } finally {
      this.transportChange=null;
    }
  }

  keep(node, disconnect) {
    this.nodes.add(node);
    node.onended=()=>{
      this.nodes.delete(node);
      node.disconnect();
      disconnect?.();
    };
  }
  stop(message='') {
    const entryId=this.trackId;
    this.trackId=null;
    this.practice=null;
    this.generation++;
    window.clearInterval(this.scheduler);
    for(const node of this.nodes){
      try{node.stop();}catch{}
      node.disconnect();
    }
    this.nodes.clear();
    this.player=null;
    this.current=null;
    this.paused=false;
    this.transportReady=false;
    this.onState({message,entryId});
  }

  beep(at, accent) {
    const oscillator=this.context.createOscillator(), gain=this.context.createGain();
    oscillator.frequency.value=accent?960:670;
    oscillator.connect(gain).connect(this.context.destination);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(.13,at+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,at+.115);
    this.keep(oscillator,()=>gain.disconnect());
    oscillator.start(at);
    oscillator.stop(at+.13);
  }
  startTime(count,audible) {
    const now=this.context.currentTime+.11;
    if(count && audible) for(let i=0;i<count;i++) this.beep(now+i,i===count-1);
    return now+count;
  }
  async play(player, entries, settings = {}) {
    this.stop();
    const generation=this.generation;
    this.player=player;
    this.trackId=entries.length===1&&!settings.rows?entries[0].id:null;
    this.onState({player,entryId:this.trackId,message:t('Chargement de la musique…')});
    try {
      await this.activate();
      if(generation!==this.generation)return;
      const rows=settings.rows??planSequence(entries,this.duration);
      if(!rows.length) return this.stop(t('La liste est vide.'));
      const firstCount=Math.min(rows.length,rows[0].overlap>0?2:1);
      const prepared=new Map();
      const prepare=index=>{
        if(index<rows.length && !prepared.has(index)) {
          const p=this.buffer(rows[index].entry.asset).then(buffer=>({buffer}),error=>({error}));
          prepared.set(index,p);
        }
      };
      for(let i=0;i<firstCount;i++)prepare(i);
      await Promise.all(prepared.values());
      if(generation!==this.generation)return;
      for(const result of prepared.values())if((await result).error) throw (await result).error;
      let base=this.startTime(settings.count??0,settings.audible);
      let next=0, busy=false;
      const run=async()=>{
        if(generation!==this.generation || busy)return;
        const now=this.context.currentTime;
        while(next<rows.length && rows[next].at+base<=now+1.2){
          const index=next++;
          busy=true;
          prepare(index);
          const ready=await prepared.get(index);
          if(generation!==this.generation)return;
          busy=false;
          prepared.delete(index);
          if(ready.error) return this.stop(t('Un morceau n’a pas pu être décodé.'));
          const nominal=base+rows[index].at;
          const at=Math.max(this.context.currentTime+.045,nominal);
          if(at-nominal>.025)base+=at-nominal;
          try{this.schedule(rows,index,ready.buffer,at);}
          catch{return this.stop(t('Ce passage n’a pas pu être lu. Vérifie ses points de coupe.'));}
          prepare(index+1);
          if(index+2<rows.length && rows[index+2].at-rows[index].at<5)prepare(index+2);
        }
      };
      const render=()=>{
        if(generation!==this.generation)return;
        if(!this.paused)void run();
        const elapsed=this.context.currentTime-base;
        const active=rows.filter(row=>row.at<=elapsed && elapsed<row.at+row.length);
        const countdown=settings.count && elapsed<0?Math.min(settings.count,Math.ceil(-elapsed)):0;
        this.current=active.map(row=>({id:row.entry.id,time:row.start+elapsed-row.at}));
        this.onState({player,countdown,entryId:this.trackId,active:this.current,
          message:this.paused?t('Lecture en pause'):countdown?t('Départ dans ')+countdown+' s':active.length?t('Lecture en cours'): elapsed<0?t('Prêt…'):t('Chargement de la musique…')});
        const last=rows[rows.length-1];
        if(elapsed>last.at+last.length+.05 && next===rows.length && !busy)return this.stop(t('Lecture terminée.'));
        window.requestAnimationFrame(render);
      };
      this.transportReady=true;
      this.scheduler=window.setInterval(()=>{if(!this.paused)void run();},150);
      render();
    } catch(error){
      if(generation===this.generation) this.stop(t('Lecture impossible. ')+(error?.message||''));
    }
  }
  schedule(rows,index,buffer,at) {
    const row=rows[index], previous=rows[index-1];
    const length=Math.min(row.length,buffer.duration-row.start);
    if(length<=0)throw new Error(t('Intervalle vide'));
    const source=this.context.createBufferSource(), gain=this.context.createGain();
    source.buffer=buffer;
    const incoming=Math.min(row.incoming,length), overlap=Math.min(row.overlap,Math.max(0,length-incoming));
    const outgoing=row.entry.transition??{};
    const from=previous?.entry.transition??{};
    const volume=row.entry.volume??1;
    source.connect(gain);
    let last=gain;
    const filters=[];
    const fx=outgoing.effect ? (overlap || Math.min(length,.45)) : 0;
    if(outgoing.effect==='filter' && fx){
      const filter=this.context.createBiquadFilter();
      filter.type='lowpass';
      filter.frequency.setValueAtTime(20000,at);
      filter.frequency.setValueAtTime(20000,at+length-fx);
      filter.frequency.exponentialRampToValueAtTime(550,at+length);
      last=last.connect(filter);
      filters.push(filter);
    }
    last.connect(this.context.destination);
    if(outgoing.effect==='echo' && fx)this.echo(source,at+length-fx,at+length,volume);
    if(outgoing.effect==='scratch' && fx)this.scratch(buffer,row.start+length-fx,at+length-fx,fx,volume);
    if(incoming){
      const level=volume*(from.inVolume??1);
      gain.gain.setValueAtTime(from.fadeIn===false?level:0,at);
      gain.gain.linearRampToValueAtTime(level,at+incoming);
      gain.gain.linearRampToValueAtTime(volume,at+Math.min(length,incoming+.035));
    }else{
      const fade=Math.min(row.entry.fadeIn??0,Math.max(0,length-overlap));
      gain.gain.setValueAtTime(fade?0:volume,at);
      if(fade)gain.gain.linearRampToValueAtTime(volume,at+fade);
    }
    if(overlap){
      const t=at+length-overlap;
      gain.gain.setValueAtTime(volume,t);
      const level=volume*(outgoing.outVolume??1);
      const blend=Math.min(.035,overlap/4);
      gain.gain.linearRampToValueAtTime(level,t+blend);
      if(outgoing.fadeOut===false)gain.gain.setValueAtTime(level,at+length);
      else gain.gain.linearRampToValueAtTime(0,at+length);
    }else{
      const fade=Math.min(row.entry.fadeOut??0,Math.max(0,length-incoming));
      if(fade){
        gain.gain.setValueAtTime(volume,at+length-fade);
        gain.gain.linearRampToValueAtTime(0,at+length);
      }
    }
    this.keep(source,()=>{gain.disconnect();filters.forEach(node=>node.disconnect());});
    source.start(at,row.start,length);
  }
  echo(source, start, end, volume) {
    const send=this.context.createGain(), delay=this.context.createDelay(), wet=this.context.createGain();
    delay.delayTime.value=.19;
    wet.gain.value=.38;
    send.gain.value=0;
    send.gain.setValueAtTime(0,start);
    send.gain.linearRampToValueAtTime(volume,start+Math.min(.06,(end-start)/2));
    send.gain.linearRampToValueAtTime(0,end);
    source.connect(send).connect(delay).connect(wet).connect(this.context.destination);
    const timeout=(end-this.context.currentTime+.25)*1000;
    window.setTimeout(()=>{send.disconnect();delay.disconnect();wet.disconnect();},Math.max(0,timeout));
  }
  scratch(buffer, offset, when, duration, volume) {
    const grain=Math.min(.12,duration/5,buffer.duration-offset);
    if(grain<.025)return;
    const frames=Math.floor(grain*buffer.sampleRate);
    const reverse=this.context.createBuffer(buffer.numberOfChannels,frames,buffer.sampleRate);
    const start=Math.floor(Math.max(0,offset)*buffer.sampleRate);
    for(let channel=0;channel<buffer.numberOfChannels;channel++){
      const from=buffer.getChannelData(channel), to=reverse.getChannelData(channel);
      for(let i=0;i<frames;i++)to[i]=from[start+frames-1-i]||0;
    }
    for(let i=0;i<4;i++){
      const source=this.context.createBufferSource(), gain=this.context.createGain();
      source.buffer=i%2===0?reverse:buffer;
      source.playbackRate.value=i%2===0?1.22:.92;
      source.connect(gain).connect(this.context.destination);
      const t=when+i*grain;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(.40*volume,t+.008);
      gain.gain.linearRampToValueAtTime(0,t+grain*.80);
      this.keep(source,()=>gain.disconnect());
      source.start(t,i%2===0?0:offset,grain*.76);
    }
  }
  updatePractice(player, id, options) {
    if(this.player!==player||this.trackId!==id||!this.practice)return;
    const session=this.practice;
    if(options.rate!==undefined){
      const now=this.context.currentTime;
      if(now>=session.at){
        session.offset=practicePosition(session,now);
        session.at=now;
      }
      session.rate=options.rate;
      session.source.playbackRate.value=options.rate;
      session.lastBeat=null;
      session.lastClickPosition=null;
    }
    if(options.db!==undefined)session.gain.gain.value=session.volume*10**(options.db/20);
    if(options.click!==undefined){
      session.click=options.click;
      session.lastBeat=null;
    }
  }

  loop(player, entry, a, b, settings={}) {
    if(!(b-a>=.05))return this.stop(t('Choisis deux points distincts, du premier au dernier.'));
    return this.playPractice(player,entry,{start:a,end:b,loop:true},settings);
  }

  async playPractice(player, entry, range, settings={}) {
    this.stop();
    const generation=this.generation;
    this.player=player;
    this.trackId=entry.id;
    this.onState({player,entryId:entry.id,message:t('Chargement de la musique…')});
    try{
      await this.activate();
      if(generation!==this.generation)return;
      const buffer=await this.buffer(entry.asset);
      if(generation!==this.generation)return;
      const end=clamp(range.end,.05,buffer.duration), start=clamp(range.start,0,end-.05);
      const offset=clamp(range.offset??start,start,end-.01);
      const source=this.context.createBufferSource(), gain=this.context.createGain();
      source.buffer=buffer;
      source.playbackRate.value=settings.rate??1;
      source.loop=range.loop;
      source.loopStart=start;
      source.loopEnd=end;
      const volume=entry.volume??1;
      gain.gain.value=volume*10**((settings.db??0)/20);
      source.connect(gain).connect(this.context.destination);
      const at=this.startTime(settings.count??0,settings.audible);
      const session={source,gain,start,end,offset,at,rate:settings.rate??1,click:settings.click,loop:range.loop,volume};
      this.practice=session;
      this.keep(source,()=>gain.disconnect());
      if(range.loop)source.start(at,offset);
      else source.start(at,offset,end-offset);
      this.transportReady=true;
      const render=()=>{
        if(generation!==this.generation)return;
        const now=this.context.currentTime;
        const position=practicePosition(session,now);
        if(!session.loop&&position>=end){
          this.onState({player,entryId:entry.id,active:[{id:entry.id,time:end}],ended:true,message:''});
          this.stop();
          return;
        }
        const countdown=settings.count&&now<at?Math.min(settings.count,Math.ceil(at-now)):0;
        if(!this.paused&&now>=at&&session.click){
          const {bpm,phase}=session.click;
          const beat=Math.floor((position-phase)*bpm/60);
          if(beat!==session.lastBeat||position<session.lastClickPosition){
            const next=phase+beat*60/bpm;
            if(beat>=0&&(position-next)/session.rate<.085)this.beep(now+.005,false);
            session.lastBeat=beat;
          }
          session.lastClickPosition=position;
        }
        this.current=now<at?[]:[{id:entry.id,time:position}];
        this.onState({player,countdown,entryId:entry.id,active:this.current,
          message:this.paused?t('Lecture en pause'):countdown?t('Départ dans ')+countdown+' s':now<at?t('Prêt…'):''});
        window.requestAnimationFrame(render);
      };
      render();
    }catch(error){
      if(generation===this.generation)this.stop(t('Ce passage n’a pas pu être lu. ')+(error?.message||''));
    }
  }

}
