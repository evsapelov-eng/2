// Конструктор формы трека. Данные — data.js (LIB, ARCH, MODEL, ROLES, EL, STYLES).
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,9);
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const fmt=s=>{s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const secs=(bars,bpm)=>bars*240/bpm;
const pick=(arr,r)=>arr[Math.floor(r()*arr.length)];
const wpick=(obj,r,temp=1)=>{const ks=Object.keys(obj),w=ks.map(k=>Math.pow(obj[k],1/temp)),s=w.reduce((a,b)=>a+b,0);let x=r()*s;for(let i=0;i<ks.length;i++){x-=w[i];if(x<=0)return ks[i]}return ks[ks.length-1]};
const ELK=Object.keys(EL);
const DATA='Из реальных треков';
window.FORM={}; // для тестов
let S=null;

// ---------- нормы ----------
const r4=a=>a.map(x=>Math.round(x/4)*4);
const mk=(g,src,name)=>{const n=MODEL[g].norm;return{src,name,min:n.minutes,intro:r4(n.intro),outro:r4(n.outro),groove:n.groove,brk:n.brk,brkBars:r4(n.brkBars),nbrk:[1,3]}};
const NORM={
 m:mk('m','746 треков техно и тек-хауса из DJ-миксов (Raveform)','техно'),
 o:mk('o','178 треков мелодик и дип-хауса из DJ-миксов (Raveform)','мелодик'),
 e:{src:'Discogs: Experimental + Techno/IDM',name:'эксперимент',min:[3.62,4.72,6.12]}};
const pct=x=>Math.round(x*100)+' %',rg=a=>Math.round(a[0]*100)+'–'+Math.round(a[2]*100)+' %';
// В реальных треках последний брейк чаще длиннее первого (research/README.md)
const LASTBRK=(()=>{let a=0,b=0,c=0;for(const g of ['m','o']){const s=MODEL[g].first_vs_last_break;if(s){a+=s.last_longer;b+=s.first_longer;c+=s.same}}const n=a+b+c||1;return{last:Math.round(a/n*100),first:Math.round(b/n*100)}})();

// ---------- мои референсы: нормы и модель ----------
const RLAB={intro:'Интро',buildup:'Нарастание',drop:'Полный грув',breakdown:'Брейк',cooldown:'Спад',outro:'Аутро',bridge:'Перемычка'};
const RCOL={intro:'intro',buildup:'tension',drop:'groove',breakdown:'brk',cooldown:'strip',outro:'outro',bridge:'shift'};
const qi=(a,p)=>{a=[...a].sort((x,y)=>x-y);if(!a.length)return 0;const x=(a.length-1)*p,i=Math.floor(x);return a[i]+(a[Math.min(a.length-1,i+1)]-a[i])*(x-i)};
const q3=a=>[qi(a,.25),qi(a,.5),qi(a,.75)];
function refStats(refs){
  const R={min:[],intro:[],outro:[],groove:[],brk:[],brkBars:[],nbrk:[]},trans={},lens={};
  const add=(o,a,b,w=1)=>{(o[a]=o[a]||{})[b]=(o[a][b]||0)+w};
  for(const r of refs){
    const M=r.sections.filter(x=>x.b>0);if(M.length<2)continue;
    const T=M.reduce((a,x)=>a+x.b,0);let at=0;const st=M.map(x=>{const v=at;at+=x.b;return v});
    R.min.push(T*240/r.bpm/60);R.intro.push(M[0].l==='intro'?M[0].b:0);R.outro.push(M[M.length-1].l==='outro'?M[M.length-1].b:0);
    const d=M.findIndex(x=>x.l==='drop');if(d>=0)R.groove.push(st[d]/T);
    const bk=M.map((x,i)=>x.l==='breakdown'?i:-1).filter(i=>i>=0);R.nbrk.push(bk.length);
    if(bk.length){const m=bk.reduce((a,i)=>M[i].b>M[a].b?i:a);R.brk.push(st[m]/T);R.brkBars.push(M[m].b)}
    const seq=['^',...M.map(x=>x.l),'$'];seq.slice(1).forEach((b,i)=>add(trans,seq[i],b));
    M.forEach(x=>add(lens,x.l,Math.max(8,Math.round(x.b/8)*8)));
  }
  return{R,trans,lens,n:refs.length};
}
const myRefs=st=>(S&&S.refs||[]).filter(r=>r.style===st);
const useMine=st=>!!(S&&S.mine&&S.mine[st])&&myRefs(st).length>=3;
function normOf(st){
  const base=NORM[st];if(!useMine(st))return base;
  const {R}=refStats(myRefs(st)),r4=a=>a.map(x=>Math.round(x/4)*4);
  return{src:`ваши референсы (${myRefs(st).length})`,name:'ваши референсы',mine:true,min:q3(R.min),intro:r4(q3(R.intro)),outro:r4(q3(R.outro)),
    groove:R.groove.length?q3(R.groove):base.groove||[.17,.23,.3],brk:R.brk.length?q3(R.brk):base.brk||[.4,.47,.54],brkBars:R.brkBars.length?r4(q3(R.brkBars)):base.brkBars||[16,24,32],
    nbrk:[Math.round(qi(R.nbrk,.1)),Math.round(qi(R.nbrk,.9))]};
}
// Модель генератора: данные Raveform, а при включённых «моих нормах» — вперемешку с референсами (вес референсов выше)
function modelOf(st){
  const base=MODEL[st==='e'?'all':st];if(!useMine(st))return base;
  const mine=refStats(myRefs(st)),mix=(A,B,w)=>{const o={};for(const k of new Set([...Object.keys(A||{}),...Object.keys(B||{})])){
    const a=A?.[k]||{},b=B?.[k]||{},sa=Object.values(a).reduce((x,y)=>x+y,0)||1,sb=Object.values(b).reduce((x,y)=>x+y,0)||1;o[k]={};
    for(const j of new Set([...Object.keys(a),...Object.keys(b)]))o[k][j]=(a[j]||0)/sa+w*(b[j]||0)/sb}return o};
  return{...base,trans:mix(base.trans,mine.trans,2),lens:mix(base.lens,mine.lens,2)};
}

// ---------- библиотека ----------
const libFor=(t,st)=>{const a=LIB.map((e,k)=>k).filter(k=>LIB[k].t===t&&LIB[k].s.includes(st));return a.length?a:LIB.map((e,k)=>k).filter(k=>LIB[k].t===t)};
function mkBlock(t,e,st,r,avoid){let ks=libFor(t,st);if(ks.length>1&&avoid!=null)ks=ks.filter(k=>k!==avoid);const k=pick(ks,r);return{id:uid(),k,t,e,bars:pick(LIB[k].b,r),lock:false,notes:''}}

// ---------- связность: что звучит в каждой части ----------
// Состав выводится из последовательности ролей: элементы накапливаются, уходят и возвращаются.
function computeEls(B,style){
  const intro=new Set(),out=[];let prev=new Set();
  const has=(s,...k)=>k.forEach(x=>s.add(x));
  B.forEach((b,i)=>{
    let s=new Set();
    switch(b.t){
      case 'intro': s=new Set((LIB[b.k]?.el||'KHT').split(''));break;
      case 'pulse': s=new Set([...prev].filter(x=>x!=='B'));has(s,'K','H');break;
      case 'groove': s=new Set(['K','B','H','P',...[...prev].filter(x=>x==='T'||x==='A')]);break;
      case 'layer':{s=new Set(prev);has(s,'K','B','H');const nw=['P','T','A','F'].find(x=>!intro.has(x)&&!s.has(x));if(nw)s.add(nw);else s.add('P');break}
      case 'motif': s=new Set(prev);has(s,'K','B','H','M');s.delete('F');break;
      case 'shift': s=new Set(prev);has(s,'K','B');break;
      case 'tension': s=new Set([...prev].filter(x=>x!=='B'));has(s,'K','H','F');if(style==='o')s.add('A');break;
      case 'ret': s=new Set(['K','B','H','P',...[...intro].filter(x=>x==='M'||x==='A'||x==='T')]);break;
      case 'peak': s=new Set([...intro,'K','B','H','P','F']);if(style!=='o'||intro.has('M'))s.add('M');break;
      case 'brk':{s=new Set([...intro].filter(x=>x==='M'||x==='A'||x==='T'));if(!s.size)has(s,'A','T');if(style==='m'){s.add('H');s.add('F')}break}
      case 'strip': s=new Set(['K','B','H','P']);break;
      case 'outro': s=new Set(style==='o'?['A','T']:style==='e'?['T','F']:['K','H','T']);break;
      default: s=new Set(prev);
    }
    s.forEach(x=>intro.add(x));out.push(s);prev=s;
  });
  return out;
}
const elStr=s=>ELK.filter(k=>s.has(k)).join('');

// ---------- анализ и сверка с нормой ----------
function analyze(t){
  const B=t.blocks,E=computeEls(B,t.style),total=B.reduce((a,b)=>a+b.bars,0)||1;let at=0;const st=B.map(b=>{const s=at;at+=b.bars;return s});
  let intro=0;for(const b of B){if(b.t==='intro')intro+=b.bars;else break}
  let outro=0;for(const b of [...B].reverse()){if(b.t==='outro')outro+=b.bars;else break}
  const gi=E.findIndex(s=>s.has('K')&&s.has('B'));
  const fk=E.findIndex(s=>s.has('K'));let lk=-1;E.forEach((s,i)=>{if(s.has('K'))lk=i});
  const runs=[];let cur=null;
  B.forEach((b,i)=>{if(fk>=0&&i>fk&&i<lk&&!E[i].has('K')){if(!cur){cur={i0:i,i1:i,bars:0};runs.push(cur)}cur.i1=i;cur.bars+=b.bars}else cur=null});
  const main=runs.reduce((m,r)=>!m||r.bars>m.bars?r:m,null);
  return{E,total,st,intro,outro,gi,gpos:gi>=0?st[gi]/total:null,runs,main,mpos:main?st[main.i0]/total:null,m8:B.every(b=>b.bars%8===0)};
}
function checks(t,A=analyze(t)){
  const N=normOf(t.style),out=[];if(!N)return out;
  const sec=secs(A.total,t.bpm),add=(ok,txt,norm)=>out.push({ok,txt,norm}),mm=m=>fmt(m*60);
  add(sec>=N.min[0]*60&&sec<=N.min[2]*60,'длина '+fmt(sec),mm(N.min[0])+'–'+mm(N.min[2]));
  if(!N.intro)return out;
  add(A.intro>=N.intro[0]&&A.intro<=N.intro[2],A.intro?'интро '+A.intro+' т':'без интро',N.intro[0]+'–'+N.intro[2]+' т');
  if(A.gpos!=null)add(A.gpos>=N.groove[0]-.02&&A.gpos<=N.groove[2]+.02,'полный грув на '+pct(A.gpos),rg(N.groove));
  else add(false,'нет полного грува (кик + бас)','');
  add(A.runs.length>=N.nbrk[0]&&A.runs.length<=N.nbrk[1],'брейков: '+A.runs.length,N.nbrk[0]+'–'+N.nbrk[1]);
  if(A.main){add(A.mpos>=N.brk[0]-.02&&A.mpos<=N.brk[2]+.02,'главный брейк на '+pct(A.mpos),rg(N.brk));
    add(A.main.bars>=N.brkBars[0]&&A.main.bars<=N.brkBars[2],'главный брейк '+A.main.bars+' т',N.brkBars[0]+'–'+N.brkBars[2]+' т')}
  add(A.outro>=N.outro[0]&&A.outro<=N.outro[2],A.outro?'аутро '+A.outro+' т':'без аутро',N.outro[0]+'–'+N.outro[2]+' т');
  add(A.m8,A.m8?'части кратны 8 тактам':'есть части не кратные 8','');
  return out;
}

// ---------- подгонка длины ----------
function fitBars(blocks,T){
  const step=T.style==='e'?4:8,target=Math.round(T.min*T.bpm/4);let g=0;
  const sum=()=>blocks.reduce((a,b)=>a+b.bars,0);
  const body=['groove','layer','peak','ret','shift','motif'],rest=['tension','strip','pulse'];
  const ok=(b,types)=>!b.lock&&!b._f&&types.includes(b.t);
  while(Math.abs(sum()-target)>=step&&g++<500){const grow=sum()<target;let c=[];
    for(const [types,cap] of [[body,64],[body,128],[[...body,...rest],128],[[...body,...rest,'brk'],128],[[...body,...rest,'brk','intro','outro'],256]]){
      c=blocks.filter(b=>ok(b,types)&&(grow?b.bars<cap:b.bars>step));if(c.length)break}
    if(!c.length)break;
    const b=c.reduce((m,x)=>grow?(x.bars<m.bars?x:m):(x.bars>m.bars?x:m));b.bars+=grow?step:-step}
}

// ---------- генератор по реальным трекам ----------
const ENERGY={intro:2,pulse:3,groove:3,layer:3,motif:4,shift:3,ret:4,tension:4,peak:5,brk:2,strip:3,outro:2};
function sampleSeq(M,r,temp){
  for(let tries=0;tries<50;tries++){
    const seq=[];let cur='^';
    while(seq.length<16){const nx=wpick(M.trans[cur]||{'$':1},r,temp);if(nx==='$')break;seq.push(nx);cur=nx}
    if(seq.length>=4)return seq;
  }
  return ['intro','buildup','drop','breakdown','drop','outro'];
}
function rolesFor(seq,style,r){
  const drops=seq.map((x,i)=>x==='drop'?i:-1).filter(i=>i>=0);
  const fb=seq.indexOf('breakdown');
  const after=drops.filter(i=>fb>=0&&i>fb);
  let peak=-1;
  if(drops.length>1){const cand=after.length?after:drops.slice(1);peak=cand[Math.floor(cand.length*0.5)]??cand[cand.length-1]}
  let motif=false,firstDrop=true;
  return seq.map((x,i)=>{
    if(x==='intro')return'intro';
    if(x==='buildup')return drops.some(d=>d<i)?'tension':'pulse';
    if(x==='breakdown')return'brk';
    if(x==='cooldown')return'strip';
    if(x==='outro')return'outro';
    if(x==='bridge')return'shift';
    if(x==='drop'){
      if(firstDrop){firstDrop=false;return'groove'}
      if(i===peak)return'peak';
      if(!motif&&style!=='e'&&i<peak){motif=true;return'motif'}
      if(seq[i-1]==='breakdown')return'ret';
      return style==='o'?pick(['shift','layer'],r):pick(['layer','layer','shift'],r);
    }
    return'groove';
  });
}
function genData(T,r,bold){
  const M=modelOf(T.style),temp=1+2*bold,step=T.style==='e'?4:8;
  const seq=sampleSeq(M,r,temp),roles=rolesFor(seq,T.style,r);
  const blocks=seq.map((lab,i)=>{
    const t=roles[i];let e=ENERGY[t];if(T.style==='o'&&(t==='intro'||t==='outro'))e=1;
    const b=mkBlock(t,e,T.style,r);
    const h=M.lens[lab];let bars=h?+wpick(h,r,temp):16;
    if(T.style==='e')bars=Math.max(4,Math.round(bars*(0.6+r()*0.8)/4)*4);
    b.bars=Math.max(step,bars);b.src=lab;return b});
  blocks.filter(b=>b.t==='brk'&&b.bars>=32).forEach(b=>b.e=1);
  return blocks;
}
function genTemplate(T,r){
  const A=ARCH[T.style][T.arch];return A.s.map(([t,e])=>mkBlock(t,e,T.style,r));
}
// Подгонка интро/аутро/главного брейка под норму (только для шаблонов)
function normFit(T,r){
  const N=normOf(T.style);if(!N||!N.intro)return;const B=T.blocks,r8=x=>Math.max(8,Math.round(x/8)*8);
  const ib=[];for(const b of B){if(b.t==='intro')ib.push(b);else break}
  if(ib.length){const tot=r8(pick(N.intro,r));ib.forEach(b=>{if(!b.lock){b.bars=r8(tot/ib.length);b._f=1}})}
  const ob=B[B.length-1];if(ob&&ob.t==='outro'&&!ob.lock){ob.bars=r()<.65?16:32;ob._f=1}
  const A=analyze(T);if(A.runs.length){const mid=(N.brk[0]+N.brk[2])/2;
    const Mr=A.runs.reduce((m,x)=>Math.abs(A.st[x.i0]/A.total-mid)<Math.abs(A.st[m.i0]/A.total-mid)?x:m);
    const tot=r8(pick(N.brkBars,r)),n=Mr.i1-Mr.i0+1;
    for(let i=Mr.i0;i<=Mr.i1;i++)if(!B[i].lock){B[i].bars=r8(tot/n);B[i]._f=1}
    for(const x of A.runs)if(x!==Mr)for(let i=x.i0;i<=x.i1;i++)if(!B[i].lock){B[i].bars=Math.max(8,Math.min(B[i].bars,r8(tot/2)));B[i]._f=1}}
}
// Типичность формы: доля пройденных проверок нормы. Смелость задаёт, насколько далеко от нормы уходить.
function typicality(t){const c=checks(t);return c.length?c.filter(x=>x.ok).length/c.length:1}
function generate(T,keepLocked){
  const r=rng(T.seed=(T.seed||1)+977),bold=(T.bold??30)/100,dataMode=T.arch===DATA;
  const base=T.blocks,locked=keepLocked&&base.some(b=>b.lock);
  const want=1-0.75*bold;let best=null,bs=1e9;
  const N=dataMode&&!locked?160:14;
  for(let k=0;k<N;k++){
    let bl;
    if(locked)bl=base.map(b=>b.lock?b:Object.assign(mkBlock(b.t,b.e,T.style,r,b.k),{bars:b.bars,notes:b.notes}));
    else bl=dataMode?genData(T,r,bold):genTemplate(T,r);
    const C={...T,blocks:bl};if(!dataMode&&!locked)normFit(C,r);fitBars(bl,C);bl.forEach(b=>delete b._f);
    const ty=typicality(C),sc=dataMode?Math.abs(ty-want)+r()*0.08:-ty;
    if(sc<bs){bs=sc;best=bl}
  }
  T.blocks=best;
}
function newTrack(name,style){const T={id:uid(),name,style,arch:DATA,bold:30,min:Math.round(normOf(style).min[1]*2)/2,bpm:style==='o'?122:style==='e'?118:128,seed:Math.floor(Math.random()*1e6),blocks:[]};generate(T);return T}

// ---------- состояние ----------
const LS='track-form-builder-v1';let hist=[],sel=null,dbDoc=null,saveT,showAll=false;
try{S=JSON.parse(localStorage.getItem(LS))}catch(e){}
if(!S||!S.tracks||!S.tracks.length){S={tracks:[],ti:0,t:0,refs:[],mine:{}};S.tracks.push(newTrack('Новый трек','m'))}
S.refs=S.refs||[];S.mine=S.mine||{};
for(const t of S.tracks){if(!ARCH[t.style][t.arch])t.arch=DATA;if(t.bold==null)t.bold=30}
const T=()=>S.tracks[S.ti]||S.tracks[0];
function save(){S.t=Date.now();try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}clearTimeout(saveT);saveT=setTimeout(async()=>{if(dbDoc)try{await dbDoc.set({json:JSON.stringify(S),t:S.t})}catch(e){}},1200)}
function snap(){hist.push(JSON.stringify(S));if(hist.length>80)hist.shift()}
function change(fn){snap();fn();save();render()}
(async()=>{try{const user=await window.claude?.use?.('user'),db=await window.claude?.use?.('db');if(!user||!db)return;const id=await user.id();if(!id)return;
  dbDoc=db.collection('data/users/'+id).doc('form');const sn=await dbDoc.get();const d=sn&&(sn.data?sn.data():sn);
  if(d&&d.json&&d.t>(S.t||0)){S=JSON.parse(d.json);S.refs=S.refs||[];S.mine=S.mine||{};showView();note('Загружено с другого устройства')}}catch(e){}})();
