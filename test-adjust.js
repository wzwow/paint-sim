// v0.56 adjustment layers test (headless Playwright + SwiftShader). Exit 0 = pass.
// Usage: node test-adjust.js [file] [--old index-v0.55.html]
// pixels: Brightness/Contrast, Hue/Saturation (+colourize), Levels vs a CPU reference (gamma-space maths); identity = bit-identical; relief never
// changes; same result whether the adjustment is below, active or above the live layer; mask + opacity; merge down = composite; transparent
// alpha; painting / pixel edits refused; slider preview + release = one undo step and one recorded event; save/open (+ v0.55 opens it);
// per-layer export skips adjustments; no adjustment = bit-identical to v0.55; texture leak; replay; desktop + phone UI.
const {chromium}=require('playwright');const path=require('path');
const args=process.argv.slice(2);const oi=args.indexOf('--old');const OLD=oi>=0?args[oi+1]:'index-v0.55.html';
const tgt=args.find((a,i)=>!a.startsWith('--')&&args[i-1]!=='--old')||'index.html';const URL=/^(https?|file):/.test(tgt)?tgt:'file://'+path.resolve(__dirname,tgt);
const OURL='file://'+path.resolve(__dirname,OLD);
let fails=0,n=0;const check=(c,m,x)=>{n++;console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x).slice(0,700)));if(!c)fails++;};
const LAUNCH={args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
const SEED=`(()=>{let s=987654321;Math.random=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};})();`;
async function open(b,url,vp,seed){const ctx=await b.newContext(vp);if(seed)await ctx.addInitScript(SEED);const p=await ctx.newPage();const errs=[];p.errs=errs;p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto(url+(url.includes('?')?'&':'?')+'welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:120000});await p.waitForTimeout(500);
 await p.evaluate(()=>{
  window.__comp=()=>{const s=composite();return[readTarget(s,0),readTarget(s,1)];};window.__C={};window.__cs=k=>{__C[k]=__comp();return true;};
  window.__cd=(a,b,f)=>{const A=__C[a],B=b?__C[b]:__comp();let d=0,c=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(f&&!f(x,y))continue;const i=(y*W+x)*4;for(let k=0;k<2;k++)for(let j=0;j<4;j++){const e=Math.abs(A[k][i+j]-B[k][i+j]);if(e>0)c++;if(e>d)d=e;}}return{max:d,cnt:c};};
  window.__rect=(r,c)=>{paintAPI.selShape('rect',0,r);document.getElementById('col').value=c;paintAPI.selFill();paintAPI.selNone();};
  // CPU reference of the adjustment pass (same formulas as FS.adj, float64)
  const hsl=c=>{const mx=Math.max(...c),mn=Math.min(...c),l=(mx+mn)/2,d=mx-mn;if(d<1e-6)return[0,0,l];const s=l>.5?d/(2-mx-mn):d/(mx+mn);let h;if(mx===c[0])h=(c[1]-c[2])/d+(c[1]<c[2]?6:0);else if(mx===c[1])h=(c[2]-c[0])/d+2;else h=(c[0]-c[1])/d+4;return[h/6,s,l];};
  const h2=(p,q,t)=>{t=t-Math.floor(t);if(t<1/6)return p+(q-p)*6*t;if(t<.5)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p;};
  const rgb=h=>{if(h[1]<1e-6)return[h[2],h[2],h[2]];const q=h[2]<.5?h[2]*(1+h[1]):h[2]+h[1]-h[2]*h[1],p=2*h[2]-q;return[h2(p,q,h[0]+1/3),h2(p,q,h[0]),h2(p,q,h[0]-1/3)];};
  const cl=v=>Math.min(1,Math.max(0,v));
  window.__F=(t,P,g)=>{const p=paintAPI.adjNorm(t,P);let o;
   if(t==='bc'){const e=Math.pow(2,-p.b/70),k=Math.pow(4,p.c/100);o=g.map(v=>(Math.pow(v,e)-.5)*k+.5);}
   else if(t==='hsl'){let h=hsl(g);const hh=p.h/360;if(p.col){h=[hh-Math.floor(hh),p.s>=0?.25+.75*p.s/100:.25*(1+p.s/100),h[2]];}else{let x=h[0]+hh;x=x-Math.floor(x);h=[x,cl(h[1]*(1+p.s/100)),h[2]];}o=rgb(h);const L=p.l/100;o=o.map(v=>L>0?v+(1-v)*L:v*(1+L));}
   else{o=g.map(v=>{let x=cl((v-p.ib/255)/Math.max((p.iw-p.ib)/255,1e-4));x=Math.pow(x,1/p.g);return p.ob/255+x*(p.ow-p.ob)/255;});}
   return o.map(cl);};
  // worst gamma-space error of the current composite vs reference applied to snapshot k (op = opacity, f = region filter)
  window.__ref=(k,t,P,op,f)=>{const A=__C[k],B=__comp();op=op==null?1:op;let worst=0,cnt=0,rel=0,alpha=0,moved=0;
   for(let i=0;i<W*H;i++){const x=i%W,y=(i/W)|0;for(let j=0;j<4;j++){rel=Math.max(rel,Math.abs(A[1][i*4+j]-B[1][i*4+j]));}alpha=Math.max(alpha,Math.abs(A[0][i*4+3]-B[0][i*4+3]));
    const a=A[0][i*4+3];if(a<=1e-4)continue;if(f&&!f(x,y))continue;const g0=[0,1,2].map(j=>Math.pow(cl(A[0][i*4+j]/a),1/2.2));const F=__F(t,P,g0);const e=g0.map((v,j)=>v+(F[j]-v)*op);
    const g1=[0,1,2].map(j=>Math.pow(cl(B[0][i*4+j]/a),1/2.2));for(let j=0;j<3;j++){const d=Math.abs(g1[j]-e[j]);if(d>worst)worst=d;moved=Math.max(moved,Math.abs(g1[j]-g0[j]));}cnt++;}
   return{worst:+worst.toFixed(5),cnt,rel,alpha,moved:+moved.toFixed(3)};};});
 return{ctx,p};}
const U=async p=>(await p.evaluate(()=>paintAPI.info())).undo;
(async()=>{const b=await chromium.launch(LAUNCH);
// ================= pixel maths =================
{console.log('== pixels');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 const E=(f,...a)=>p.evaluate(f,...a);const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await E(()=>{paintAPI.pause(true);paintAPI.newCanvas(256,256);
  const cols=['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#46f0f0','#f032e6','#bcf60c','#fabebe','#008080','#e6beff','#9a6324','#fffac8','#800000','#202020'];
  cols.forEach((c,i)=>__rect([8+(i%4)*60,8+((i/4)|0)*60,62+(i%4)*60,62+((i/4)|0)*60],c));
  paintAPI.setMedium(1,'oil');paintAPI.setSize(18);paintAPI.stroke([[.1,.45],[.9,.5]],.75);paintAPI.step(30);editCommit('copy',[]);paintAPI.render();__cs('C0');while(SNAP.length)dropOldest();gcTex();});
 const rel0=await E(()=>{let h=0;for(let i=0;i<__C.C0[1].length;i+=4)h+=__C.C0[1][i];return h;});check(rel0>0,'test picture has colour patches, paper ground and oil relief',rel0);
 // identity
 let u0=await U(p);check(await A('adjAdd','bc'),'+ Brightness/Contrast');check((await U(p))===u0+1,'adding = one undo step');
 let li=await E(()=>paintAPI.layersInfo());check(li.length===2&&li[1].kind==='adj'&&li[1].active&&!li[1].has&&!li[1].draws,'adjustment layer: active, no texture, identity draws nothing',li[1]);
 check((await E(()=>__cd('C0'))).max===0,'identity Brightness/Contrast: composite bit-identical');
 const cases=[['bc',{b:40,c:30}],['bc',{b:-60,c:-40}],['bc',{b:0,c:100}],['hsl',{h:90,s:40,l:-20}],['hsl',{h:-150,s:-100,l:30}],['hsl',{h:30,s:60,l:10,col:1}],['lv',{ib:30,g:1.6,iw:220,ob:10,ow:240}],['lv',{ib:0,g:.5,iw:255,ob:40,ow:200}]];
 let last='bc';
 for(const[t,P]of cases){if(t!==last){await E(()=>paintAPI.L.del());await A('adjAdd',t);last=t;check((await E(()=>__cd('C0'))).max===0,'identity '+t+': composite bit-identical');}
  await A('adjSet',Object.assign({},(await E(t=>paintAPI.adjNorm(t,{}),t)),P));const r=await E(([t,P])=>__ref('C0',t,P),[t,P]);
  check(r.cnt>50000&&r.worst<=1.5/255&&r.moved>.05,t+' '+JSON.stringify(P)+': matches the CPU reference (<= 1.5/255 gamma), picture changed',r);
  check(r.rel===0&&r.alpha===0,t+': relief/gloss channels and alpha untouched (exact)',r);}
 // opacity + mask
 await A('adjSet',{ib:30,g:1.6,iw:220,ob:10,ow:240});const LV={ib:30,g:1.6,iw:220,ob:10,ow:240};
 await E(()=>paintAPI.L.opacity(.5,true));let r=await E(P=>__ref('C0','lv',P,.5),LV);check(r.worst<=1.5/255&&r.cnt>50000,'layer opacity 50%: half-way mix in gamma space',r);await A('undo');
 const um0=await U(p);await A('selShape','rect',0,[40,50,150,130]);await A('maskAdd','sel');await A('selNone');
 r=await E(P=>[__ref('C0','lv',P,1,(x,y)=>x>=40&&x<150&&y>=50&&y<130),__cd('C0',null,(x,y)=>!(x>=40&&x<150&&y>=50&&y<130))],LV);
 check(r[0].worst<=1.5/255&&r[1].max===0,'mask on the adjustment: full effect inside, exact original outside',r);
 await A('maskInvert');r=await E(P=>[__ref('C0','lv',P,1,(x,y)=>!(x>=40&&x<150&&y>=50&&y<130)),__cd('C0',null,(x,y)=>x>=40&&x<150&&y>=50&&y<130)],LV);check(r[0].worst<=1.5/255&&r[1].max===0,'inverted mask: the other way round',r);
 const um1=await U(p);check(!(await A('maskApply'))&&(await U(p))===um1&&(await A('maskInfo')).has,'Apply mask is refused on an adjustment layer (it stays a mask)');while((await U(p))>um0)await A('undo');check(!(await A('maskInfo')).has,'undo mask');
 // hidden / 0 %
 await E(()=>paintAPI.L.vis(1,false));check((await E(()=>__cd('C0'))).max===0,'hidden adjustment: bit-identical to none');await A('undo');
 await E(()=>paintAPI.L.opacity(0,true));check((await E(()=>__cd('C0'))).max===0,'0 % adjustment: bit-identical to none');await A('undo');
 // painting / pixel edits refused
 const h0=await E(()=>paintAPI.olHeight().h.reduce((s,v)=>s+v,0));u0=await U(p);
 check((await A('stroke',[[.2,.2],[.8,.8]],.8))===false,'paint stroke on an adjustment layer is refused');
 await A('selShape','rect',0,[10,10,100,100]);const us=await U(p);check((await E(()=>editCommit('fill',['#ff0000'])))===false&&(await U(p))===us,'selection fill refused');await A('selNone');
 check((await E(()=>xfStart()))===false,'Move & transform refused');
 check((await E(()=>paintAPI.olHeight().h.reduce((s,v)=>s+v,0)))===h0&&(await E(()=>paintAPI.layers()[1].has))===false,'nothing painted, layer still has no texture');while((await U(p))>u0)await A('undo');
 // below / active / above agree
 await E(()=>{paintAPI.L.select(0);paintAPI.L.add();paintAPI.setMedium(1,'oil');paintAPI.selectPig(6);paintAPI.setSize(26);paintAPI.stroke([[.2,.15],[.25,.9]],.8);paintAPI.step(10);editCommit('copy',[]);
  paintAPI.L.select(2);paintAPI.L.down();});// stack: paint0, adj, paint2? -> after down: [paint0, adj(levels), paint1]
 li=await E(()=>paintAPI.layersInfo().map(l=>l.kind+(l.active?'*':'')));check(JSON.stringify(li)==='["paint","adj*","paint"]','stack: paint / adjustment / paint',li);
 await E(()=>__cs('ACT'));await E(()=>{paintAPI.L.select(2);});let d1=await E(()=>__cd('ACT'));await E(()=>{paintAPI.L.select(0);});let d2=await E(()=>__cd('ACT'));
 check(d1.max<2e-3&&d2.max<2e-3,'adjustment below the live layer, active, or above it: same picture',[d1,d2]);
 await E(()=>paintAPI.L.select(1));
 // events + undo per slider release
 await E(()=>paintAPI.recSetPref&&0);u0=await U(p);
 const ev0=await E(()=>REC?REC.ev.length:0);await E(()=>{for(let i=1;i<=8;i++)paintAPI.adjPreview({g:1+i*.1});});
 let ai_=await A('adjInfo');check(ai_.active.p.g===1.8&&(await U(p))===u0,'slider preview: live change, no undo step yet',ai_.active.p);
 await A('adjCommit',{g:1.8});check((await U(p))===u0+1&&(await A('adjInfo')).active.p.g===1.8,'release: one undo step');
 const ev1=await E(()=>REC?REC.ev.length:0);const evs=await E(n=>REC?REC.ev.slice(n).map(e=>e[0]+':'+(e[3]||'')):[],ev0);
 check(evs.filter(x=>x.startsWith('L:')).length<=1&&!evs.some(x=>x==='L:adjPreview'),'one recorded event per release (or none when not recording)',evs);
 await A('undo');check((await A('adjInfo')).active.p.g===1.6,'undo restores the value before the drag');await A('redo');check((await A('adjInfo')).active.p.g===1.8,'redo');
 // merge down = composite (transparent ground, adjustment on the bottom paint layer)
 await E(()=>{paintAPI.L.select(2);paintAPI.L.del();paintAPI.L.select(1);paintAPI.setSurface({show:false});paintAPI.render();__cs('MG');});
 const t0=await E(()=>{const c=__C.MG[0];let a=0;for(let i=3;i<c.length;i+=4)if(c[i]<.5)a++;return a;});
 u0=await U(p);await E(()=>paintAPI.L.merge());li=await E(()=>paintAPI.layersInfo());let dm=await E(()=>__cd('MG'));
 check(li.length===1&&li[0].kind==='paint'&&dm.max<3e-3&&t0>1000&&(await U(p))===u0+1,'merge down applies the adjustment to the layer below: same picture (incl. transparent areas)',{dm,t0,li});
 await A('undo');check((await E(()=>paintAPI.layersInfo()))[1].kind==='adj'&&(await E(()=>__cd('MG'))).max===0,'undo merge');
 // transparent export: alpha unchanged
 const al=await E(()=>{const lt=paintAPI.exportData('flat')[0][1];const a=lt.getContext('2d').getImageData(0,0,lt.width,lt.height).data;paintAPI.L.vis(1,false);const lt2=paintAPI.exportData('flat')[0][1];const b2=lt2.getContext('2d').getImageData(0,0,lt.width,lt.height).data;paintAPI.undo();
  let da=0,dc=0;for(let i=0;i<a.length;i+=4){da=Math.max(da,Math.abs(a[i+3]-b2[i+3]));dc=Math.max(dc,Math.abs(a[i]-b2[i]));}return{da,dc};});
 check(al.da===0&&al.dc>10,'flat export includes the adjustment, transparent alpha unchanged',al);
 const lx=await E(()=>paintAPI.exportData('layers').map(x=>x[0]));check(lx.length===1&&!lx.some(n=>/Levels/.test(n)),'per-layer PNG export skips the adjustment layer',lx);
 // merge onto an adjustment is refused
 await E(()=>{paintAPI.L.add();});u0=await U(p);await E(()=>paintAPI.L.merge());check((await E(()=>paintAPI.layers().length))===3&&(await U(p))===u0,'merging a paint layer onto an adjustment layer is refused');
 // painting on a new paint layer above works
 check((await A('stroke',[[.2,.2],[.8,.3]],.8))!==false,'painting on a paint layer above the adjustment works');
 // histogram
 await E(()=>{paintAPI.L.select(1);});const hg=await A('adjHist');check(Array.isArray(hg)&&hg.length===256&&hg.reduce((s,v)=>s+v,0)>1000,'Levels histogram (256 bins) of the picture below',hg&&hg.reduce((s,v)=>s+v,0));
 // leak
 const g0=(await A('info')).gpuMB;for(let i=0;i<6;i++){await A('adjAdd',['bc','hsl','lv'][i%3],{});await A('adjSet',{b:i*10,s:i*10,g:1.2});}for(let i=0;i<12;i++)await A('undo');
 await E(()=>{paintAPI.redo();paintAPI.undo();});const g1=(await A('info')).gpuMB;check(g1<=g0+.3,'6 adjustment layers added + edited, undone: GPU memory back',[g0,g1]);
 check(p.errs.length===0,'no console/page errors (pixels)',p.errs);await ctx.close();}
// ================= save / open, older build =================
{console.log('== files');const{ctx,p}=await open(b,URL,{viewport:{width:1280,height:800}});const E=(f,...a)=>p.evaluate(f,...a);
 const r=await E(async()=>{const A=paintAPI;A.pause(true);A.newCanvas(250,190);__rect([20,20,120,120],'#aa3311');A.L.add();__rect([80,60,230,170],'#1144aa');
  const hd=async by=>{const raw=new Uint8Array(await new Response(new Blob([by]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());const hl=new DataView(raw.buffer).getUint32(4,true);return JSON.parse(new TextDecoder().decode(raw.subarray(8,8+hl)));};
  const h0=await hd(await A.saveProjectBytes());
  A.adjAdd('hsl',{h:120,s:30,l:0});A.maskAdd('hide');A.maskStroke([[30,95],[220,95]],{v:1,o:.8,s:40});A.L.select(0);A.adjAdd('lv',{ib:20,g:1.4,iw:230});A.L.opacity(.7,true);A.L.vis(1,false);
  __cs('S');const by=await A.saveProjectBytes();const h1=await hd(by);
  await A.openProjectBytes(by);A.render();const li=A.layersInfo();const d=__cd('S');const mi=A.maskInfo();
  let s='';const u8=new Uint8Array(by);for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
  return{h0:{v:h0.version,kinds:h0.layers.some(l=>'kind' in l||'adj' in l)},h1:{v:h1.version,l:h1.layers.map(l=>[l.kind||'',l.adj?l.adj.t:'',l.has])},li:li.map(l=>[l.kind,l.adj&&l.adj.t,l.adj&&l.adj.p,l.op,l.vis]),masks:mi.layers,d,b64:btoa(s)};});
 check(r.h0.v===10&&!r.h0.kinds,'a painting without adjustment layers is saved exactly as before (version 10, no new keys)',r.h0);
 check(r.h1.v===11&&JSON.stringify(r.h1.l)==='[["","",true],["adj","lv",false],["","",true],["adj","hsl",false]]','file version 11 lists the adjustment layers (no texture blocks)',r.h1);
 check(r.li[1][0]==='adj'&&r.li[1][2].ib===20&&r.li[1][2].g===1.4&&r.li[1][3]===.7&&r.li[1][4]===false&&r.li[3][2].h===120&&JSON.stringify(r.masks)==='[null,null,null,"on"]','save/open: types, values, opacity, visibility and the adjustment mask kept',{li:r.li,m:r.masks});
 check(r.d.max<2e-3,'save/open: picture the same (float16 file storage only)',r.d);
 check(p.errs.length===0,'no console/page errors (files)',p.errs);await ctx.close();
 const o=await open(b,OURL,{viewport:{width:1280,height:800}});const ro=await o.p.evaluate(async b64=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);try{const h=await paintAPI.openProjectBytes(u);return{ok:true,n:paintAPI.layers().length,W:h.W};}catch(e){return{ok:false,e:''+e};}},r.b64);
 check(ro.ok&&ro.n===4&&ro.W===250,'v0.55 opens a v0.56 file with adjustment layers (shown as empty layers)',ro);check(o.p.errs.length===0,'no errors in the older build',o.p.errs);await o.ctx.close();}
// ================= no adjustment: bit-identical to v0.55 =================
{console.log('== no-adjustment output vs '+OLD);
 const script=()=>{const A=paintAPI;A.pause(true);A.newCanvas(300,220);A.setMedium(1,'oil');A.selectPig(3);A.setSize(26);A.stroke([[.1,.3],[.9,.4]],.8);A.step(10);
  A.L.add();A.setMed('water');A.selectPig(6);A.setSize(40);A.stroke([[.15,.75],[.85,.6]],.7);A.step(40);A.L.blend('multiply');A.L.opacity(.7,true);A.maskAdd('hide');A.maskStroke([[20,110],[280,120]],{v:1,o:.8,s:60});
  A.L.add();A.setMedium(1,'oil');A.selectPig(1);A.setSize(20);A.stroke([[.5,.1],[.55,.9]],.7);A.step(10);A.L.select(1);A.step(5);A.render();
  const s=composite();const c0=readTarget(s,0),c1=readTarget(s,1);const lit=A.exportData('lit')[0][1];const px=lit.getContext('2d').getImageData(0,0,lit.width,lit.height).data;
  let h=0;const acc=a=>{for(let i=0;i<a.length;i++){h=(h*31+Math.round(a[i]*1e6))|0;}};acc(c0);acc(c1);let hp=0;for(let i=0;i<px.length;i++)hp=(hp*31+px[i])|0;return{h,hp,sum:c0.reduce((x,y)=>x+y,0)};};
 const res=[];for(const u of[OURL,URL]){const o=await open(b,u,{viewport:{width:1280,height:800}},true);res.push(await o.p.evaluate(script));check(o.p.errs.length===0,'no errors ('+(u===URL?'new':'old')+')',o.p.errs);await o.ctx.close();}
 check(res[0].h===res[1].h&&res[0].hp===res[1].hp&&res[0].sum>0,'painting with 3 layers, multiply 70%, mask, live + baked layers: composite (float) and lit export bit-identical to v0.55',res);}
// ================= replay =================
{console.log('== replay');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 await p.evaluate(()=>{paintAPI.recSetPref(true,true);paintAPI.newCanvas(384,288);paintAPI.pause(true);});await p.waitForTimeout(400);
 await p.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return a;};
  A.setMedium(1,'oil');A.selectPig(6);A.setSize(30);A.stroke(ln(.1,.3,.9,.4,30),.8);A.step(6);
  A.adjAdd('hsl');for(let i=1;i<=6;i++)A.adjPreview({h:i*20});A.adjCommit({h:120});A.adjSet({s:40});A.maskAdd('hide');A.maskStroke([[30,100,.5],[350,120,1]],{v:1,o:.8,s:60});A.step(2);
  A.L.add();A.setMed('water');A.setSize(40);A.selectPig(1);A.stroke(ln(.08,.7,.92,.74,30),.7);A.step(6);
  A.adjAdd('lv',{ib:25,g:1.3,iw:235});A.adjAdd('bc');A.adjSet({b:20,c:25});A.undo();A.redo();A.L.opacity(.6,true);A.L.select(1);A.L.down();A.step(4);
  A.L.select(2);A.L.merge();A.L.select(0);A.step(4);});
 const info=await p.evaluate(()=>paintAPI.recInfo());check(info&&info.on&&info.events>10,'recording captured the adjustment session',info);
 const nP=await p.evaluate(()=>REC.ev.filter(e=>e[0]==='L'&&e[3]==='adjSet').length);check(nP===3,'slider drag recorded once (adjSet events: commit + 2 direct sets)',nP);
 const L0=await p.evaluate(()=>paintAPI.exportData('lit')[0][1].toDataURL('image/png'));
 await p.keyboard.press('y');let ok=null;{const t0=Date.now();while(Date.now()-t0<120000&&!ok){ok=await p.evaluate(()=>paintAPI.replayState().ready);await p.waitForTimeout(200);}}check(ok,'replay opens');
 await p.selectOption('#rpSpd','64');
 {const t0=Date.now();let dn=false;while(Date.now()-t0<300000&&!dn){dn=await p.evaluate(()=>paintAPI.replayState().done);await p.waitForTimeout(250);}check(dn,'replay reaches the end');}
 await p.evaluate(()=>paintAPI.replaySnap());let R=null;{const t0=Date.now();while(Date.now()-t0<120000&&!R){R=await p.evaluate(()=>paintAPI.replaySnapResult());await p.waitForTimeout(200);}}
 const df=R?await p.evaluate(async([a,b])=>{const ld=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});const[A,B]=await Promise.all([ld(a),ld(b)]);const c=document.createElement('canvas');c.width=A.width;c.height=A.height;const g=c.getContext('2d');g.drawImage(A,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(B,0,0);const db=g.getImageData(0,0,c.width,c.height).data;let n=0,sm=0;for(let i=0;i<da.length;i+=4){const d=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2]);sm+=d;if(d>48)n++;}return{frac:n/(da.length/4),mean:sm/(da.length/4)/3};},[L0,R.url||R]):null;
 check(df&&df.frac<.01&&df.mean<1.5,'replayed picture (adjustments, slider release, mask, undo/redo, reorder, merge) matches the live painting',df);
 check(p.errs.length===0,'no console/page errors (replay)',p.errs);await ctx.close();}
