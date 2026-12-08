// Проверка анализатора на синтетических треках: node tests/analyzer.js <папка с wav и truth.json>
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{
  const dir=process.argv[2];const truth=JSON.parse(fs.readFileSync(path.join(dir,'truth.json')));
  const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto('about:blank');await p.addScriptTag({path:path.resolve(__dirname,'../analyzer.js')});
  let ok=true;
  for(const f of fs.readdirSync(dir).filter(f=>/\.(wav|mp3)$/.test(f))){
    const key=f.replace(/\.(wav|mp3)$/,''),t=truth[key];const b64=fs.readFileSync(path.join(dir,f)).toString('base64');
    const t0=Date.now();
    const r=await p.evaluate(async b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return REF.analyze(u.buffer,'x')},b64);
    const got=r.sections.map(s=>s.l+' '+s.b).join(' | '),want=t.form.map(([l,b])=>l+' '+b).join(' | ');
    // границы в тактах
    const bnd=a=>{let x=0;return a.map(s=>x+=s)};const gb=bnd(r.sections.map(s=>s.b)),wb=bnd(t.form.map(s=>s[1]));
    const hit=wb.slice(0,-1).filter(w=>gb.some(g=>Math.abs(g-w)<=2)).length;
    console.log(`${f}: BPM ${r.bpm} (надо ${t.bpm}), тактов ${r.bars}, ${((Date.now()-t0)/1000).toFixed(1)} c\n  найдено: ${got}\n  верно:   ${want}\n  границ найдено ${hit}/${wb.length-1}`);
    if(Math.abs(r.bpm-t.bpm)>0.5||hit/(wb.length-1)<0.66)ok=false;
  }
  console.log(errs.length?errs:'ошибок нет',ok?'ПРОЙДЕНО':'ЕСТЬ РАСХОЖДЕНИЯ');await b.close();
})();