function note(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(note.t);note.t=setTimeout(()=>el.classList.remove('on'),1800)}

// ---------- отрисовка ----------
const col=t=>`var(--c-${t})`;
function trackGrad(g,lo,hi,a,b){const f=x=>((x-lo)/(hi-lo)*100).toFixed(1)+'%';g.style.setProperty('--trk',`linear-gradient(to right,var(--line) ${f(a)},var(--zone) ${f(a)},var(--zone) ${f(b)},var(--line) ${f(b)})`)}
function render(){
  const t=T();if(!t.blocks.find(b=>b.id===sel))sel=t.blocks[0]?.id;
  const A=analyze(t),N=normOf(t.style);
  $('#tName').value=t.name;
  $('#tSel').innerHTML=S.tracks.map((x,i)=>`<option value="${i}"${i==S.ti?' selected':''}>${esc(x.name)}</option>`).join('');
  $('#gStyle').innerHTML=Object.entries(STYLES).map(([k,v])=>`<option value="${k}"${k===t.style?' selected':''}>${v}</option>`).join('');
  $('#gArch').innerHTML=[DATA,...Object.keys(ARCH[t.style])].map(k=>`<option${k===t.arch?' selected':''}>${esc(k)}</option>`).join('');
  $('#gArch').title=t.arch===DATA?`Форма собирается по тому, как устроены ${MODEL[t.style==='e'?'all':t.style].n} реальных треков из DJ-миксов`:ARCH[t.style][t.arch]?.d||'';
  $('#boldL').hidden=t.arch!==DATA;$('#gBold').value=t.bold;$('#boldV').textContent=t.bold<25?'норма':t.bold<60?'чуть смелее':t.bold<85?'смело':'эксперимент';
  $('#gMin').value=t.min;$('#gBpm').value=t.bpm;$('#lenV').textContent=fmt(t.min*60);
  trackGrad($('#gMin'),3,12,N.min[0],N.min[2]);$('#gMin').title='Зелёная зона — обычная длина ('+fmt(N.min[0]*60)+'–'+fmt(N.min[2]*60)+')';
  $('#gCmp').hidden=!S.refs.length;
  $('#gCmp').innerHTML=`<option value="">Сравнить с…</option>`+S.refs.map(r=>`<option value="${r.id}"${r.id===t.cmp?' selected':''}>${esc(r.name)}</option>`).join('');
  $('#sum').textContent=`${fmt(secs(A.total,t.bpm))} · ${A.total} тактов`;
  $('#formIn').style.setProperty('--mw',Math.max(600,t.blocks.length*92)+'px');
  $('#cubes').innerHTML=t.blocks.map(b=>`<button class="cube${b.id===sel?' sel':''}" style="--f:${b.bars};--col:${col(b.t)}" data-sel="${b.id}"><b>${b.lock?'● ':''}${esc(LIB[b.k].n)}</b><small>${b.bars} т</small></button>`).join('');
  const ch=checks(t,A),okn=ch.filter(c=>c.ok).length,vis=showAll?ch:ch.filter(c=>!c.ok);
  $('#norm').innerHTML=`<span class="h">${okn===ch.length?'✓ Форма в норме':'Сверка с нормой'} (${esc(N.name)}): ${okn} из ${ch.length}</span>`+vis.map(c=>c.ok?`<span class="c ok">✓ ${esc(c.txt)}</span>`:`<span class="c no">${esc(c.txt)}${c.norm?` <i>· обычно ${esc(c.norm)}</i>`:''}</span>`).join('')+(t.style==='e'?'<span class="h">У эксперимента нормы формы нет — только длина.</span>':`<button class="more" id="nAll">${showAll?'скрыть':'подробнее'}</button>`);
  $('#norm').title='Источник: '+N.src;
  drawCurve(A);renderDet(A);
}
function drawCurve(A){
  const s=$('#curve'),t=T();const W=s.clientWidth,H=s.clientHeight;if(!W)return;A=A||analyze(t);
  const cs=[...document.querySelectorAll('#cubes .cube')];
  const pts=t.blocks.map((b,i)=>[cs[i]?cs[i].offsetLeft+cs[i].offsetWidth/2:0,H-6-(b.e-1)/4*(H-24)]);
  if(!pts.length){s.innerHTML='';return}
  const all=[[0,pts[0][1]],...pts,[W,pts[pts.length-1][1]]];
  let d=`M${all[0][0]},${all[0][1]}`;for(let i=1;i<all.length;i++){const [x0,y0]=all[i-1],[x1,y1]=all[i];const mx=(x0+x1)/2;d+=` C${mx},${y0} ${mx},${y1} ${x1},${y1}`}
  const N=normOf(t.style);
  const xAt=f=>{const bar=f*A.total;for(let i=0;i<t.blocks.length;i++){const b=t.blocks[i],c=cs[i];if(c&&bar<=A.st[i]+b.bars)return c.offsetLeft+(bar-A.st[i])/b.bars*c.offsetWidth}return W};
  const narrow=W<520;
  const band=(r,label,c)=>{const x0=xAt(r[0]),x1=xAt(r[2]);return`<rect x="${x0}" y="0" width="${Math.max(2,x1-x0)}" height="${H}" fill="${c}" opacity=".13" rx="4"/><text x="${x0+4}" y="13" font-size="12" fill="var(--mute)">${label}</text>`};
  const bands=N.groove?band(N.groove,narrow?'грув':'обычно здесь грув','var(--c-groove)')+band(N.brk,narrow?'брейк':'обычно здесь брейк','var(--c-brk)'):'';
  let ov='';const R=t.cmp&&(S.refs||[]).find(r=>r.id===t.cmp);
  if(R&&R.curve&&R.curve.length>1){const c=R.curve,mx=Math.max(...c)||1,mn=Math.min(...c);
    ov=`<path d="${c.map((v,i)=>(i?'L':'M')+(i/(c.length-1)*W).toFixed(1)+','+(H-6-(v-mn)/(mx-mn||1)*(H-24)).toFixed(1)).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 4" opacity=".55"/><text x="${W-4}" y="${H-4}" text-anchor="end" font-size="12" fill="var(--mute)">- - ${esc(R.name)}</text>`}
  s.innerHTML=bands+ov+`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".25"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>
  <path d="${d} L${W},${H} L0,${H} Z" fill="url(#g)"/><path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.5"/>`;
}
const ro=new ResizeObserver(()=>drawCurve());ro.observe($('#curve'));