// ================= desktop UI =================
{console.log('== desktop UI');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);paintAPI.pause(true);__rect([60,60,340,240],'#cc3322');paintAPI.fit();setPanel(true,'lay');});await p.waitForTimeout(300);
 const vis=sel=>p.evaluate(s=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&!e.closest('[hidden]')&&r.width>0;},sel);
 const row=await p.evaluate(()=>[...document.querySelectorAll('#lBtns button')].map(e=>{const r=e.getBoundingClientRect();return[e.id,Math.round(r.top),Math.round(r.width)];}));
 check(row.length===8&&row[7][0]==='lAdj'&&row.slice(0,4).every(x=>x[1]===row[0][1]&&x[2]>=28)&&row.slice(4).every(x=>x[1]===row[4][1]&&x[1]>row[0][1]&&x[2]>=28),'"+ Adjustment" is the 8th layer button (two rows of 4)',row);
 check(!(await vis('#lAdjAdd'))&&!(await vis('#lAdjSec')),'no adjustment menu / section until asked');
 await p.click('#lAdj');check(await vis('#lAdjAdd')&&(await p.evaluate(()=>document.getElementById('lAdj').getAttribute('aria-expanded')))==='true','+ Adjustment shows the adjustment types');
 await p.click('#lMask');check(!(await vis('#lAdjAdd'))&&await vis('#lMaskAdd'),'opening the mask menu closes the adjustment menu');await p.click('#lAdj');check(!(await vis('#lMaskAdd'))&&await vis('#lAdjAdd'),'and the other way round');
 let u0=await U(p);await p.click('#laBC');check((await A('adjInfo')).active&&(await A('adjInfo')).active.t==='bc'&&(await U(p))===u0+1&&!(await vis('#lAdjAdd')),'Brightness / Contrast button adds the layer (menu closes)');
 check(await vis('#lAdjSec')&&(await p.evaluate(()=>document.querySelectorAll('#laBody input[type=range]').length))===2&&(await p.evaluate(()=>document.getElementById('laTitle').textContent))==='Brightness/Contrast','adjustment section under the list: title + 2 sliders');
 check(await vis('.ly.on .lfx')&&!(await vis('.ly.on .lclr'))&&await p.evaluate(()=>document.getElementById('lblend').disabled),'row shows the fx badge (no clear-bin), blend picker disabled');
 const sl=await p.evaluate(()=>{const e=document.querySelector('#laBody input[data-k="b"]').getBoundingClientRect();return{x:e.left,y:e.top+e.height/2,w:e.width};});
 u0=await U(p);await p.mouse.move(sl.x+sl.w/2,sl.y);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(sl.x+sl.w/2+i*sl.w*.04,sl.y);await p.waitForTimeout(20);}
 const mid=await A('adjInfo');const um=await U(p);await p.mouse.up();await p.waitForTimeout(200);const aft=await A('adjInfo');
 check(mid.active.p.b>10&&um===u0,'dragging the Brightness slider previews live (no undo step while dragging)',{p:mid.active.p,um,u0});
 check((await U(p))===u0+1&&aft.active.p.b===mid.active.p.b,'releasing = one undo step',{u:await U(p),p:aft.active.p});
 check(/B \+\d+/.test(await p.evaluate(()=>document.querySelector('.ly.on .asum').textContent)),'row shows the values summary',await p.evaluate(()=>document.querySelector('.ly.on .asum').textContent));
 await p.click('#laReset');check((await A('adjInfo')).active.p.b===0&&(await U(p))===u0+2,'Reset button (one undo step)');
 // painting on the canvas is refused with a toast
 const sr=await p.evaluate(()=>{const r=paintAPI.sheetRect(),c=cv.getBoundingClientRect();return{x0:c.left+r.left,x1:c.left+r.right,y0:c.top+r.top,y1:c.top+r.bottom};});
 u0=await U(p);await p.mouse.move(sr.x0+(sr.x1-sr.x0)*.3,sr.y0+(sr.y1-sr.y0)*.5);await p.mouse.down();await p.mouse.move(sr.x0+(sr.x1-sr.x0)*.6,sr.y0+(sr.y1-sr.y0)*.5,{steps:6});await p.mouse.up();await p.waitForTimeout(200);
 check((await U(p))===u0&&/adjustment layer/i.test(await p.evaluate(()=>document.getElementById('toast').textContent)),'dragging on the canvas paints nothing and explains why',await U(p));
 await p.click('#lAdj');await p.click('#laHSL');check((await p.evaluate(()=>document.querySelectorAll('#laBody input[type=range]').length))===3&&await vis('#laCol'),'Hue/Saturation: 3 sliders + Colourize');
 u0=await U(p);await p.click('#laCol');check((await A('adjInfo')).active.p.col===1&&(await U(p))===u0+1,'Colourize checkbox (one undo step)');
 await p.click('#lAdj');await p.click('#laLV');check((await p.evaluate(()=>document.querySelectorAll('#laBody input[type=range]').length))===5&&await vis('#laHist'),'Levels: 5 sliders + histogram');
 await p.waitForTimeout(300);check(await p.evaluate(()=>{const c=document.getElementById('laHist').getContext('2d').getImageData(0,0,256,44).data;let n=0;for(let i=0;i<c.length;i+=4)if(c[i]>150)n++;return n>50;}),'histogram drawn');
 const g=await p.evaluate(()=>{const s=document.querySelector('#laBody input[data-k="g"]');s.value=String(Math.log10(2));s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return paintAPI.adjInfo().active.p.g;});check(g===2,'gamma slider is logarithmic (log10 2 -> 2.00)',g);
 await p.click('.ly[data-i="0"]');check(!(await vis('#lAdjSec'))&&!(await p.evaluate(()=>document.getElementById('lblend').disabled)),'selecting a paint layer hides the section, blend picker back');
 await p.screenshot({path:path.resolve(__dirname,'_wip/v056/ui-desktop.png')});
 check(p.errs.length===0,'no console/page errors (desktop UI)',p.errs);await ctx.close();}
