// v0.55 layer masks test (headless Playwright + SwiftShader). Exit 0 = pass.
// Usage: node test-mask.js [file] [--old index-v0.54.html]
// pixels: reveal/hide/grey masks multiply colour, alpha and relief (live + baked layer paths), invert, from selection, mask strokes
// (soft falloff, one undo step, opacity cap, pressure), disable, apply (R1 dry first), delete, merge down, save/open (+ older build opens it),
// no-mask output bit-identical to v0.54, texture leak; replay of a painting with masks; desktop + phone UI.
const {chromium}=require('playwright');const path=require('path');
const args=process.argv.slice(2);const oi=args.indexOf('--old');const OLD=oi>=0?args[oi+1]:'index-v0.54.html';
const tgt=args.find((a,i)=>!a.startsWith('--')&&args[i-1]!=='--old')||'index.html';const URL=/^(https?|file):/.test(tgt)?tgt:'file://'+path.resolve(__dirname,tgt);
const OURL='file://'+path.resolve(__dirname,OLD);
let fails=0,n=0;const check=(c,m,x)=>{n++;console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x).slice(0,700)));if(!c)fails++;};
const near=(a,b,t)=>Math.abs(a-b)<=t;
const LAUNCH={args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
const SEED=`(()=>{let s=987654321;Math.random=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};})();`;
async function open(b,url,vp,seed){const ctx=await b.newContext(vp);if(seed)await ctx.addInitScript(SEED);const p=await ctx.newPage();const errs=[];p.errs=errs;p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto(url+(url.includes('?')?'&':'?')+'welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:90000});await p.waitForTimeout(500);
 await p.evaluate(()=>{
  window.__comp=()=>{const s=composite();return[readTarget(s,0),readTarget(s,1)];};window.__C={};window.__cs=k=>{__C[k]=__comp();return true;};
  // max abs difference between two composites (optionally only where f(x,y) is true)
  window.__cd=(a,b,f)=>{const A=__C[a],B=b?__C[b]:__comp();let d=0,c=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(f&&!f(x,y))continue;const i=(y*W+x)*4;for(let k=0;k<2;k++)for(let j=0;j<4;j++){const e=Math.abs(A[k][i+j]-B[k][i+j]);if(e>0)c++;if(e>d)d=e;}}return{max:d,cnt:c};};
  window.__rect=(r,c)=>{paintAPI.selShape('rect',0,r);document.getElementById('col').value=c;paintAPI.selFill();paintAPI.selNone();};
  window.__rd=i=>{const l=layers[i];if(!l||!l.tex)return null;return[readTarget(l.tex,0),readTarget(l.tex,1)];};
  window.__all=(v,i)=>{const m=paintAPI.maskRead(i);return!!m&&m.every(x=>x===v);};});
 return{ctx,p};}
const U=async p=>(await p.evaluate(()=>paintAPI.info())).undo;
(async()=>{const b=await chromium.launch(LAUNCH);
// ================= pixel maths =================
{console.log('== pixels');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 const E=(f,...a)=>p.evaluate(f,...a);const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await E(()=>{paintAPI.pause(true);paintAPI.newCanvas(256,256);paintAPI.setSurface({show:false});__rect([30,30,140,120],'#cc3322');__rect([120,110,220,200],'#2255aa');
  paintAPI.setMedium(1,'oil');paintAPI.setSize(18);paintAPI.stroke([[.15,.62],[.85,.66]],.75);paintAPI.step(30);editCommit('copy',[]);paintAPI.render();});
 const hasRelief=await E(()=>{const c=__comp();let h=0;for(let i=0;i<c[1].length;i+=4)h+=c[1][i];return h;});check(hasRelief>0,'test layer has colour and oil relief',hasRelief);
 await E(()=>__cs('C0'));await A('L').catch(()=>{});
 await E(()=>{paintAPI.L.vis(0,false);__cs('Hid');paintAPI.undo();});check((await E(()=>__cd('C0'))).max===0,'undo of hide-layer restores the composite exactly');
 // reveal all = bit-identical (live layer path)
 let u0=await U(p);check(await A('maskAdd','reveal'),'Add mask: reveal all');check((await U(p))===u0+1,'one undo step');
 let mi=await A('maskInfo');check(mi.has&&mi.on&&await E(()=>__all(255)),'mask exists, on, every pixel 255',mi);
 check((await E(()=>__cd('C0'))).max===0,'reveal-all mask: composite bit-identical to no mask (live layer)');
 await A('undo');check(!(await A('maskInfo')).has&&(await E(()=>__cd('C0'))).max===0,'undo removes the mask');
 // hide all
 await A('maskAdd','hide');check(await E(()=>__all(0)),'hide all: every mask pixel 0');
 let d=await E(()=>__cd('Hid'));check(d.max<=1e-7,'hide-all mask: composite equals the layer hidden (colour, alpha, relief, gloss)',d);
 // invert
 u0=await U(p);await A('maskInvert');check(await E(()=>__all(255))&&(await U(p))===u0+1,'invert: 0 -> 255, one undo step');check((await E(()=>__cd('C0'))).max===0,'inverted hide-all = reveal-all composite');
 await A('undo');check(await E(()=>__all(0)),'undo invert');await A('redo');check(await E(()=>__all(255)),'redo invert');await A('undo');await A('undo');check(!(await A('maskInfo')).has,'undo back to no mask');
 // grey mask: colour, alpha and every relief channel scaled by the mask value (live path + baked path)
 const ratio=()=>E(()=>{const A_=__C.C0,B=__comp();const m=128/255;let worst=0,cnt=0;for(let k=0;k<2;k++)for(let i=0;i<A_[k].length;i++){const a=A_[k][i];if(Math.abs(a)<1e-3)continue;if(k===1&&(i%4===1||i%4===2)&&a<1e-3)continue;const r=B[k][i]/a;cnt++;worst=Math.max(worst,Math.abs(r-m));}return{worst,cnt,h:B[1].reduce((s,v,i)=>i%4===0?s+v:s,0)/A_[1].reduce((s,v,i)=>i%4===0?s+v:s,0)};});
 await A('maskAdd',.5);let r=await ratio();check(r.cnt>1000&&r.worst<2e-3,'grey (128) mask on the live layer: colour, alpha, height, gloss x 0.502',r);await A('undo');
 await E(()=>{paintAPI.L.add();paintAPI.L.select(0);paintAPI.maskAdd(.5);paintAPI.L.select(1);});r=await ratio();check(r.cnt>1000&&r.worst<2e-3,'grey mask on a baked (non-active) layer: same x 0.502 on every channel',r);
 for(let i=0;i<4;i++)await A('undo');check((await E(()=>paintAPI.layers().length))===1&&!(await A('maskInfo')).has&&(await E(()=>__cd('C0'))).max===0,'undo back to one layer, no mask, original composite');
 // from selection
 await A('selShape','rect',0,[40,50,150,130]);await A('maskAdd','sel');
 const fs_=await E(()=>{const m=paintAPI.maskRead(),s=paintAPI.selMask().data;let bad=0,ones=0;for(let i=0;i<m.length;i++){if(m[i]!==s[i])bad++;if(m[i]===255)ones++;}return{bad,ones};});
 check(fs_.bad===0&&fs_.ones===110*80,'mask from selection equals the selection exactly',fs_);
 d=await E(()=>[__cd('C0',null,(x,y)=>x>=40&&x<150&&y>=50&&y<130),__cd('Hid',null,(x,y)=>!(x>=40&&x<150&&y>=50&&y<130))]);check(d[0].max===0&&d[1].max<=1e-7,'from selection: paint shows inside, hidden outside',d);
 await A('undo');await A('selNone');
 // mask strokes
 await A('maskAdd','hide');u0=await U(p);await A('maskStroke',[[40,128],[120,128],[216,128]],{v:1,o:1,s:20});
 check((await U(p))===u0+1,'mask stroke = one undo step');const R=20*.6;
 const prof=await E(()=>[0,3,6,9,11,13,20].map(dy=>paintAPI.maskPixel(128,128+dy)));
 check(prof[0]===255&&prof[6]===0&&prof.every((v,i)=>i===0||v<=prof[i-1])&&prof[3]>0&&prof[3]<255,'soft round brush: 255 in the middle, smooth falloff, 0 outside the radius',{prof,R});
 check((await E(()=>paintAPI.maskPixel(128,30)))===0&&(await E(()=>paintAPI.maskPixel(20,128)))===0,'nothing painted away from the stroke');
 await E(()=>{window.__m1=paintAPI.maskRead();});await A('undo');check(await E(()=>__all(0)),'undo mask stroke');await A('redo');check(await E(()=>{const m=paintAPI.maskRead();return m.every((v,i)=>v===__m1[i]);}),'redo mask stroke: identical mask');
 d=await E(()=>{const c=__comp(),C=__C.C0,Hd=__C.Hid,m=paintAPI.maskRead();let bad=0;for(let i=0;i<W*H;i++){const v=m[i];if(v!==255&&v!==0)continue;const ref=v?C:Hd;for(let k=0;k<2;k++)for(let j=0;j<4;j++)if(Math.abs(c[k][i*4+j]-ref[k][i*4+j])>1e-7)bad++;}return bad;});
 check(d===0,'after a reveal stroke: revealed pixels = original paint, hidden pixels = no paint',d);
 // opacity caps one stroke (back and forth over the same line stays at the opacity)
 await A('undo');await A('maskStroke',[[40,128],[216,128],[40,128.5],[216,128],[40,128]],{v:1,o:.5,s:20});const half=await E(()=>paintAPI.maskPixel(128,128));
 check(near(half,128,2),'opacity 50%: going over the same place in one stroke stays at 50%',half);
 await A('maskStroke',[[40,128],[216,128]],{v:1,o:.5,s:20});const q3=await E(()=>paintAPI.maskPixel(128,128));check(near(q3,191,3),'a second 50% stroke builds up (128 -> ~191)',q3);
 // pressure: lighter pen = narrower
 await A('maskStroke',[[30,40,.15],[220,40,.15]],{v:1,o:1,s:24});await A('maskStroke',[[30,210,1],[220,210,1]],{v:1,o:1,s:24});
 const wd=await E(()=>{const w=y0=>{let c=0;for(let y=y0-25;y<=y0+25;y++)if(paintAPI.maskPixel(128,y)>127)c++;return c;};return[w(40),w(210)];});check(wd[0]>0&&wd[0]<wd[1]*.6,'pen pressure: light stroke is narrower than a full-pressure stroke',wd);
 // hide stroke
 await A('maskStroke',[[30,210],[220,210]],{v:0,o:1,s:24});check((await E(()=>paintAPI.maskPixel(128,210)))===0,'black (hide) stroke sets the mask back to 0');
 // disable / enable
 await E(()=>__cs('M1'));u0=await U(p);await A('maskEnable',false);mi=await A('maskInfo');check(!mi.on&&mi.has&&(await U(p))===u0+1,'disable: mask kept but off, one undo step',mi);
 check((await E(()=>__cd('C0'))).max===0,'disabled mask: composite bit-identical to no mask');await A('maskEnable',true);check((await E(()=>__cd('M1'))).max===0,'enable again: masked composite back exactly');
 await A('undo');await A('undo');check((await E(()=>__cd('M1'))).max===0&&(await A('maskInfo')).on,'undo disable/enable');
 // apply
 u0=await U(p);await E(()=>{window.__r0=__rd(0);});check(await A('maskApply'),'apply mask');mi=await A('maskInfo');check(!mi.has&&(await U(p))===u0+1,'apply: mask gone, one undo step',mi);
 d=await E(()=>__cd('M1'));check(d.max<2e-3,'apply: composite looks the same as with the mask (float rounding only)',d);
 const rel=await E(()=>{const m=window.__m1,B=__rd(0),A_=window.__r0;return null;});
 await A('undo');mi=await A('maskInfo');check(mi.has&&mi.on&&(await E(()=>__cd('M1'))).max===0,'undo apply: mask and exact composite back',mi);await A('redo');check(!(await A('maskInfo')).has,'redo apply');await A('undo');
 // apply with wet paint: dried first (R1)
 await E(()=>{paintAPI.setMed('water');paintAPI.setSize(30);paintAPI.stroke([[.1,.85],[.6,.88]],.7);paintAPI.step(2);});const live0=(await A('info')).live;
 await A('maskApply');const live1=(await A('info')).live;await A('undo');const live2=(await A('info')).live;check(live0>0&&live1===0&&live2===live0&&(await A('maskInfo')).has,'apply with wet paint: dried first; undo brings wet paint + mask back',[live0,live1,live2]);
 await A('undo');// remove the water stroke
 // delete
 u0=await U(p);await A('maskDelete');check(!(await A('maskInfo')).has&&(await U(p))===u0+1&&(await E(()=>__cd('C0'))).max===0,'delete mask: original composite, one undo step');
 await A('undo');check((await A('maskInfo')).has&&(await E(()=>__cd('M1'))).max===0,'undo delete: mask back');
 // merge down with masks on both layers
 await E(()=>{paintAPI.L.add();__rect([60,20,200,90],'#33aa44');paintAPI.maskAdd('hide');paintAPI.maskStroke([[60,60],[200,60]],{v:1,o:.7,s:30});__cs('MG');});
 const nl=await E(()=>paintAPI.layers().length);await E(()=>paintAPI.L.merge());d=await E(()=>__cd('MG'));
 check(nl===2&&(await E(()=>paintAPI.layers().length))===1&&!(await A('maskInfo')).has&&d.max<3e-3,'merge down applies both masks: same picture, one layer, no mask',d);await A('undo');
 // texture leak
 const g0=(await A('info')).gpuMB,c0=await A('maskTexCount');for(let i=0;i<6;i++)await A('maskStroke',[[20+i*30,20],[20+i*30,230]],{v:i&1,o:.8,s:16});for(let i=0;i<6;i++)await A('undo');
 await E(()=>{paintAPI.redo();paintAPI.undo();});const g1=(await A('info')).gpuMB;check(g1<=g0+.3,'6 mask strokes undone: GPU memory back (redo history only)',[g0,g1,c0,await A('maskTexCount')]);
 check(p.errs.length===0,'no console/page errors (pixels)',p.errs);await ctx.close();}
// ================= save / open, older build =================
{console.log('== files');const{ctx,p}=await open(b,URL,{viewport:{width:1280,height:800}});const E=(f,...a)=>p.evaluate(f,...a);
 const r=await E(async()=>{const A=paintAPI;A.pause(true);A.newCanvas(250,190);__rect([20,20,120,120],'#aa3311');A.L.add();__rect([80,60,230,170],'#1144aa');
  const hd=async by=>{const raw=new Uint8Array(await new Response(new Blob([by]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());const hl=new DataView(raw.buffer).getUint32(4,true);return JSON.parse(new TextDecoder().decode(raw.subarray(8,8+hl)));};
  const h0=await hd(await A.saveProjectBytes());
  A.maskAdd('hide');A.maskStroke([[30,95],[220,95]],{v:1,o:.8,s:40});A.L.select(0);A.selShape('ellipse',0,[10,10,110,150]);A.maskAdd('sel');A.selNone();A.maskEnable(false);A.L.select(1);
  const m0=A.maskRead(0),m1=A.maskRead(1);__cs('S');const by=await A.saveProjectBytes();const h1=await hd(by);
  await A.openProjectBytes(by);A.render();const mi=A.maskInfo();const e0=A.maskRead(0),e1=A.maskRead(1);
  const same=(a,b)=>!!a&&!!b&&a.length===b.length&&a.every((v,i)=>v===b[i]);const d=__cd('S');
  let s='';const u8=new Uint8Array(by);for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
  return{noMaskHdr:!('maskBlocks' in h0)&&h0.layers.every(l=>!('mask' in l)),h1:{mb:h1.maskBlocks,l:h1.layers.map(l=>[l.mask,l.maskOn])},mi,same0:same(m0,e0),same1:same(m1,e1),d,b64:btoa(s)};});
 check(r.noMaskHdr,'a painting without masks writes no mask keys (file unchanged)');
 check(JSON.stringify(r.h1.mb)==='[0,1]'&&JSON.stringify(r.h1.l)==='[[true,false],[true,true]]','header lists both mask blocks and the on/off state',r.h1);
 check(r.same0&&r.same1&&JSON.stringify(r.mi.layers)==='["off","on"]','save/open: both masks byte-identical, off state kept',r.mi);
 check(r.d.max<2e-3,'save/open: picture the same (float16 file storage only)',r.d);
 check(p.errs.length===0,'no console/page errors (files)',p.errs);await ctx.close();
 // older build opens the file (ignores the trailing mask blocks)
 const o=await open(b,OURL,{viewport:{width:1280,height:800}});const ro=await o.p.evaluate(async b64=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);try{const h=await paintAPI.openProjectBytes(u);return{ok:true,n:paintAPI.layers().length,W:h.W};}catch(e){return{ok:false,e:''+e};}},r.b64);
 check(ro.ok&&ro.n===2&&ro.W===250,'v0.54 opens a v0.55 file with masks (layers shown without masks)',ro);check(o.p.errs.length===0,'no errors in the older build',o.p.errs);await o.ctx.close();}
// ================= no mask: bit-identical to v0.54 =================
{console.log('== no-mask output vs '+OLD);
 const script=()=>{const A=paintAPI;A.pause(true);A.newCanvas(300,220);A.setMedium(1,'oil');A.selectPig(3);A.setSize(26);A.stroke([[.1,.3],[.9,.4]],.8);A.step(10);
  A.L.add();A.setMed('water');A.selectPig(6);A.setSize(40);A.stroke([[.15,.75],[.85,.6]],.7);A.step(40);A.L.blend('multiply');A.L.opacity(.7,true);
  A.L.add();A.setMedium(1,'oil');A.selectPig(1);A.setSize(20);A.stroke([[.5,.1],[.55,.9]],.7);A.step(10);A.L.select(1);A.step(5);A.render();
  const s=composite();const c0=readTarget(s,0),c1=readTarget(s,1);const lit=A.exportData('lit')[0][1];const px=lit.getContext('2d').getImageData(0,0,lit.width,lit.height).data;
  let h=0;const acc=a=>{for(let i=0;i<a.length;i++){h=(h*31+Math.round(a[i]*1e6))|0;}};acc(c0);acc(c1);let hp=0;for(let i=0;i<px.length;i++)hp=(hp*31+px[i])|0;return{h,hp,sum:c0.reduce((x,y)=>x+y,0)};};
 const res=[];for(const u of[OURL,URL]){const o=await open(b,u,{viewport:{width:1280,height:800}},true);res.push(await o.p.evaluate(script));check(o.p.errs.length===0,'no errors ('+(u===URL?'new':'old')+')',o.p.errs);await o.ctx.close();}
 check(res[0].h===res[1].h&&res[0].hp===res[1].hp&&res[0].sum>0,'painting with 3 layers, multiply 70%, live + baked layers: composite (float) and lit export bit-identical to v0.54',res);}
// ================= replay =================
{console.log('== replay');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 await p.evaluate(()=>{paintAPI.recSetPref(true,true);paintAPI.newCanvas(384,288);paintAPI.pause(true);});await p.waitForTimeout(400);
 await p.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return a;};
  A.setMedium(1,'oil');A.selectPig(6);A.setSize(30);A.stroke(ln(.1,.3,.9,.4,30),.8);A.step(6);
  A.maskAdd('hide');A.maskStroke([[30,100,.5],[200,110,.8],[350,120,1]],{v:1,o:.8,s:40});A.maskStroke([[100,40],[120,250]],{v:0,o:.6,s:30});A.step(4);
  A.L.add();A.setMed('water');A.setSize(40);A.selectPig(1);A.stroke(ln(.08,.7,.92,.74,30),.7);A.step(6);
  A.selShape('ellipse',0,[60,140,300,280]);A.maskAdd('sel');A.selNone();A.maskInvert();A.maskStroke([[80,200],[300,210]],{v:1,o:1,s:24});A.undo();A.redo();
  A.maskEnable(false);A.maskEnable(true);A.L.select(0);A.maskApply();A.undo();A.redo();A.L.select(1);A.maskStroke([[50,60],[330,240]],{v:0,o:1,s:20});A.step(4);});
 const info=await p.evaluate(()=>paintAPI.recInfo());check(info&&info.on&&info.events>8,'recording captured the mask session',info);
 const L0=await p.evaluate(()=>paintAPI.exportData('lit')[0][1].toDataURL('image/png'));
 await p.keyboard.press('y');let ok=null;{const t0=Date.now();while(Date.now()-t0<90000&&!ok){ok=await p.evaluate(()=>paintAPI.replayState().ready);await p.waitForTimeout(200);}}check(ok,'replay opens');
 await p.selectOption('#rpSpd','64');
 {const t0=Date.now();let dn=false;while(Date.now()-t0<300000&&!dn){dn=await p.evaluate(()=>paintAPI.replayState().done);await p.waitForTimeout(250);}check(dn,'replay reaches the end');}
 await p.evaluate(()=>paintAPI.replaySnap());let R=null;{const t0=Date.now();while(Date.now()-t0<90000&&!R){R=await p.evaluate(()=>paintAPI.replaySnapResult());await p.waitForTimeout(200);}}
 const df=R?await p.evaluate(async([a,b])=>{const ld=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});const[A,B]=await Promise.all([ld(a),ld(b)]);const c=document.createElement('canvas');c.width=A.width;c.height=A.height;const g=c.getContext('2d');g.drawImage(A,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(B,0,0);const db=g.getImageData(0,0,c.width,c.height).data;let n=0,sm=0;for(let i=0;i<da.length;i+=4){const d=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2]);sm+=d;if(d>48)n++;}return{frac:n/(da.length/4),mean:sm/(da.length/4)/3};},[L0,R.url||R]):null;
 check(df&&df.frac<.01&&df.mean<1.5,'replayed picture (mask strokes, from selection, invert, undo/redo, on/off, apply) matches the live painting',df);
 check(p.errs.length===0,'no console/page errors (replay)',p.errs);await ctx.close();}