// Связи части с остальной формой: что впервые, что возвращается, роль в истории
function links(t,i,A){
  const B=t.blocks,E=A.E,b=B[i],p=E[i-1]||new Set(),cur=E[i],out=[];
  const chips=[];
  ELK.forEach(k=>{
    if(cur.has(k)&&!p.has(k)){
      let last=-1;for(let j=i-1;j>=0;j--)if(E[j].has(k)){last=j;break}
      chips.push(`<span class="p">+ ${EL[k].toLowerCase()}${last<0?' · впервые':` · снова, звучал в части ${last+1}`}</span>`)
    }else if(!cur.has(k)&&p.has(k))chips.push(`<span class="m">− ${EL[k].toLowerCase()}</span>`);
  });
  const brks=B.map((x,j)=>x.t==='brk'?j:-1).filter(j=>j>=0),k=brks.indexOf(i);
  const prevOf=role=>{for(let j=i-1;j>=0;j--)if(B[j].t===role)return j;return -1};
  const isMain=A.main&&i>=A.main.i0&&i<=A.main.i1;
  if(b.t==='brk'&&brks.length>1&&k===0&&isMain&&B[brks[brks.length-1]].bars<b.bars)out.push(`Этот брейк длиннее последнего — в реальных треках чаще наоборот (${LASTBRK.first} % против ${LASTBRK.last} %). Если так задумано, сделайте последний брейк короче и резче.`);
  else if(b.t==='brk'&&brks.length>1&&k===0)out.push(`Первый из ${brks.length} брейков. В реальных треках последний брейк чаще длиннее первого (${LASTBRK.last} % против ${LASTBRK.first} %) — приберегите глубину на потом.`);
  if(b.t==='brk'&&brks.length>1&&k===brks.length-1)out.push(`Последний брейк — место для самой глубокой паузы трека.`);
  if(b.t==='ret'){const j=prevOf('brk');if(j>=0)out.push(`Ответ на брейк в части ${j+1}: верните то, чего там не хватало.`)}
  if(b.t==='peak')out.push('Самая плотная точка трека; дальше только спад.');
  if(b.t==='strip'){const j=prevOf('peak');if(j>=0)out.push(`Спад после кульминации в части ${j+1}.`)}
  if(b.t==='tension'&&B[i+1])out.push(`Готовит часть ${i+2} «${LIB[B[i+1].k].n}».`);
  if(b.t==='motif'){const later=B.slice(i+1).filter((x,j)=>E[i+1+j].has('M')).length;if(later)out.push(`Мотив отсюда звучит ещё в ${later} ${later===1?'части':'частях'} — сделайте его запоминающимся.`)}
  const N=normOf(t.style);
  if(N.intro){
    if(b.t==='intro'&&i===0)out.push(`Интро ${N.mine?'в ваших референсах':'в '+N.name+'е'} обычно ${N.intro[0]}–${N.intro[2]} тактов: диджею нужно время свести трек.`);
    else if(i===A.gi)out.push(`Здесь входит полный грув (кик + бас). Обычно это ${rg(N.groove)} длины трека, у вас ${pct(A.gpos)}.`);
    else if(A.main&&i>=A.main.i0&&i<=A.main.i1)out.push(`Это главный брейк. Обычно он на ${rg(N.brk)} длины и длится ${N.brkBars[0]}–${N.brkBars[2]} тактов; у вас ${pct(A.mpos)} и ${A.main.bars} т.`);
    else if(b.t==='outro'&&i===B.length-1)out.push('Аутро обычно 16 тактов, реже 32 — под сведение.');
  }
  return{chips:chips.join(' &nbsp; '),notes:out};
}
function renderDet(A){
  const t=T();A=A||analyze(t);const i=t.blocks.findIndex(b=>b.id===sel);const b=t.blocks[i];
  if(!b){$('#det').innerHTML='<p>Нажмите «Новая форма».</p>';return}
  const L=LIB[b.k],E=A.E[i],at=A.st[i],lk=links(t,i,A);
  const items=L.h.filter(x=>!x.startsWith('M:')||E.has('M')).map(x=>x.replace(/^M:/,''));
  $('#det').style.setProperty('--col',col(b.t));
  $('#det').innerHTML=`<div class="when">${ROLES[b.t]} · часть ${i+1} из ${t.blocks.length} · ${fmt(secs(at,t.bpm))}–${fmt(secs(at+b.bars,t.bpm))}</div>
   <h2>${esc(L.n)}</h2><p class="drama">${esc(L.r)}</p>
   ${lk.notes.length?`<div class="links">${lk.notes.map(x=>`<p>${esc(x)}</p>`).join('')}</div>`:''}
   ${lk.chips?`<p class="chg">${lk.chips}</p>`:''}
   <div class="cols"><div><h3>Что происходит</h3><ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}<li>${esc(L.x)}</li></ul>
    <h3 style="margin-top:16px">На машине</h3><ul>${L.i.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
   <div><h3>Звучит</h3><p class="els">${ELK.filter(k=>E.has(k)).map(k=>EL[k].toLowerCase()).join(', ')}</p>
    <h3>Мои заметки</h3><textarea id="notes" placeholder="Что у меня здесь звучит">${esc(b.notes)}</textarea></div></div>
   <div class="tools"><button data-a="idea">Другой вариант</button><button data-a="lock">${b.lock?'Открепить':'Закрепить'}</button>
    <button data-a="less" aria-label="Короче">−8</button><span>${b.bars} тактов</span><button data-a="more" aria-label="Длиннее">+8</button>
    <button data-a="rm">Удалить</button></div>`;
}

