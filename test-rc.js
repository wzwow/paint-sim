// v0.58 release-candidate fixes test (headless Playwright + SwiftShader). Exit 0 = pass, 1 = failed checks, 2 = crashed.
// Usage: node test-rc.js [file]
// Checks: transform refused on an adjustment layer (v0.57 crashed with a selection and left a stuck transform box); merge down keeps the
// picture when the lower layer has reduced opacity (opacity baked, merged layer 100%); merge down refused when either layer is hidden;
// the last paint layer can't be deleted (adjustment layers alone can't be painted on); "clear layer" on an adjustment layer adds no undo step;
// a short note is shown for each refusal; merge/undo still exact; replay of a painting with an opacity merge and refused actions matches; zero console errors.
const {chromium}=require('playwright');const path=require('path');
const tgt=process.argv.slice(2).find(a=>!a.startsWith('--'))||'index.html';const URL=/^(https?|file):/.test(tgt)?tgt:'file://'+path.resolve(__dirname,tgt);
let fails=0,n=0;const check=(c,m,x)=>{n++;console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x).slice(0,700)));if(!c)fails++;};
const LAUNCH={args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
(async()=>{const b=await chromium.launch(LAUNCH);
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto(URL+(URL.includes('?')?'&':'?')+'welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:90000});await p.waitForTimeout(500);
 const E=(f,a)=>p.evaluate(f,a);
 await E(()=>{window.__comp=()=>{const s=composite();return[readTarget(s,0).slice(),readTarget(s,1).slice()];};window.__C={};window.__cs=k=>{__C[k]=__comp();return true;};
  window.__cd=(a,b)=>{const A=__C[a],B=b?__C[b]:__comp();let d=0;for(let k=0;k<2;k++)for(let i=0;i<A[k].length;i++){const e=Math.abs(A[k][i]-B[k][i]);if(e>d)d=e;}return d;};
  window.__rect=(r,c)=>{paintAPI.selShape('rect',0,r);document.getElementById('col').value=c;paintAPI.selFill();paintAPI.selNone();};
  window.__toast=()=>{const t=document.getElementById('toast');return t?t.textContent:'';};window.__tclr=()=>{const t=document.getElementById('toast');if(t)t.innerHTML='';};
  window.__U=()=>paintAPI.info().undo;});
 try{
 // 1 transform on an adjustment layer
 let r=await E(()=>{const A=paintAPI;A.pause(true);A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.adjAdd('inv');A.render();__cs('a0');
  __tclr();A.selShape('rect',0,[40,40,120,120]);const u1=__U();let err=null,v;try{v=A.xfStart();}catch(e){err=''+e;}A.render();
  return{v,err,act:A.xfActive(),du:__U()-u1,d:__cd('a0'),toast:__toast(),ai:A.info().ai};});
 check(r.err===null&&r.v===false&&!r.act&&r.du===0&&r.d===0,'transform with a selection on an adjustment layer is refused (no error, no stuck transform box, no undo step, picture unchanged)',r);
 check(/adjustment layer/i.test(r.toast),'a note explains why',r.toast);
 r=await E(()=>{const A=paintAPI;A.selNone();__tclr();const u0=__U();const v=A.xfStart();return{v,act:A.xfActive(),du:__U()-u0,toast:__toast()};});
 check(r.v===false&&!r.act&&r.du===0&&/adjustment layer/i.test(r.toast)&&!/empty/i.test(r.toast),'transform without a selection on an adjustment layer: refused with the adjustment note (not "layer is empty")',r);
 r=await E(()=>{const A=paintAPI;A.L.select(0);A.selShape('rect',0,[40,40,120,120]);const v=A.xfStart();const act=A.xfActive();A.xfCancel();A.selNone();return{v,act};});
 check(r.v===true&&r.act,'transform still works on the paint layer below',r);
 // 2 merge onto a lower layer with reduced opacity
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.L.opacity(.5,true);A.L.add();__rect([60,60,240,240],'#2255aa');A.render();__cs('m0');const u0=__U();
  A.L.merge();A.render();const d=__cd('m0');const L=A.layers();const du=__U()-u0;A.undo();A.render();return{d,L,du,back:__cd('m0'),L2:A.layers().map(l=>l.op)};});
 check(r.d<2e-3&&r.L.length===1&&r.L[0].op===1&&r.du===1,'merge down onto a 50% layer keeps the picture (opacity baked in, merged layer 100%, one undo step)',r);
 check(r.back===0&&r.L2.join()==='0.5,1','undo restores both layers and the 50% opacity exactly',r);
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.L.opacity(.3,true);A.maskAdd('reveal');A.maskStroke([[20,128],[200,128]],{v:0,o:1,s:30});
  A.L.add();__rect([60,60,240,240],'#2255aa');A.L.opacity(.7,true);A.render();__cs('m1');A.L.merge();A.render();return{d:__cd('m1'),L:A.layers()};});
 check(r.d<3e-3,'merge down: lower layer 30% + mask, upper 70%: same picture inside the merged area',r);
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.L.add();__rect([60,60,240,240],'#2255aa');A.render();__cs('m2');A.L.merge();A.render();return __cd('m2');});
 check(r<2e-3,'merge down of two 100% layers: unchanged behaviour (same picture)',r);
 // 3 hidden layers
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.L.vis(0,false);A.L.add();__rect([60,60,240,240],'#2255aa');A.render();__cs('h0');const u0=__U();
  __tclr();A.L.merge();A.render();return{n:A.layers().length,du:__U()-u0,d:__cd('h0'),toast:__toast()};});
 check(r.n===2&&r.du===0&&r.d===0&&/hidden/i.test(r.toast),'merge down onto a hidden layer is refused with a note (the upper paint is not lost)',r);
 r=await E(()=>{const A=paintAPI;A.L.vis(0,true);A.L.vis(1,false);A.render();__cs('h1');const u0=__U();__tclr();A.L.merge();A.render();return{n:A.layers().length,du:__U()-u0,d:__cd('h1'),toast:__toast()};});
 check(r.n===2&&r.du===0&&r.d===0&&/hidden/i.test(r.toast),'merging a hidden layer down is refused with a note (it is not silently deleted)',r);
 r=await E(()=>{const A=paintAPI;A.L.vis(1,true);A.L.merge();return A.layers().length;});check(r===1,'after showing it, merge works',r);
 // 4 last paint layer
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.adjAdd('inv');A.L.select(0);const u0=__U();__tclr();A.L.del();
  return{L:A.layers().map(l=>l.name),du:__U()-u0,toast:__toast()};});
 check(r.L.length===2&&r.du===0&&/only paint layer/i.test(r.toast),'the only paint layer can\'t be deleted when the rest are adjustment layers (note shown)',r);
 r=await E(()=>{const A=paintAPI;A.L.select(1);A.L.del();const a=A.layers().length;A.L.add();A.L.select(0);A.L.del();return[a,A.layers().length];});
 check(r[0]===1&&r[1]===1,'adjustment layers and paint layers with another paint layer left still delete normally',r);
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);const u0=__U();A.L.del();return{n:A.layers().length,du:__U()-u0};});
 check(r.n===1&&r.du===0,'a single layer still can\'t be deleted (unchanged)',r);
 // 5 clear on an adjustment layer
 r=await E(()=>{const A=paintAPI;A.newCanvas(256,256);__rect([20,20,200,200],'#cc3322');A.adjAdd('inv');A.render();__cs('c0');const u0=__U();__tclr();clearLayer();A.render();
  return{du:__U()-u0,d:__cd('c0'),toast:__toast()};});
 check(r.du===0&&r.d===0&&/no paint to clear/i.test(r.toast),'"clear layer" on an adjustment layer: no change, no empty undo step, note shown',r);
 r=await E(()=>{const A=paintAPI;A.L.select(0);const u0=__U();clearLayer();A.render();return{du:__U()-u0,has:A.layers()[0].has};});
 check(r.du===1&&!r.has,'"clear layer" on a paint layer still clears it',r);
 // 6 replay of a painting that merges onto a 50% layer
 // 6 replay of a painting with an opacity merge and refused actions (fresh page, recording on)
 {const c2=await b.newContext({viewport:{width:1440,height:900}});const q=await c2.newPage();q.on('pageerror',e=>errs.push(''+e));q.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await q.goto(URL+(URL.includes('?')?'&':'?')+'welcome=0');await q.waitForFunction(()=>window.paintAPI,null,{timeout:90000});await q.waitForTimeout(500);
  await q.evaluate(()=>{paintAPI.recSetPref(true,true);paintAPI.newCanvas(384,288);paintAPI.pause(true);});await q.waitForTimeout(400);
  await q.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return a;};
   A.setMedium(1,'oil');A.selectPig(6);A.setSize(40);A.stroke(ln(.1,.3,.9,.4,30),.8);A.step(6);A.L.opacity(.5,true);
   A.L.add();A.selectPig(1);A.stroke(ln(.1,.6,.9,.55,30),.8);A.step(6);A.L.vis(0,false);A.L.merge();A.L.vis(0,true);A.L.merge();
   A.adjAdd('inv');A.L.select(0);A.L.del();A.L.select(1);A.selShape('rect',0,[40,40,200,200]);A.xfStart();A.selNone();clearLayer();A.step(4);});
  const L0=await q.evaluate(()=>paintAPI.exportData('lit')[0][1].toDataURL('image/png'));const nl=await q.evaluate(()=>paintAPI.layers().length);
  await q.keyboard.press('y');let ok=null;{const t0=Date.now();while(Date.now()-t0<120000&&!ok){ok=await q.evaluate(()=>paintAPI.replayState().ready);await q.waitForTimeout(200);}}check(ok&&nl===2,'replay opens (2 layers left: merged paint + invert)',{ok,nl});
  await q.selectOption('#rpSpd','64');
  {const t0=Date.now();let dn=false;while(Date.now()-t0<300000&&!dn){dn=await q.evaluate(()=>paintAPI.replayState().done);await q.waitForTimeout(250);}check(dn,'replay reaches the end');}
  await q.evaluate(()=>paintAPI.replaySnap());let R=null;{const t0=Date.now();while(Date.now()-t0<120000&&!R){R=await q.evaluate(()=>paintAPI.replaySnapResult());await q.waitForTimeout(200);}}
  const df=R?await q.evaluate(async([a,b])=>{const ld=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});const[A,B]=await Promise.all([ld(a),ld(b)]);const c=document.createElement('canvas');c.width=A.width;c.height=A.height;const g=c.getContext('2d');g.drawImage(A,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(B,0,0);const db=g.getImageData(0,0,c.width,c.height).data;let n=0,sm=0;for(let i=0;i<da.length;i+=4){const d=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2]);sm+=d;if(d>48)n++;}return{frac:n/(da.length/4),mean:sm/(da.length/4)/3};},[L0,R.url||R]):null;
  check(df&&df.frac<.01&&df.mean<1.5,'replayed picture (opacity merge, refused merge/delete/transform/clear) matches the live painting',df);await c2.close();}
 }catch(e){console.log('CRASH',e);await b.close();process.exit(2);}
 check(errs.length===0,'zero console errors / page errors',errs);
 console.log(fails?('FAILED '+fails+' of '+n):('ALL PASS '+n+'/'+n));await b.close();process.exit(fails?1:0);})();
