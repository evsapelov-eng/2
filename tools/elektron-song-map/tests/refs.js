// Сквозная проверка экрана «Референсы»: node tests/refs.js <папка с аудио> [папка для скриншотов]
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{
  const dir=process.argv[2],shots=process.argv[3];
  const files=fs.readdirSync(dir).filter(f=>/\.wav$/.test(f)).map(f=>path.join(dir,f));
  const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:1000}});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  await p.goto('file://'+path.resolve(__dirname,'../index.html')+'#refs');await p.waitForTimeout(300);
  await p.setInputFiles('#rFiles',files);
  await p.waitForFunction(n=>FORM.S().refs.length>=n&&!document.querySelector('#rProg').textContent,files.length,{timeout:60000});
  const n=await p.evaluate(()=>FORM.S().refs.length);console.log('референсов:',n);
  // правка: открыть первый, поменять метку
  await p.click('.ref button[data-f="edit"]');await p.selectOption('.segs select[data-i="0"]','intro');
  await p.click('.ref button[data-f="split"][data-i="1"]');
  const r0=await p.evaluate(()=>FORM.S().refs[0].sections.length);console.log('частей у первого после деления:',r0);
  if(shots)await p.screenshot({path:path.join(shots,'refs.png'),fullPage:true});
  await p.check('input[data-mine="m"]');
  const mine=await p.evaluate(()=>{const N=FORM.normOf('m');const M=FORM.modelOf('m');return{name:N.name,min:N.min,trans:Object.keys(M.trans).length}});
  console.log('мои нормы:',JSON.stringify(mine));
  // генерация по моим нормам и сравнение кривой
  await p.evaluate(()=>{location.hash='#track'});await p.waitForTimeout(200);
  const id=await p.evaluate(()=>FORM.S().refs[0].id);await p.selectOption('#gCmp',id);
  for(let i=0;i<10;i++)await p.click('#gGo');
  const dash=await p.$$eval('#curve path[stroke-dasharray]',x=>x.length);console.log('пунктир сравнения:',dash);
  const nt=await p.textContent('#norm');console.log('норма:',nt.slice(0,80));
  if(shots)await p.screenshot({path:path.join(shots,'track-cmp.png')});
  console.log(errs.length?errs:'ошибок нет');await b.close();process.exit(errs.length||n<files.length||!dash?1:0);
})();
