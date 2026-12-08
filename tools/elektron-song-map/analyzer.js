// Анализ референса прямо в браузере: темп, такты, кик/бас по тактам, границы и роли частей.
// Аудио никуда не отправляется. Результат — разметка в словаре Raveform (intro, buildup, drop, breakdown, cooldown, outro).
window.REF=(()=>{
const SR=22050,HOP=512,FPS=SR/HOP;
const AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
const decode=(buf)=>new Promise((res,rej)=>{const c=new AC(1,1,44100);const p=c.decodeAudioData(buf,res,rej);if(p&&p.then)p.then(res,rej)});
async function band(audio,len,type,freq){
  const c=new AC(1,len,SR),s=c.createBufferSource();s.buffer=audio;let n=s;
  if(type){const f=c.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=0.707;s.connect(f);n=f}
  n.connect(c.destination);s.start();return(await c.startRendering()).getChannelData(0);
}
const frames=(x)=>{const n=Math.floor(x.length/HOP),e=new Float32Array(n);for(let i=0;i<n;i++){let s=0;const o=i*HOP;for(let j=0;j<HOP;j++){const v=x[o+j];s+=v*v}e[i]=Math.sqrt(s/HOP)}return e};
const onset=(e)=>{const o=new Float32Array(e.length);for(let i=1;i<e.length;i++)o[i]=Math.max(0,e[i]-e[i-1]);return o};
const pctl=(a,p)=>{const s=Array.from(a).sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(p*s.length))]:0};
const mean=(a,i0,i1)=>{let s=0,n=0;for(let i=Math.max(0,i0);i<Math.min(a.length,i1);i++){s+=a[i];n++}return n?s/n:0};

function tempo(o){
  let best={sc:-1};
  for(let bpm=90;bpm<=160;bpm+=0.25){
    const P=FPS*60/bpm;let top=0,ph=0;
    for(let phi=0;phi<P;phi+=1){let s=0,n=0;for(let x=phi;x<o.length;x+=P){s+=o[Math.round(x)];n++}s/=n;if(s>top){top=s;ph=phi}}
    const w=Math.exp(-0.5*((bpm-126)/28)**2);const sc=top*(0.85+0.15*w);
    if(sc>best.sc)best={sc,bpm,P,phi:ph};
  }
  let b=best.bpm;if(Math.abs(b-Math.round(b))<=0.3)b=Math.round(b);
  return{bpm:b,P:FPS*60/b,phi:best.phi};
}