// ================= desktop UI =================
{console.log('== desktop UI');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);paintAPI.pause(true);__rect([60,60,340,240],'#cc3322');paintAPI.fit();setPanel(true,'lay');});await p.waitForTimeout(300);
 const vis=sel=>p.evaluate(s=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&!e.closest('[hidden]')&&r.width>0;},sel);
 check(await vis('#lMask')&&!(await vis('#lMaskRow'))&&!(await vis('.ly .lmk')),'Layers tab: "+ Mask" button, no mask row / chip yet');
 const row=await p.evaluate(()=>[...document.querySelectorAll('#lBtns button')].map(e=>{const r=e.getBoundingClientRect();return[e.id,Math.round(r.top),Math.round(r.width)];}));check(row.length===8&&row.slice(0,4).every(x=>x[1]===row[0][1]&&x[2]>=28)&&row.slice(4).every(x=>x[1]===row[4][1]&&x[1]>row[0][1]&&x[2]>=28),'8 layer buttons in two rows of 4 (v0.56 added + Adjustment)',row);
 await p.click('#lMask');check(await vis('#lMaskAdd'),'+ Mask shows Reveal all / Hide all / From selection');check(await p.evaluate(()=>document.getElementById('lmSel').classList.contains('na')),'From selection greyed without a selection');
 let u0=await U(p);await p.click('#lmRev');check((await A('maskInfo')).has&&(await U(p))===u0+1&&!(await vis('#lMaskAdd')),'Reveal all adds a mask (menu closes)');
 check(await vis('.ly.on .lmk')&&await vis('#lMaskRow'),'mask chip on the layer row + mask row shown');
 await p.click('.ly.on .lmk');check((await A('maskInfo')).brush&&await vis('#mb')&&!(await vis('#eb')),'chip click: Mask brush on, mask bar shown');
 check(await p.evaluate(()=>document.querySelector('.ly.on .lmk').classList.contains('edit')&&document.getElementById('dEdit').classList.contains('on')),'chip and Edit button show the mask-editing state');
 const sr=await p.evaluate(()=>{const r=paintAPI.sheetRect(),c=cv.getBoundingClientRect();return{x0:c.left+r.left,x1:c.left+r.right,y0:c.top+r.top,y1:c.top+r.bottom};});const pt=(u,v)=>[sr.x0+(sr.x1-sr.x0)*u,sr.y0+(sr.y1-sr.y0)*v];
 const h0=await p.evaluate(()=>paintAPI.olHeight().h.some(v=>v>0));u0=await U(p);
 const drag=async(a,c)=>{await p.mouse.move(a[0],a[1]);await p.mouse.down();for(let i=1;i<=10;i++)await p.mouse.move(a[0]+(c[0]-a[0])*i/10,a[1]+(c[1]-a[1])*i/10);await p.mouse.up();await p.waitForTimeout(150);};
 await drag(pt(.2,.5),pt(.8,.5));const mid=await p.evaluate(()=>paintAPI.maskPixel(200,150));check(mid===0&&(await U(p))===u0+1,'mouse drag paints the mask black (hides), one undo step',mid);
 check((await p.evaluate(()=>paintAPI.olHeight().h.some(v=>v>0)))===h0,'mask brush never puts paint on the canvas');
 await p.click('#mbSwap');check((await A('maskVal'))===1&&(await p.evaluate(()=>document.getElementById('mbSwap').textContent))==='Show','swap: now paints white (Show)');
 await drag(pt(.5,.3),pt(.5,.7));check((await p.evaluate(()=>paintAPI.maskPixel(200,150)))===255,'white stroke reveals again');
 const samp=()=>p.evaluate(()=>{paintAPI.render();const r=paintAPI.sheetRect();const g=document.createElement('canvas');g.width=cv.width;g.height=cv.height;const c=g.getContext('2d');c.drawImage(cv,0,0);const d=cv.width/cv.getBoundingClientRect().width;
  const at=(u,v)=>{const x=Math.round((r.left+(r.right-r.left)*u)*d),y=Math.round((r.top+(r.bottom-r.top)*v)*d);return Array.from(c.getImageData(x,y,1,1).data);};return{hid:at(.3,.5),shown:at(.5,.5)};});
 const ov0=await samp();
 await p.click('#mbOv');check((await A('maskInfo')).ov&&await p.evaluate(()=>document.getElementById('lmOv').classList.contains('on')),'overlay toggle (bar and Layers tab in sync)');
 const ov1=await samp();const rg=q=>q[0]-q[1];
 check(rg(ov1.hid)>rg(ov0.hid)+40&&ov1.shown.slice(0,3).every((v,i)=>Math.abs(v-ov0.shown[i])<=3),'red overlay tints hidden areas only',{ov0,ov1});
 await p.screenshot({path:path.resolve(__dirname,'_wip/v055/ui-desktop.png')});
 await p.click('#mbOv');u0=await U(p);await p.click('#mbInv');check((await U(p))===u0+1&&(await p.evaluate(()=>paintAPI.maskPixel(200,150)))===0,'Invert button');
 await p.click('#mbOn');check(!(await A('maskInfo')).on,'eye button turns the mask off');await p.click('.ly.on .lmk',{modifiers:['Shift']});check((await A('maskInfo')).on,'Shift+click on the chip turns it back on');
 await p.keyboard.press('Escape');check(!(await A('maskInfo')).brush&&!(await vis('#mb')),'Esc leaves the Mask brush');
 await p.click('#lmBrush');check((await A('maskInfo')).brush,'Layers tab Mask brush button');await p.click('#dBrush');check(!(await A('maskInfo')).brush,'choosing the paint brush leaves the Mask brush');
 await p.click('#dEdit');await p.click('#ef [data-mk]');check((await A('maskInfo')).brush,'Edit flyout: Mask brush');await p.click('#mbOk');check(!(await A('maskInfo')).brush,'Done button');
 u0=await U(p);await p.click('#lmApply');check(!(await A('maskInfo')).has&&(await U(p))===u0+1,'Apply button bakes the mask');await A('undo');
 await p.click('#lmDel');check(!(await A('maskInfo')).has,'Delete button');await A('undo');
 // mask brush on a layer without a mask adds one
 await p.evaluate(()=>{paintAPI.L.add();});await p.click('#dEdit');await p.click('#ef [data-mk]');check((await A('maskInfo')).has&&(await A('maskInfo')).brush,'Mask brush on a layer without a mask adds a reveal-all mask');
 await A('maskBrush',false);await A('selShape','rect',0,[50,50,150,150]);await p.evaluate(()=>{paintAPI.L.add();});await p.click('#lMask');await p.click('#lmSel');check((await A('maskInfo')).has&&(await p.evaluate(()=>paintAPI.maskPixel(100,100)))===255&&(await p.evaluate(()=>paintAPI.maskPixel(10,10)))===0,'From selection button');
 check(p.errs.length===0,'no console/page errors (desktop UI)',p.errs);await ctx.close();}