// ================= phone =================
{console.log('== phone');const{ctx,p}=await open(b,URL,{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);__rect([60,60,340,240],'#2a6fb0');});await p.waitForTimeout(400);
 await p.tap('#tLay');await p.waitForTimeout(300);await p.tap('#lAdj');await p.waitForTimeout(150);
 let g=await p.evaluate(()=>[...document.querySelectorAll('#lAdjAdd button')].map(e=>{const r=e.getBoundingClientRect();return{w:r.width,h:r.height,r:r.right};}));check(g.length===7&&g.every(x=>x.w>=44&&x.h>=44&&x.r<=390),'phone: seven type buttons >= 44 px (v0.57: + Curves, Invert, Posterise, Threshold)',g);
 await p.tap('#laLV');await p.waitForTimeout(300);check((await A('adjInfo')).active&&(await A('adjInfo')).active.t==='lv','phone: + Adjustment > Levels');
 g=await p.evaluate(()=>{const R=e=>{const r=e.getBoundingClientRect();return{id:e.id||e.className,w:r.width,h:r.height,l:r.left,r:r.right};};const vw=innerWidth;
  const bt=[...document.querySelectorAll('#lBtns button,#laReset')].map(R);const sl=[...document.querySelectorAll('#laBody input[type=range]')].map(R);return{bt,sl,vw,ov:document.getElementById('lBody').scrollWidth>document.getElementById('lBody').clientWidth+1};});
 check(g.bt.length===9&&g.bt.every(r=>r.w>=44&&r.h>=44&&r.l>=0&&r.r<=g.vw),'phone: 8 layer buttons and Reset are >= 44 px and on screen',g.bt.filter(r=>r.w<44||r.h<44||r.r>g.vw));
 check(g.sl.length===5&&g.sl.every(r=>r.h>=24&&r.w>200&&r.r<=g.vw),'phone: 5 Levels sliders full width',g.sl);check(!g.ov,'phone: Layers tab has no horizontal overflow');
 await p.evaluate(()=>document.querySelector('#laBody input[data-k="iw"]').scrollIntoView({block:'center'}));await p.waitForTimeout(200);
 const sb=await p.evaluate(()=>{const e=document.querySelector('#laBody input[data-k="iw"]').getBoundingClientRect();return{x:e.left,y:e.top+e.height/2,w:e.width,inv:e.top>=0&&e.bottom<=innerHeight};});check(sb.inv,'phone: slider scrolls into view in the panel');
 const cdp=await ctx.newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i,radiusX:4,radiusY:4,force:.5}))});
 let u0=await U(p);const x1=sb.x+sb.w-4;await T('touchStart',[[x1,sb.y]]);for(let i=1;i<=10;i++){await T('touchMove',[[x1-i*sb.w*.03,sb.y]]);await p.waitForTimeout(16);}await T('touchEnd',[]);await p.waitForTimeout(300);
 let ai_=await A('adjInfo');check(ai_.active.p.iw<250&&(await U(p))===u0+1,'phone: dragging Input white with a finger = one undo step',{p:ai_.active.p,u:await U(p),u0});
 await p.screenshot({path:path.resolve(__dirname,'_wip/v056/ui-phone.png')});
 await p.evaluate(()=>setPanel(false));await p.waitForTimeout(300);
 const sr=await p.evaluate(()=>{const r=paintAPI.sheetRect(),c=cv.getBoundingClientRect();return{x0:c.left+r.left,x1:c.left+r.right,y0:c.top+r.top,y1:c.top+r.bottom};});const pt=(u,v)=>[sr.x0+(sr.x1-sr.x0)*u,sr.y0+(sr.y1-sr.y0)*v];
 u0=await U(p);const a=pt(.2,.5),c=pt(.8,.5);await T('touchStart',[a]);for(let i=1;i<=10;i++){await T('touchMove',[[a[0]+(c[0]-a[0])*i/10,a[1]]]);await p.waitForTimeout(16);}await T('touchEnd',[]);await p.waitForTimeout(300);
 check((await U(p))===u0&&(await p.evaluate(()=>paintAPI.info().live))===0,'phone: one-finger drag on an adjustment layer paints nothing');
 for(const [w,h] of [[844,390],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(400);await p.evaluate(()=>setPanel(true,'lay'));await p.waitForTimeout(300);
  const z=await p.evaluate(()=>{const bt=[...document.querySelectorAll('#lBtns button,#laReset')].map(e=>e.getBoundingClientRect());return{ok:bt.every(r=>r.width>=44&&r.height>=44&&r.right<=innerWidth+.5),ov:document.getElementById('lBody').scrollWidth>document.getElementById('lBody').clientWidth+1,ws:bt.map(r=>Math.round(r.width))};});
  check(z.ok&&!z.ov,'phone '+w+'x'+h+': layer buttons + Reset >= 44 px, no overflow',z);}
 check(p.errs.length===0,'no console/page errors (phone)',p.errs);await ctx.close();}
await b.close();console.log(fails?('FAILED '+fails+' of '+n):('ALL PASS '+n+'/'+n));process.exit(fails?1:0);})().catch(e=>{console.log('ERROR',e);process.exit(2);});
