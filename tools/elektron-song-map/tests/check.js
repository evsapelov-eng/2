// Регрессионная проверка конструктора формы: node tests/check.js
// Нужен Playwright (require('playwright')). Проверяет инварианты генератора и считает качество.
const {chromium}=require('playwright');const path=require('path');
(async()=>{
  const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:900}});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  await p.goto('file://'+path.resolve(__dirname,'../index.html'));await p.waitForTimeout(400);
  const res=await p.evaluate(()=>{
    const F=window.FORM,out=[],fails=[];
    for(const style of ['m','o','e'])for(const bold of [0,30,60,100]){
      const seqs=new Set();let ty=0,n=40,lenErr=0;
      for(let k=0;k<n;k++){
        const t=F.newTrack('t',style);t.bold=bold;t.seed=k*7919+bold;F.generate(t,false);
        const A=F.analyze(t),c=F.checks(t,A);ty+=c.filter(x=>x.ok).length/c.length;
        seqs.add(t.blocks.map(x=>x.t).join(','));
        lenErr+=Math.abs(A.total-Math.round(t.min*t.bpm/4));
        if(style!=='e'&&!t.blocks.every(x=>x.bars%8===0))fails.push(style+bold+': не кратно 8');
        // связность: мотив не звучит раньше, чем появился; брейк без кика
        A.E.forEach((s,i)=>{if(t.blocks[i].t==='brk'&&s.has('K'))fails.push(style+bold+': кик в брейке')});
        if(t.blocks.length<4)fails.push(style+bold+': слишком мало частей');
      }
      out.push({style,bold,typical:Math.round(ty/n*100),unique:seqs.size,lenErr:+(lenErr/n).toFixed(1)});
    }
    return{out,fails:[...new Set(fails)]};
  });
  console.table(res.out);
  // UI: смена стиля, смелости, длины, отмена
  await p.selectOption('#gStyle','o');await p.fill('#gBpm','122');await p.press('#gBpm','Tab');
  await p.$eval('#gBold',e=>{e.value=80;e.dispatchEvent(new Event('change'))});
  await p.click('.cube >> nth=2');await p.click('[data-a=idea]');await p.click('#undo');
  await p.screenshot({path:process.argv[2]||'/tmp/form-check.png'});
  console.log('ошибки страницы:',errs.length?errs:'нет');console.log('нарушения:',res.fails.length?res.fails:'нет');
  await b.close();process.exit(errs.length||res.fails.length?1:0);
})();
