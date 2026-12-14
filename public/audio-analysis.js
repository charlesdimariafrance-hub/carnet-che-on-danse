// Log-frequency spectrum and a predominant-pitch estimate for each window.
const fftSize=2048;
const bands=76, firstMidi=33, framesMax=720;
const hz=midi=>440*2**((midi-69)/12);
const hann=Float32Array.from({length:fftSize},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(fftSize-1)));

function spectrum(samples,center,real,imag){
  for(let i=0,j=0;i<fftSize;i++){
    real[j]=(samples[center+i-fftSize/2]??0)*hann[i];
    imag[j]=0;
    let bit=fftSize>>1;
    while(bit&&(j&bit)){j^=bit;bit>>=1;}
    j^=bit;
  }
  for(let length=2;length<=fftSize;length*=2){
    const half=length/2;
    for(let k=0;k<half;k++){
      const cr=Math.cos(-2*Math.PI*k/length),ci=Math.sin(-2*Math.PI*k/length);
      for(let i=k;i<fftSize;i+=length){
        const j=i+half,r=real[j]*cr-imag[j]*ci,v=real[j]*ci+imag[j]*cr;
        real[j]=real[i]-r;imag[j]=imag[i]-v;
        real[i]+=r;imag[i]+=v;
      }
    }
  }
  for(let i=0;i<fftSize/2;i++)real[i]=Math.hypot(real[i],imag[i]);
}

function peakAt(real,bin){
  const left=Math.floor(bin), weight=bin-left;
  return (real[left]??0)*(1-weight)+(real[left+1]??0)*weight;
}

function extractPitch(real,binHz){
  let max=0;
  for(let i=5;i<500;i++)max=Math.max(max,real[i]);
  if(max<.002)return 0;
  let pitch=0, best=0;
  for(let bin=12;bin<360;bin++){
    const a=real[bin-1],b=real[bin],c=real[bin+1];
    if(b<max*.19||b<=a||b<c)continue;
    const peak=bin+.5*(a-c)/(a-2*b+c);
    const f=peak*binHz;
    if(f<90||f>1700)continue;
    let strength=b;
    for(let harmonic=2;harmonic<=5;harmonic++)strength+=peakAt(real,peak*harmonic)*(.9/harmonic);
    if(strength>best){
      best=strength;
      pitch=Math.round(69+12*Math.log2(f/440));
    }
  }
  return pitch;
}

function tempo(samples,rate){
  const hop=Math.round(rate*.01), size=Math.min(Math.floor(samples.length/hop),12000);
  if(size<600)return null;
  const flux=new Float32Array(size), real=new Float32Array(fftSize),imag=new Float32Array(fftSize);
  const maxBin=Math.min(fftSize/2,Math.round(4700*fftSize/rate));
  const previous=new Float32Array(maxBin);
  for(let frame=0;frame<size;frame++){
    spectrum(samples,frame*hop,real,imag);
    let sum=0;
    for(let bin=3;bin<maxBin;bin+=2){
      const power=Math.log1p(real[bin]*3);
      sum+=Math.max(0,power-previous[bin]);
      previous[bin]=power;
    }
    flux[frame]=sum;
  }
  const mean=flux.reduce((a,b)=>a+b,0)/size;
  let energy=0;
  for(let i=0;i<size;i++){
    flux[i]=Math.max(0,flux[i]-mean);
    energy+=flux[i]*flux[i];
  }
  if(energy<.001)return null;
  const correlations=new Float32Array(181);
  for(let lag=24;lag<correlations.length;lag++){
    let sum=0;
    for(let i=lag;i<size;i++)sum+=flux[i]*flux[i-lag];
    correlations[lag]=sum/energy;
  }
  let bestLag=0,best=0;
  for(let i=30;i<=120;i++){
    const strength=correlations[i];
    if(strength<correlations[i-1]||strength<correlations[i+1])continue;
    const approx=60*rate/(hop*i);
    const weighting=1-.22*Math.abs(Math.log2(approx/112));
    const score=(strength+.28*(correlations[i*2]??0))*weighting;
    if(score>best){best=score;bestLag=i;}
  }
  if(!bestLag||correlations[bestLag]<.12)return null;
  const a=correlations[bestLag-1],b=correlations[bestLag],c=correlations[bestLag+1];
  const refined=bestLag+(a-2*b+c<0?.5*(a-c)/(a-2*b+c):0);
  const bpm=60*rate/(hop*refined);
  // Estimate the phase near the beginning, where tempo drift is smallest.
  const phases=new Float32Array(bestLag);
  for(let i=0;i<Math.min(size,Math.round(refined*24));i++){
    const phase=Math.round(i%refined)%bestLag;
    phases[phase]+=flux[i];
  }
  let phase=0;
  for(let i=1;i<bestLag;i++)if(phases[i]>phases[phase])phase=i;
  return {bpm:Math.round(bpm*10)/10,phase:phase*hop/rate};
}

export function analyzeAudio(samples,rate,history=true){
  if(!history)return {tempo:tempo(samples,rate)};
  const duration=samples.length/rate;
  const frames=Math.min(framesMax,Math.max(1,Math.ceil(duration*12)));
  const heat=new Uint8Array(frames*bands), notes=new Uint8Array(frames);
  const real=new Float32Array(fftSize),imag=new Float32Array(fftSize);
  const binHz=rate/fftSize;
  for(let i=0;i<frames;i++){
    spectrum(samples,Math.round((i+.5)*samples.length/frames),real,imag);
    for(let band=0;band<bands;band++){
      const value=peakAt(real,hz(firstMidi+band)/binHz);
      heat[i*bands+band]=Math.min(255,Math.max(0,Math.round(255*(20*Math.log10(value/180)+68)/68)));
    }
    notes[i]=extractPitch(real,binHz);
  }
  return {heat,notes,frames,bands,firstMidi};
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=({data:{samples,rate,history}})=>{
    const result=analyzeAudio(samples,rate,history);
    self.postMessage(result,result.heat?[result.heat.buffer,result.notes.buffer]:[]);
  };
}