// ---------- действия ----------
$('#cubes').addEventListener('click',e=>{const c=e.target.closest('[data-sel]');if(!c)return;sel=c.dataset.sel;render();if(innerWidth<760)$('#det').scrollIntoView({behavior:'smooth',block:'start'})});
$('#det').addEventListener('click',e=>{
  const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;const t=T();const i=t.blocks.findIndex(b=>b.id===sel);const b=t.blocks[i];const r=rng(Date.now()%1e6);
  ({lock:()=>change(()=>b.lock=!b.lock),
    idea:()=>change(()=>{b.k=mkBlock(b.t,b.e,t.style,r,b.k).k}),
    less:()=>b.bars>4&&change(()=>b.bars=Math.max(4,b.bars-8)),more:()=>change(()=>b.bars+=8),
    rm:()=>t.blocks.length>1&&change(()=>t.blocks.splice(i,1))})[a]?.();
});
$('#det').addEventListener('change',e=>{const b=T().blocks.find(x=>x.id===sel);if(e.target.id==='notes')change(()=>b.notes=e.target.value)});
$('#norm').addEventListener('click',e=>{if(e.target.id==='nAll'){showAll=!showAll;render()}});
$('#gCmp').onchange=e=>change(()=>T().cmp=e.target.value||null);
$('#gGo').onclick=()=>change(()=>generate(T(),true));
$('#gStyle').onchange=e=>change(()=>{const t=T();t.style=e.target.value;if(!ARCH[t.style][t.arch])t.arch=DATA;t.min=Math.round(normOf(t.style).min[1]*2)/2;if(t.style==='e'&&t.bold<50)t.bold=60;if(t.style==='o')t.bpm=Math.min(t.bpm,124);generate(t,false)});
$('#gArch').onchange=e=>change(()=>{T().arch=e.target.value;generate(T(),false)});
$('#gBold').addEventListener('input',e=>{$('#boldV').textContent=+e.target.value<25?'норма':+e.target.value<60?'чуть смелее':+e.target.value<85?'смело':'эксперимент'});
$('#gBold').addEventListener('change',e=>change(()=>{const t=T();t.bold=+e.target.value;generate(t,true)}));
const lenStart=()=>snap();
$('#gMin').addEventListener('pointerdown',lenStart);
$('#gMin').addEventListener('keydown',e=>{if(e.key.startsWith('Arrow'))lenStart()});
$('#gMin').addEventListener('input',e=>{const t=T();t.min=+e.target.value;fitBars(t.blocks,t);save();render()});
$('#gBpm').onchange=e=>change(()=>{const t=T();t.bpm=Math.max(60,Math.min(180,+e.target.value||126));fitBars(t.blocks,t)});
$('#tName').onchange=e=>change(()=>T().name=e.target.value.trim()||'Без названия');
$('#tSel').onchange=e=>{S.ti=+e.target.value;sel=null;save();render()};
$('#tNew').onclick=()=>change(()=>{S.tracks.push(newTrack('Трек '+(S.tracks.length+1),T().style));S.ti=S.tracks.length-1;sel=null});
$('#undo').onclick=undo;
function undo(){const p=hist.pop();if(!p)return note('Нечего отменять');S=JSON.parse(p);save();showView();note('Отменено')}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='z'&&!/INPUT|TEXTAREA/.test(e.target.tagName)){e.preventDefault();undo()}});
$('#del').onclick=()=>{const d=$('#dlg');d.innerHTML=`<h2>Удалить «${esc(T().name)}»?</h2><p>Можно вернуть кнопкой ↶.</p><div class="tools"><button class="pri" id="y">Удалить</button><button id="n">Оставить</button></div>`;d.showModal();
  $('#n').onclick=()=>d.close();$('#y').onclick=()=>{d.close();change(()=>{S.tracks.splice(S.ti,1);if(!S.tracks.length)S.tracks.push(newTrack('Новый трек','m'));S.ti=0;sel=null})}};