// ================= phone =================
{console.log('== phone');const{ctx,p}=await open(b,URL,{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);__rect([60,60,340,240],'#2a6fb0');});await p.waitForTimeout(400);
 await p.tap('#tLay');await p.waitForTimeout(300);await p.tap('#lMask');await p.waitForTimeout(150);await p.tap('#lmHide');await p.waitForTimeout(200);check((await A('maskInfo')).has,'phone: + Mask > Hide all');
 const g=await p.evaluate(()=>{const R=e=>{const r=e.getBoundingClientRect();return{id:e.id||e.className,w:r.width,h:r.height,l:r.left,r:r.right,t:r.top,b:r.bottom};};const vw=innerWidth;
  const bt=[...document.querySelectorAll('#lBtns button,#lMaskRow button,.ly.on .lmk')].map(R);return{bt,vw,ov:document.getElementById('lBody').scrollWidth>document.getElementById('lBody').clientWidth+1};});
 check(g.bt.length===15&&g.bt.every(r=>r.w>=44&&r.h>=44&&r.l>=0&&r.r<=g.vw),'phone: 8 layer buttons, 6 mask buttons and the chip are >= 44 px and on screen',g.bt.filter(r=>r.w<44||r.h<44||r.r>g.vw));check(!g.ov,'phone: Layers tab has no horizontal overflow');
 await p.tap('.ly.on .lmk');await p.waitForTimeout(200);check((await A('maskInfo')).brush,'phone: tap chip = Mask brush');await p.tap('#tLay');await p.waitForTimeout(300);
 await A('maskVal',1);const sr=await p.evaluate(()=>{const r=paintAPI.sheetRect(),c=cv.getBoundingClientRect();return{x0:c.left+r.left,x1:c.left+r.right,y0:c.top+r.top,y1:c.top+r.bottom};});const pt=(u,v)=>[sr.x0+(sr.x1-sr.x0)*u,sr.y0+(sr.y1-sr.y0)*v];
 const cdp=await ctx.newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i,radiusX:4,radiusY:4,force:.5}))});
 let u0=await U(p);const a=pt(.2,.5),c=pt(.8,.5);await T('touchStart',[a]);for(let i=1;i<=10;i++){await T('touchMove',[[a[0]+(c[0]-a[0])*i/10,a[1]]]);await p.waitForTimeout(16);}await T('touchEnd',[]);await p.waitForTimeout(300);
 check((await p.evaluate(()=>paintAPI.maskPixel(200,150)))===255&&(await U(p))===u0+1,'phone: one-finger drag paints the mask (white reveals), one undo step');
 u0=await U(p);const v0=await p.evaluate(()=>paintAPI.view.s);const m=pt(.5,.3);await T('touchStart',[[m[0]-50,m[1]],[m[0]+50,m[1]]]);for(let i=1;i<=8;i++)await T('touchMove',[[m[0]-50-i*6,m[1]],[m[0]+50+i*6,m[1]]]);await T('touchEnd',[]);await p.waitForTimeout(300);
 check((await p.evaluate(()=>paintAPI.view.s))>v0*1.05&&(await U(p))===u0&&(await p.evaluate(()=>paintAPI.maskPixel(200,90)))===0,'phone: two-finger pinch zooms, paints nothing on the mask',{u0,u:await U(p)});
 await p.evaluate(()=>paintAPI.homeView());await p.waitForTimeout(300);
 const q=await p.evaluate(()=>{const R=id=>{const e=document.getElementById(id);const r=e&&e.getBoundingClientRect();return r&&r.width?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};const ov=(a,b)=>a&&b&&!(a.r<=b.l+.5||a.l>=b.r-.5||a.b<=b.t+.5||a.t>=b.b-.5);const mb=R('mb');
  return{mb,vw:innerWidth,vh:innerHeight,ov:['rail','colc','viewc','barR','barL','mView'].filter(id=>ov(mb,R(id))),bt:[...document.querySelectorAll('#mb .ib')].map(e=>{const r=e.getBoundingClientRect();return[r.width,r.height];})};});
 check(q.mb&&q.bt.length===6&&q.bt.every(x=>x[0]>=44&&x[1]>=44)&&q.mb.l>=0&&q.mb.r<=q.vw&&q.mb.b<=q.vh&&q.ov.length===0,'phone: mask bar 6 buttons >= 44 px, on screen, no overlaps',q);
 await p.screenshot({path:path.resolve(__dirname,'_wip/v055/ui-phone.png')});
 for(const [w,h] of [[844,390],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(500);
  const z=await p.evaluate(()=>{const R=id=>{const e=document.getElementById(id);const r=e&&e.getBoundingClientRect();return r&&r.width?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};const ov=(a,b)=>a&&b&&!(a.r<=b.l+.5||a.l>=b.r-.5||a.b<=b.t+.5||a.t>=b.b-.5);const mb=R('mb');
   return{mb,vw:innerWidth,vh:innerHeight,ov:['rail','colc','viewc','barR','barL','mView'].filter(id=>ov(mb,R(id))),bt:[...document.querySelectorAll('#mb .ib')].every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;})};});
  check(z.mb&&z.bt&&z.mb.l>=0&&z.mb.r<=z.vw&&z.mb.b<=z.vh&&z.ov.length===0,'phone '+w+'x'+h+': mask bar on screen, >= 44 px, no overlaps',z);}
 await p.tap('#mbOk');check(!(await A('maskInfo')).brush,'phone: Done');
 check(p.errs.length===0,'no console/page errors (phone)',p.errs);await ctx.close();}
await b.close();console.log(fails?('FAILED '+fails+' of '+n):('ALL PASS '+n+'/'+n));process.exit(fails?1:0);})().catch(e=>{console.log('ERROR',e);process.exit(2);});