function segment(F){
  const n=F.kick.length,W={kick:2,bass:2,high:1,full:1},keys=Object.keys(W);
  const D=new Array(n).fill(0);
  for(let j=4;j<=n-4;j+=4){let d=0;for(const k of keys)d+=W[k]*Math.abs(mean(F[k],j-4,j)-mean(F[k],j,j+4));D[j]=d}
  const vals=D.filter((x,j)=>j%4===0&&j>=4&&j<=n-4),thr=Math.max(0.3,pctl(vals,0.5)*2.5);
  let cuts=[];
  for(let j=4;j<=n-4;j+=4){if(D[j]>=thr&&D[j]>=(D[j-4]||0)&&D[j]>=(D[j+4]||0))cuts.push(j)}
  // включение/выключение кика — всегда граница
  const kon=j=>mean(F.kick,j,j+4)>=0.4;
  for(let j=4;j<=n-4;j+=4)if(kon(j-4)!==kon(j)&&!cuts.includes(j))cuts.push(j);
  cuts.sort((a,b)=>a-b);
  // не короче 8 тактов: из близких границ оставляем сильную
  const keep=[];for(const c of cuts){const last=keep[keep.length-1];if(last!=null&&c-last<8){if(D[c]>D[last])keep[keep.length-1]=c}else keep.push(c)}
  const b=[0,...keep.filter(c=>c>=8&&c<=n-8),n];
  return b.slice(0,-1).map((s,i)=>({s,e:b[i+1]}));
}
function label(segs,F){
  const E=s=>(mean(F.bass,s.s,s.e)+mean(F.high,s.s,s.e)+mean(F.full,s.s,s.e))/3;
  segs.forEach(s=>{s.k=mean(F.kick,s.s,s.e)>=0.4;s.en=E(s);s.bass=mean(F.bass,s.s,s.e)});
  // полный грув = кик + бас; среди полных частей самые плотные — пики, ослабленные в конце — спад
  const kicks=segs.filter(s=>s.k),maxB=Math.max(...kicks.map(s=>s.bass),0.01);
  const isDrop=s=>s.k&&s.bass>=0.75*maxB;
  const maxE=Math.max(...segs.filter(isDrop).map(s=>s.en),0.01),strong=s=>isDrop(s)&&s.en>=0.9*maxE;
  const fd=segs.findIndex(isDrop);let ls=-1;segs.forEach((s,i)=>{if(strong(s))ls=i});
  segs.forEach((s,i)=>{
    if(i===0&&!isDrop(s))s.l='intro';
    else if(i===segs.length-1&&!strong(s))s.l='outro';
    else if(!s.k)s.l='breakdown';
    else if(isDrop(s))s.l=i>ls?'cooldown':'drop';
    else if(i<fd)s.l='buildup';
    else if(i>ls)s.l='cooldown';
    else s.l=segs[i+1]&&isDrop(segs[i+1])?'buildup':'drop';
  });
  const out=[];for(const s of segs){const L=out[out.length-1];if(L&&L.l===s.l)L.b+=s.e-s.s;else out.push({l:s.l,b:s.e-s.s})}
  return out;
}
async function analyze(buf,name,progress=()=>{}){
  progress('декодирую');const audio=await decode(buf);
  const len=Math.ceil(audio.duration*SR);
  progress('фильтрую');const full=await band(audio,len),low=await band(audio,len,'lowpass',150),high=await band(audio,len,'highpass',5000);
  progress('считаю');const eF=frames(full),eL=frames(low),eH=frames(high);
  const oF=onset(eF),oL=onset(eL),o=oF.map((v,i)=>v+oL[i]);
  const {bpm,P,phi}=tempo(o);
  // сетка долей; якорь — первая доля с заметным кик-ударом
  const beats=[];for(let x=phi;x<eF.length;x+=P)beats.push(Math.round(x));
  const kAt=beats.map(f=>Math.max(oL[f-1]||0,oL[f]||0,oL[f+1]||0)),kRef=pctl(kAt,0.9)||1;
  let k0=kAt.findIndex(v=>v>0.3*kRef);if(k0<0)k0=0;const start=k0%4;
  const nb=Math.floor((beats.length-start)/4),F={kick:[],low:[],bass:[],high:[],full:[]};
  const bassAt=beats.map(f=>mean(eL,Math.round(f+P*0.45),Math.round(f+P*0.95)));
  for(let i=0;i<nb;i++){
    const b0=beats[start+i*4],b1=beats[start+i*4+4]??eF.length;
    F.kick.push(mean(kAt,start+i*4,start+i*4+4)/kRef);
    F.low.push(mean(eL,b0,b1));F.bass.push(mean(bassAt,start+i*4,start+i*4+4));F.high.push(mean(eH,b0,b1));F.full.push(mean(eF,b0,b1));
  }
  for(const k of ['low','bass','high','full']){const r=pctl(F[k],0.95)||1;F[k]=F[k].map(v=>Math.min(1.2,v/r))}
  F.kick=F.kick.map(v=>Math.min(1.2,v));
  const segs=segment(F);const sections=label(segs,F);
  const cur=F.full.map((v,i)=>(v+F.low[i]+F.high[i])/3),step=Math.max(1,Math.ceil(cur.length/96)),curve=[];
  for(let i=0;i<cur.length;i+=step)curve.push(+mean(cur,i,i+step).toFixed(3));
  return{id:Math.random().toString(36).slice(2,9),name,bpm,bars:nb,secs:+audio.duration.toFixed(1),sections,curve,style:null};
}
return{analyze};
})();