$('#copy').onclick=async()=>{const t=T(),A=analyze(t);
  const txt=`${t.name} — ${STYLES[t.style]}, «${t.arch}», ${t.bpm} BPM, ${fmt(secs(A.total,t.bpm))}\n\n`+t.blocks.map((b,i)=>{const L=LIB[b.k];return`${i+1}. ${ROLES[b.t]}: ${L.n} — ${b.bars} т (с ${fmt(secs(A.st[i],t.bpm))}), энергия ${b.e}\n   ${L.r}\n   Звучит: ${ELK.filter(k=>A.E[i].has(k)).map(k=>EL[k].toLowerCase()).join(', ')}${b.notes?'\n   Заметки: '+b.notes:''}`}).join('\n\n');
  try{await navigator.clipboard.writeText(txt);note('Форма скопирована')}catch(e){const d=$('#dlg');d.innerHTML=`<textarea readonly style="min-height:300px">${esc(txt)}</textarea><button id="n">Закрыть</button>`;d.showModal();$('#n').onclick=()=>d.close()}};
// ---------- экран «Референсы» ----------
const view=()=>location.hash==='#refs'?'refs':'track';
function showView(){const v=view();$('#vRefs').hidden=v!=='refs';$('#vTrack').hidden=v!=='track';$('#nRefs').classList.toggle('on',v==='refs');$('#nTrack').classList.toggle('on',v==='track');if(v==='refs')renderRefs();else render()}
addEventListener('hashchange',showView);
let openRef=null;
const RLABS=['intro','buildup','drop','breakdown','cooldown','outro'];
function renderRefs(){
  const L=$('#rList');
  L.innerHTML=S.refs.length?S.refs.map(r=>{const T=r.sections.reduce((a,x)=>a+x.b,0)||1,o=openRef===r.id;
    return`<div class="ref" data-r="${r.id}"><div class="hd"><b>${esc(r.name)}</b><span>${r.bpm} BPM · ${fmt(T*240/r.bpm)} · ${T} тактов</span>
      <select data-f="style" aria-label="Стиль"><option value="">стиль?</option>${Object.entries(STYLES).map(([k,v])=>`<option value="${k}"${k===r.style?' selected':''}>${v}</option>`).join('')}</select>
      <button data-f="edit">${o?'Готово':'Поправить'}</button><button data-f="rm" aria-label="Удалить">✕</button></div>
      <div class="strip">${r.sections.map(x=>`<i style="--f:${x.b};--col:${col(RCOL[x.l]||'shift')}" title="${RLAB[x.l]||x.l} · ${x.b} т"></i>`).join('')}</div>
      <div class="lg">${r.sections.map((x,i)=>`<span><i style="--col:${col(RCOL[x.l]||'shift')}"></i>${i+1}. ${RLAB[x.l]||x.l} ${x.b}</span>`).join('')}</div>
      ${o?`<div class="segs">${r.sections.map((x,i)=>`<span class="n">${i+1}</span><select data-f="l" data-i="${i}">${RLABS.map(l=>`<option value="${l}"${l===x.l?' selected':''}>${RLAB[l]}</option>`).join('')}</select><input type="number" min="1" step="1" value="${x.b}" data-f="b" data-i="${i}" aria-label="Тактов"><span><button data-f="split" data-i="${i}" title="Разделить пополам">÷</button> <button data-f="join" data-i="${i}" title="Склеить со следующей"${i===r.sections.length-1?' disabled':''}>⤓</button></span>`).join('')}</div>
        <p class="hint">Темп: <input type="number" step="0.25" value="${r.bpm}" data-f="bpm" style="width:90px"> BPM. Если граница сдвинута, поправьте такты; «÷» делит часть, «⤓» склеивает со следующей.</p>`:''}
    </div>`}).join(''):'';
  // сравнение норм
  const out=[];
  for(const st of ['m','o']){
    const rs=myRefs(st);if(!rs.length)continue;
    const {R}=refStats(rs),B=NORM[st],md=a=>a.length?qi(a,.5):null;
    const row=(name,b,m,f,far)=>`<tr><td>${name}</td><td>${f(b)}</td><td class="${m!=null&&far(b,m)?'d':''}">${m==null?'—':f(m)}</td></tr>`;
    const mn=x=>fmt(x*60),pc=x=>Math.round(x*100)+' %',br=x=>Math.round(x)+' т',nb=x=>(Math.round(x*10)/10)+'';
    out.push(`<h2 style="margin:22px 0 4px">${STYLES[st]}: вы и жанр</h2><table class="cmp"><tr><th></th><th>жанр (${MODEL[st].n} треков)</th><th>ваши (${rs.length})</th></tr>
      ${row('Длина',B.min[1],md(R.min),mn,(a,b)=>Math.abs(a-b)>1)}
      ${row('Интро',B.intro[1],md(R.intro),br,(a,b)=>Math.abs(a-b)>=16)}
      ${row('Вход грува',B.groove[1],md(R.groove),pc,(a,b)=>Math.abs(a-b)>.1)}
      ${row('Главный брейк',B.brk[1],md(R.brk),pc,(a,b)=>Math.abs(a-b)>.1)}
      ${row('Длина брейка',B.brkBars[1],md(R.brkBars),br,(a,b)=>Math.abs(a-b)>=16)}
      ${row('Брейков',2,md(R.nbrk),nb,(a,b)=>Math.abs(a-b)>=1)}
      ${row('Аутро',B.outro[1],md(R.outro),br,(a,b)=>Math.abs(a-b)>=16)}</table>
      <label class="hint" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-mine="${st}"${S.mine[st]?' checked':''}${rs.length<3?' disabled':''} style="width:auto;min-height:0"> Строить формы по моим референсам${rs.length<3?` — нужно хотя бы 3 трека, сейчас ${rs.length}`:''}</label>`);
  }
  const nost=S.refs.filter(r=>!r.style).length;
  $('#rCmp').innerHTML=(nost?`<p class="hint">Укажите стиль у ${nost} ${nost===1?'трека':'треков'} — тогда они попадут в сравнение.</p>`:'')+out.join('');
}
async function addFiles(files){
  const fs=[...files].filter(f=>/^audio\/|\.(mp3|wav|aiff?|flac|m4a|ogg)$/i.test(f.type||f.name));if(!fs.length)return note('Нужны аудиофайлы');
  for(let k=0;k<fs.length;k++){const f=fs[k],nm=f.name.replace(/\.[^.]+$/,'');
    $('#rProg').textContent=`Слушаю «${nm}» (${k+1} из ${fs.length})…`;
    try{const r=await REF.analyze(await f.arrayBuffer(),nm,p=>{$('#rProg').textContent=`Слушаю «${nm}» (${k+1} из ${fs.length})… ${Math.round(p*100)} %`});
      r.style=T().style==='e'?'':T().style;snap();S.refs.push(r);save();renderRefs()}
    catch(e){note('Не получилось прочитать «'+nm+'»')}}
  $('#rProg').textContent='';
}
$('#rFiles').onchange=e=>{addFiles(e.target.files);e.target.value=''};
const dz=$('#drop');dz.ondragover=e=>{e.preventDefault();dz.classList.add('on')};dz.ondragleave=()=>dz.classList.remove('on');
dz.ondrop=e=>{e.preventDefault();dz.classList.remove('on');addFiles(e.dataTransfer.files)};
const refCh=fn=>{snap();fn();save();renderRefs()};
$('#rList').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(!b)return;const r=S.refs.find(x=>x.id===b.closest('[data-r]').dataset.r),i=+b.dataset.i,f=b.dataset.f;
  if(f==='edit'){openRef=openRef===r.id?null:r.id;renderRefs()}
  else if(f==='rm')refCh(()=>{S.refs.splice(S.refs.indexOf(r),1);for(const t of S.tracks)if(t.cmp===r.id)t.cmp=null});
  else if(f==='split')refCh(()=>{const x=r.sections[i],h=Math.max(1,Math.round(x.b/2/4)*4);if(x.b>h)r.sections.splice(i,1,{l:x.l,b:h},{l:x.l,b:x.b-h})});
  else if(f==='join')refCh(()=>{const x=r.sections[i],y=r.sections[i+1];if(y){x.b+=y.b;r.sections.splice(i+1,1)}});
});
$('#rList').addEventListener('change',e=>{const el=e.target,box=el.closest('[data-r]');if(!box)return;const r=S.refs.find(x=>x.id===box.dataset.r),i=+el.dataset.i,f=el.dataset.f;
  if(f==='style')refCh(()=>r.style=el.value||null);
  else if(f==='l')refCh(()=>r.sections[i].l=el.value);
  else if(f==='b')refCh(()=>{const v=Math.max(1,Math.round(+el.value||1)),d=v-r.sections[i].b;r.sections[i].b=v;const nx=r.sections[i+1];if(nx&&nx.b-d>=1)nx.b-=d});
  else if(f==='bpm')refCh(()=>r.bpm=Math.max(60,Math.min(200,+el.value||r.bpm)));
});
$('#rCmp').addEventListener('change',e=>{const st=e.target.dataset.mine;if(st)refCh(()=>{S.mine[st]=e.target.checked;for(const t of S.tracks)if(t.style===st)t.min=Math.round(normOf(st).min[1]*4)/4})});

Object.assign(window.FORM,{S:()=>S,T,analyze,checks,computeEls,generate,newTrack,fitBars,NORM,render,normOf,modelOf,refStats,renderRefs,showView});
showView();
}
