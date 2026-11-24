// v0.45 brush slider rail: hangs directly under the tool column (same left edge + width, small gap), stays on screen,
// and the fitted canvas does not slide under it. Desktop sizes incl. 2191x1304, plus phone portrait. Exit 0 = pass.
const {chromium}=require('playwright');const path=require('path');
const URL=process.argv[2]||('file://'+path.resolve(__dirname,'index.html'));
const MOB={deviceScaleFactor:2,hasTouch:true,isMobile:true};
const VPS=[[2191,1304],[1920,1080],[1440,900],[1366,768],[1280,720],[1024,640],[390,844,1],[412,915,1]];
let fails=0;const check=(c,m,x)=>{console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x)));if(!c)fails++;};
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for(const [w,h,m] of VPS){const nm=w+'x'+h+(m?' phone':'');console.log('== '+nm);const ctx=await b.newContext(Object.assign({viewport:{width:w,height:h}},m?MOB:{}));const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>errs.push(''+e));
 await p.goto(URL);await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(900);
 await p.evaluate(()=>{const w=document.getElementById('wc');if(w&&!w.hidden){const x=w.querySelector('button');x&&x.click();}if(document.getElementById('panel').classList.contains('open'))document.getElementById('dClose').click();paintAPI.homeView&&paintAPI.homeView();});await p.waitForTimeout(500);
 const g=()=>p.evaluate(()=>{const R=id=>{const r=document.getElementById(id).getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width};};return{t:R('barR'),r:R('rail'),s:paintAPI.sheetRect(),H:innerHeight,vb:R('viewc')};});
 let G=await g();
 check(Math.abs(G.r.l-G.t.l)<=1&&Math.abs(G.r.w-G.t.w)<=1,'rail has the tool column\'s left edge and width',G);
 check(G.r.t-G.t.b>=4&&G.r.t-G.t.b<=12,'rail sits just under the tool column (4-12px gap)',G);
 check(G.r.b<=(m?G.vb.t:G.H)-2,'rail fully on screen (above the view bar on phone)',G);
 if(!m){check(G.s.left>=G.r.r+4&&G.s.left>=G.t.r+4,'fitted canvas clear of tools + sliders',G);
  const lab=await p.evaluate(()=>[...document.querySelectorAll('#rail .vl')].every(v=>v.offsetHeight>0&&/[A-Za-z]/.test(v.textContent)));check(lab||h<700,'slider names visible on normal desktop heights',lab);
  await p.click('#dSet');await p.waitForTimeout(500);await p.evaluate(()=>paintAPI.homeView());await p.waitForTimeout(300);G=await g();const pr=await p.evaluate(()=>document.getElementById('panel').getBoundingClientRect().left);
  check(G.s.left>=G.r.r+4&&G.s.right<=pr-4,'with Settings open the fitted canvas is clear of the sliders and the panel',{G,pr});await p.click('#dClose');await p.waitForTimeout(400);
  // collapsed: chip sits in the same spot
  await p.click('#railFold');await p.waitForTimeout(400);G=await g();check(Math.abs(G.r.l-G.t.l)<=1&&G.r.t-G.t.b>=4&&G.r.t-G.t.b<=12,'folded chip stays under the tool column',G);await p.click('#railChip');await p.waitForTimeout(300);}
 if(w===2191||w===1440)await p.screenshot({path:'screenshot-v0.45-rail-'+w+'x'+h+'.png'});
 check(!errs.length,'no page errors',errs);await ctx.close();}
await b.close();console.log(fails?fails+' FAIL':'ALL PASS');process.exit(fails?1:0);})();
