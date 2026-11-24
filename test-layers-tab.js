// v0.45 Layers tab: Layers has its own tab beside Settings (one panel / phone drawer), opened by the top-bar Layers button or L.
// Desktop, phone portrait and phone landscape. Exit 0 = pass. Writes screenshot-v0.45-*.png
const {chromium}=require('playwright');const path=require('path');
const URL=process.argv[2]||('file://'+path.resolve(__dirname,'index.html'));
const MOB={deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14; SM-N986B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36'};
const VPS=[{name:'desktop',ctx:{viewport:{width:1440,height:900}}},{name:'laptop',ctx:{viewport:{width:1280,height:720}}},
 {name:'phone',ctx:Object.assign({viewport:{width:390,height:844}},MOB)},{name:'landscape',ctx:Object.assign({viewport:{width:844,height:390}},MOB)}];
let fails=0;const check=(c,m,x)=>{console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x)));if(!c)fails++;};
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for(const vp of VPS){console.log('== '+vp.name);const ctx=await b.newContext(vp.ctx);const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error'&&!/ReadPixels/.test(m.text()))errs.push(m.text());});
 await p.goto(URL);await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(900);
 await p.evaluate(()=>{const w=document.getElementById('wc');if(w&&!w.hidden){const x=w.querySelector('button');x&&x.click();}});await p.waitForTimeout(200);
 const mob=vp.name==='phone'||vp.name==='landscape';
 const tap=async s=>{if(mob)await p.tap(s);else await p.click(s);await p.waitForTimeout(350);};
 const S=()=>p.evaluate(()=>{const pn=document.getElementById('panel'),v=id=>{const e=document.getElementById(id);return !!e&&!e.hidden&&e.getClientRects().length>0;};
  return{open:pn.classList.contains('open'),lay:v('lBody'),set:v('pBody'),layOn:document.getElementById('tLay').classList.contains('on'),setOn:document.getElementById('dSet').classList.contains('on'),n:paintAPI.layers().length};});
 // buttons visible on the top bar, Layers right before Help and Settings, on every layout
 const bt=await p.evaluate(()=>['tLay','tHelp','dSet'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return[i,Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];}));
 check(bt.every(x=>x[3]>=40&&x[4]>=40)&&bt[0][1]<bt[1][1]&&bt[1][1]<bt[2][1]&&Math.abs(bt[0][2]-bt[2][2])<4,'Layers button visible in the top bar next to Help/Settings',bt);
 check(await p.evaluate(()=>!document.getElementById('pBody').querySelector('#layers,#lAdd,#lop,#lblend')&&![...document.querySelectorAll('#pBody summary')].some(s=>/Layers/.test(s.textContent))),'Settings has no layer controls');
 if((await S()).open)await tap('#dClose');
 // open Layers tab
 await tap('#tLay');let s=await S();check(s.open&&s.lay&&!s.set&&s.layOn&&!s.setOn,'Layers button opens the Layers tab only',s);
 const ov=await p.evaluate(()=>{const a=document.getElementById('panel').getBoundingClientRect();const o=[];for(const id of ['rail','colc','barR','barL','viewc']){const e=document.getElementById(id);if(!e)continue;const c=getComputedStyle(e);if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0)continue;const r=e.getBoundingClientRect();if(!r.width)continue;if(Math.min(a.right,r.right)-Math.max(a.left,r.left)>1&&Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>1)o.push(id);}
  const ly=document.getElementById('lBody').getBoundingClientRect();return{o,in:a.left>=0&&a.right<=innerWidth+1&&a.top>=0&&a.bottom<=innerHeight+1,h:Math.round(a.height),ly:Math.round(ly.height)};});
 check(!ov.o.length||(vp.name==="phone"&&ov.o.every(x=>x==="rail"||x==="colc")),'Layers panel does not cover the brush sliders, colour column or bars (phone portrait: drawer spans the width like Settings)',ov);check(ov.in,'Layers panel fully on screen',ov);
 await p.screenshot({path:'screenshot-v0.45-layers-'+vp.name+'.png'});
 // features in the tab
 await tap('#lAdd');s=await S();check(s.n===2&&s.lay,'add layer in the tab',s);
 await p.evaluate(()=>{const r=document.getElementById('lop');r.value=.5;r.dispatchEvent(new Event('input',{bubbles:true}));const sl=document.getElementById('lblend');sl.value='multiply';sl.dispatchEvent(new Event('change',{bubbles:true}));});await p.waitForTimeout(200);
 let L=await p.evaluate(()=>paintAPI.layers().find(l=>l.active));check(Math.abs(L.op-.5)<.02&&L.blend==='multiply','opacity + blend work from the tab',L);
 await tap('#layers .ly.on .eye');L=await p.evaluate(()=>paintAPI.layers().find(l=>l.active));check(L.vis===false,'eye hides the layer',L);await tap('#layers .ly.on .eye');
 await tap('#lDown');check(await p.evaluate(()=>paintAPI.layers()[0].active),'move down');await tap('#lUp');
 await tap('#layers .ly.on .lclr');check(await p.evaluate(()=>document.getElementById('dlgClear').open),'row bin opens Clear layer');await tap('#clCancel');
 await tap('#lDel');s=await S();check(s.n===1,'delete layer',s);
 // switch tabs
 await tap('#pTabSet');s=await S();check(s.open&&s.set&&!s.lay&&s.setOn&&!s.layOn,'Settings tab switches back',s);
 await p.screenshot({path:'screenshot-v0.45-settings-'+vp.name+'.png'});
 await tap('#tLay');s=await S();check(s.lay&&!s.set,'Layers button switches from Settings to Layers',s);
 await tap('#tLay');s=await S();check(!s.open,'Layers button again closes it',s);
 await tap('#dSet');s=await S();check(s.open&&s.set,'Settings button opens Settings tab',s);await tap('#dSet');s=await S();check(!s.open,'Settings button closes',s);
 if(!mob){await p.mouse.click(5,5);await p.keyboard.press('l');await p.waitForTimeout(300);s=await S();check(s.open&&s.lay,'L opens Layers',s);
  await p.keyboard.press('l');await p.waitForTimeout(300);s=await S();check(!s.open,'L closes Layers',s);
  await p.keyboard.press('Shift+L');await p.waitForTimeout(300);s=await S();const lp=await p.evaluate(()=>!document.getElementById('lp').hidden);check(!s.open&&lp,'Shift+L still opens Light & relief, not Layers',{s,lp});await p.keyboard.press('Escape');
  await p.keyboard.press('F2');await p.waitForTimeout(500);s=await S();const rn=await p.evaluate(()=>!!document.querySelector('#layers .nmi'));check(s.lay&&rn,'F2 opens the Layers tab and renames',{s,rn});await p.keyboard.press('Escape');await p.waitForTimeout(200);}
 check(!errs.length,'no console errors',errs);await ctx.close();}
await b.close();console.log(fails?fails+' FAIL':'ALL PASS');process.exit(fails?1:0);})();
