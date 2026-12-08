// v0.57 curves + invert / posterise / threshold adjustment layers test (headless Playwright + SwiftShader). Exit 0 = pass.
// Usage: node test-curves.js [file] [--old index-v0.56.html]
// LUT vs an independent CPU monotone-cubic reference; no overshoot / monotone; identity curve = bit-identical; curves, invert, posterise,
// threshold vs CPU reference (gamma-space maths like the v0.56 adjustments); relief + alpha untouched; opacity; merge down; points added /
// moved / deleted with real pointer events on desktop (mouse) and phone (touch), presets, keyboard nudge, reset; save/open round trip
// (+ top-level pts form, + v0.56 opens it); no adjustment = bit-identical to v0.56; undo; replay.
const {chromium}=require('playwright');const path=require('path');
const args=process.argv.slice(2);const oi=args.indexOf('--old');const OLD=oi>=0?args[oi+1]:'index-v0.56.html';
const tgt=args.find((a,i)=>!a.startsWith('--')&&args[i-1]!=='--old')||'index.html';const URL=/^(https?|file):/.test(tgt)?tgt:'file://'+path.resolve(__dirname,tgt);
const OURL='file://'+path.resolve(__dirname,OLD);
let fails=0,n=0;const check=(c,m,x)=>{n++;console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x).slice(0,700)));if(!c)fails++;};
const LAUNCH={args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
const SEED=`(()=>{let s=987654321;Math.random=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};})();`;
async function open(b,url,vp,seed){const ctx=await b.newContext(vp);if(seed)await ctx.addInitScript(SEED);const p=await ctx.newPage();const errs=[];p.errs=errs;p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error'&&!/ReadPixels/.test(m.text()))errs.push(m.text());});
 await p.goto(url+(url.includes('?')?'&':'?')+'welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:120000});await p.waitForTimeout(500);
 await p.evaluate(()=>{
  window.__comp=()=>{const s=composite();return[readTarget(s,0),readTarget(s,1)];};window.__C={};window.__cs=k=>{__C[k]=__comp();return true;};
  window.__cd=(a,b,f)=>{const A=__C[a],B=b?__C[b]:__comp();let d=0,c=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(f&&!f(x,y))continue;const i=(y*W+x)*4;for(let k=0;k<2;k++)for(let j=0;j<4;j++){const e=Math.abs(A[k][i+j]-B[k][i+j]);if(e>0)c++;if(e>d)d=e;}}return{max:d,cnt:c};};
  window.__rect=(r,c)=>{paintAPI.selShape('rect',0,r);document.getElementById('col').value=c;paintAPI.selFill();paintAPI.selNone();};
  const cl=v=>Math.min(1,Math.max(0,v));
  // independent CPU reference: Fritsch-Carlson monotone cubic Hermite through the points, flat outside, 256 entries 0..1
  window.__lutRef=pts=>{const n=pts.length,xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);const del=[];for(let k=0;k<n-1;k++)del.push((ys[k+1]-ys[k])/(xs[k+1]-xs[k]));
   const t=new Array(n);if(n===2){t[0]=t[1]=del[0];}else{t[0]=del[0];t[n-1]=del[n-2];for(let k=1;k<n-1;k++)t[k]=(del[k-1]>0&&del[k]>0)||(del[k-1]<0&&del[k]<0)?(del[k-1]+del[k])/2:0;
    for(let k=0;k<n-1;k++){if(del[k]===0){t[k]=t[k+1]=0;continue;}const al=t[k]/del[k],be=t[k+1]/del[k],r=Math.hypot(al,be);if(r>3){t[k]=3*al/r*del[k];t[k+1]=3*be/r*del[k];}}}
   const out=[];for(let v=0;v<256;v++){let y;if(v<=xs[0])y=ys[0];else if(v>=xs[n-1])y=ys[n-1];else{let k=0;while(!(v>=xs[k]&&v<=xs[k+1]))k++;const h=xs[k+1]-xs[k],s=(v-xs[k])/h;
     const h00=2*s**3-3*s**2+1,h10=s**3-2*s**2+s,h01=-2*s**3+3*s**2,h11=s**3-s**2;y=h00*ys[k]+h10*h*t[k]+h01*ys[k+1]+h11*h*t[k+1];}out.push(cl(y/255));}return out;};
  window.__F=(t,P)=>{const p=paintAPI.adjNorm(t,P);if(t==='curves'){const L=__lutRef(p.pts);return g=>g.map(v=>{const x=cl(v)*255,i=Math.min(Math.floor(x),254);return L[i]+(L[i+1]-L[i])*(x-i);});}
   if(t==='inv')return g=>g.map(v=>1-v);if(t==='post')return g=>g.map(v=>Math.min(Math.floor(Math.floor(v*255+.5)*p.n/256),p.n-1)/(p.n-1));
   return g=>{const y=(.299*g[0]+.587*g[1]+.114*g[2])*255;return[0,0,0].map(()=>y>=p.v-.5?1:0);};};
  // gamma-space compare of the current composite vs the reference applied to snapshot k; bad = pixels off by > 1.5/255
  window.__ref=(k,t,P,op,f)=>{const A=__C[k],B=__comp(),F=__F(t,P);op=op==null?1:op;let worst=0,cnt=0,rel=0,alpha=0,moved=0,bad=0;
   for(let i=0;i<W*H;i++){const x=i%W,y=(i/W)|0;for(let j=0;j<4;j++){rel=Math.max(rel,Math.abs(A[1][i*4+j]-B[1][i*4+j]));}alpha=Math.max(alpha,Math.abs(A[0][i*4+3]-B[0][i*4+3]));
    const a=A[0][i*4+3];if(a<=1e-4)continue;if(f&&!f(x,y))continue;const g0=[0,1,2].map(j=>Math.pow(cl(A[0][i*4+j]/a),1/2.2));const Fv=F(g0);const e=g0.map((v,j)=>v+(Fv[j]-v)*op);
    const g1=[0,1,2].map(j=>Math.pow(cl(B[0][i*4+j]/a),1/2.2));let pw=0;for(let j=0;j<3;j++){const d=Math.abs(g1[j]-e[j]);pw=Math.max(pw,d);moved=Math.max(moved,Math.abs(g1[j]-g0[j]));}if(pw>1.5/255)bad++;else worst=Math.max(worst,pw);cnt++;}
   return{worst:+worst.toFixed(5),bad,cnt,rel,alpha,moved:+moved.toFixed(3)};};});
 return{ctx,p};}
const U=async p=>(await p.evaluate(()=>paintAPI.info())).undo;
(async()=>{const b=await chromium.launch(LAUNCH);
// ================= LUT maths =================
{console.log('== LUT');const{ctx,p}=await open(b,URL,{viewport:{width:1280,height:800}});
 const r=await p.evaluate(()=>{let s=12345;const rnd=()=>{s=(s*1103515245+12345)>>>0;return s/4294967296;};let maxRef=0,over=0,nonMono=0,sets=0,monoSets=0;
  for(let k=0;k<300;k++){const n=2+Math.floor(rnd()*7);const xs=new Set();while(xs.size<n)xs.add(Math.floor(rnd()*256));const x=[...xs].sort((a,b)=>a-b);const mono=k%2===0;
   let y=x.map(()=>Math.floor(rnd()*256));if(mono)y.sort((a,b)=>a-b);const pts=paintAPI.curvNorm(x.map((v,i)=>[v,y[i]]));const L=paintAPI.curvLut(pts),R=__lutRef(pts);sets++;
   for(let v=0;v<256;v++)maxRef=Math.max(maxRef,Math.abs(L[v]-R[v]));
   for(let i=0;i<pts.length-1;i++){const lo=Math.min(pts[i][1],pts[i+1][1])/255,hi=Math.max(pts[i][1],pts[i+1][1])/255;for(let v=pts[i][0];v<=pts[i+1][0];v++)if(L[v]<lo-1e-6||L[v]>hi+1e-6)over++;}
   if(mono){monoSets++;for(let v=1;v<256;v++)if(L[v]<L[v-1]-1e-7)nonMono++;}}
  const id=paintAPI.curvLut([[0,0],[255,255]]);let idErr=0;for(let v=0;v<256;v++)idErr=Math.max(idErr,Math.abs(id[v]-v/255));
  const nm=[paintAPI.curvNorm([[300,-5],[10,20],[10,30],[128,'x']]),paintAPI.curvNorm([]),paintAPI.curvNorm([[0,0],[20,1],[40,2],[60,3],[80,4],[100,5],[120,6],[140,7],[160,8],[255,255]])];
  return{maxRef,over,nonMono,sets,monoSets,idErr,nm};});
 check(r.maxRef<1e-6,'app LUT = independent CPU monotone-cubic reference ('+r.sets+' random curves, 2-8 points)',r.maxRef);
 check(r.over===0,'no overshoot: every segment stays between its two points',r.over);check(r.nonMono===0,'rising points give a rising curve ('+r.monoSets+' sets)',r.nonMono);
 check(r.idErr<1e-7,'identity LUT = v/255',r.idErr);
 check(JSON.stringify(r.nm[0])==='[[10,30],[255,0]]'&&JSON.stringify(r.nm[1])==='[[0,0],[255,255]]'&&r.nm[2].length===8&&r.nm[2][0][0]===0&&r.nm[2][7][0]===255,'points are sanitised (clamped, sorted, same x merged, max 8 keeping the ends, <2 = straight)',r.nm);
 check(p.errs.length===0,'no console/page errors (LUT)',p.errs);await ctx.close();}
// ================= pixel maths =================
{console.log('== pixels');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 const E=(f,...a)=>p.evaluate(f,...a);const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await E(()=>{paintAPI.pause(true);paintAPI.newCanvas(256,256);
  const cols=['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#46f0f0','#f032e6','#bcf60c','#fabebe','#008080','#e6beff','#9a6324','#fffac8','#800000','#202020'];
  cols.forEach((c,i)=>__rect([8+(i%4)*60,8+((i/4)|0)*60,62+(i%4)*60,62+((i/4)|0)*60],c));
  paintAPI.setMedium(1,'oil');paintAPI.setSize(18);paintAPI.stroke([[.1,.45],[.9,.5]],.75);paintAPI.step(30);editCommit('copy',[]);paintAPI.render();__cs('C0');while(SNAP.length)dropOldest();gcTex();});
 let u0=await U(p);check(await A('adjAdd','curves'),'+ Curves');check((await U(p))===u0+1,'adding = one undo step');
 let li=await E(()=>paintAPI.layersInfo());check(li.length===2&&li[1].kind==='adj'&&li[1].adj.t==='curves'&&!li[1].has&&!li[1].draws,'curves layer: no texture, straight curve draws nothing',li[1]);
 check((await E(()=>__cd('C0'))).max===0,'identity curve: composite bit-identical');
 await A('adjSet',{pts:[[0,0],[128,128],[255,255]]});let r=await E(()=>__ref('C0','curves',{pts:[[0,0],[128,128],[255,255]]}));check(r.bad===0&&r.worst<=1/255&&r.moved<=1/255,'a straight curve with an extra point: same picture within 1/255',r);
 const cases=[['curves',{pts:[[0,0],[64,48],[192,208],[255,255]]}],['curves',{pts:[[0,255],[255,0]]}],['curves',{pts:[[0,30],[60,200],[120,40],[200,220],[255,90]]}],['curves',{pts:[[40,0],[90,180],[210,255]]}],
  ['inv',{}],['post',{n:4}],['post',{n:2}],['post',{n:7}],['thr',{v:128}],['thr',{v:60}]];
 let last='curves';
 for(const[t,P]of cases){if(t!==last){await E(()=>paintAPI.L.del());await A('adjAdd',t);last=t;}
  if(t!=='inv')await A('adjSet',P);const rr=await E(([t,P])=>__ref('C0',t,P),[t,P]);const disc=t==='post'||t==='thr';
  check(rr.cnt>50000&&rr.worst<=1.5/255&&rr.bad<=(disc?rr.cnt*.002:0)&&rr.moved>.05,t+' '+JSON.stringify(P)+': matches the CPU reference (<= 1.5/255 gamma'+(disc?'; <0.2% on step edges':'')+'), picture changed',rr);
  check(rr.rel===0&&rr.alpha===0,t+': relief/gloss channels and alpha untouched (exact)',rr);}
 check((await A('adjInfo')).active.draws&&(await E(()=>paintAPI.layersInfo()[1].draws)),'threshold at its default draws (posterise/threshold/invert are never "identity")');
 // opacity + mask on curves
 await E(()=>paintAPI.L.del());const CP={pts:[[0,0],[64,48],[192,208],[255,255]]};await A('adjAdd','curves',CP);
 await E(()=>paintAPI.L.opacity(.5,true));r=await E(P=>__ref('C0','curves',P,.5),CP);check(r.worst<=1.5/255&&r.bad===0&&r.cnt>50000,'curves at 50% opacity: half-way mix in gamma space',r);await A('undo');
 const um0=await U(p);await A('selShape','rect',0,[40,50,150,130]);await A('maskAdd','sel');await A('selNone');
 r=await E(P=>[__ref('C0','curves',P,1,(x,y)=>x>=40&&x<150&&y>=50&&y<130),__cd('C0',null,(x,y)=>!(x>=40&&x<150&&y>=50&&y<130))],CP);
 check(r[0].worst<=1.5/255&&r[0].bad===0&&r[1].max===0,'mask on curves: full effect inside, exact original outside',r);while((await U(p))>um0)await A('undo');
 // below / active / above agree (LUT bound in every chain path)
 await E(()=>{paintAPI.L.select(0);paintAPI.L.add();paintAPI.setMedium(1,'oil');paintAPI.selectPig(6);paintAPI.setSize(26);paintAPI.stroke([[.2,.15],[.25,.9]],.8);paintAPI.step(10);editCommit('copy',[]);paintAPI.L.select(2);paintAPI.L.down();});
 li=await E(()=>paintAPI.layersInfo().map(l=>l.kind+(l.active?'*':'')));check(JSON.stringify(li)==='["paint","adj*","paint"]','stack: paint / curves / paint',li);
 await E(()=>__cs('ACT'));await E(()=>paintAPI.L.select(2));let d1=await E(()=>__cd('ACT'));await E(()=>paintAPI.L.select(0));let d2=await E(()=>__cd('ACT'));
 check(d1.max<2e-3&&d2.max<2e-3,'curves below the live layer, active, or above it: same picture',[d1,d2]);await E(()=>paintAPI.L.select(1));
 // preview + release = one undo step; undo/redo
 u0=await U(p);await E(()=>{for(let i=1;i<=8;i++)paintAPI.adjPreview({pts:[[0,0],[128,128+i*8],[255,255]]});});
 let ai_=await A('adjInfo');check(JSON.stringify(ai_.active.p.pts)==='[[0,0],[128,192],[255,255]]'&&(await U(p))===u0,'drag preview: live, no undo step yet',ai_.active.p);
 await A('adjCommit',{pts:[[0,0],[128,192],[255,255]]});check((await U(p))===u0+1,'release: one undo step');
 await A('undo');check(JSON.stringify((await A('adjInfo')).active.p.pts)===JSON.stringify(CP.pts),'undo restores the curve before the drag');await A('redo');check((await A('adjInfo')).active.p.pts[1][1]===192,'redo');
 // merge down = composite
 await E(()=>{paintAPI.L.select(2);paintAPI.L.del();paintAPI.L.select(1);paintAPI.setSurface({show:false});paintAPI.render();__cs('MG');});
 u0=await U(p);await E(()=>paintAPI.L.merge());li=await E(()=>paintAPI.layersInfo());let dm=await E(()=>__cd('MG'));
 check(li.length===1&&li[0].kind==='paint'&&dm.max<3e-3&&(await U(p))===u0+1,'merge down applies the curve to the layer below: same picture',{dm,li});await A('undo');
 // leak: several curve edits + undo
 const g0=(await A('info')).gpuMB;for(let i=0;i<6;i++){await A('adjAdd',['curves','inv','post','thr'][i%4],{});await A('adjSet',{pts:[[0,i*10],[255,255-i*10]],n:3+i,v:100+i});}for(let i=0;i<12;i++)await A('undo');
 await E(()=>{paintAPI.redo();paintAPI.undo();});const g1=(await A('info')).gpuMB;check(g1<=g0+.3,'6 adjustment layers added + edited, undone: GPU memory back',[g0,g1]);
 check(p.errs.length===0,'no console/page errors (pixels)',p.errs);await ctx.close();}
// ================= save / open, older build =================
{console.log('== files');const{ctx,p}=await open(b,URL,{viewport:{width:1280,height:800}});const E=(f,...a)=>p.evaluate(f,...a);
 const r=await E(async()=>{const A=paintAPI;A.pause(true);A.newCanvas(250,190);__rect([20,20,120,120],'#aa3311');A.L.add();__rect([80,60,230,170],'#1144aa');
  const hd=async by=>{const raw=new Uint8Array(await new Response(new Blob([by]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());const hl=new DataView(raw.buffer).getUint32(4,true);return{raw,hl,h:JSON.parse(new TextDecoder().decode(raw.subarray(8,8+hl)))};};
  A.adjAdd('curves',{pts:[[0,10],[70,40],[180,230],[255,240]]});A.L.select(0);A.adjAdd('post',{n:5});A.L.opacity(.6,true);A.adjAdd('thr',{v:90});A.L.vis(ai,false);A.L.select(4);A.adjAdd('inv');A.L.opacity(.3,true);
  __cs('S');const by=await A.saveProjectBytes();const h1=(await hd(by)).h;
  await A.openProjectBytes(by);A.render();const li=A.layersInfo();const d=__cd('S');
  // the same file with the curve written as adj:{t:'curves',pts:[..]} (top-level points) opens the same
  const{raw,hl,h}=await hd(by);for(const l of h.layers)if(l.adj&&l.adj.t==='curves'){l.adj={t:'curves',pts:l.adj.p.pts};}let hs=JSON.stringify(h);while(new TextEncoder().encode(hs).length%2)hs+=' ';const hj=new TextEncoder().encode(hs); // keep the texture blocks 2-byte aligned
  const nb=new Uint8Array(8+hj.length+raw.length-8-hl);nb.set(raw.subarray(0,4),0);new DataView(nb.buffer).setUint32(4,hj.length,true);nb.set(hj,8);nb.set(raw.subarray(8+hl),8+hj.length);
  const gz=new Uint8Array(await new Response(new Blob([nb]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());await A.openProjectBytes(gz);A.render();const li2=A.layersInfo();const d2=__cd('S');
  let s='';const u8=new Uint8Array(by);for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
  return{v:h1.version,l:h1.layers.map(l=>[l.kind||'',l.adj?l.adj.t:'',l.has]),li:li.map(l=>[l.kind,l.adj&&l.adj.t,l.adj&&l.adj.p,l.op,l.vis]),li2:li2.map(l=>[l.adj&&l.adj.t,l.adj&&l.adj.p]),d,d2,b64:btoa(s)};});
 check(r.v===11&&JSON.stringify(r.l)==='[["","",true],["adj","post",false],["adj","thr",false],["","",true],["adj","curves",false],["adj","inv",false]]','file version 11 lists curves/posterise/threshold/invert layers (no texture blocks)',r.l);
 check(JSON.stringify(r.li[4][2].pts)==='[[0,10],[70,40],[180,230],[255,240]]'&&r.li[1][2].n===5&&r.li[1][3]===.6&&r.li[2][2].v===90&&r.li[2][4]===false&&r.li[5][1]==='inv'&&r.li[5][3]===.3,'save/open: curve points, levels, threshold, opacity and visibility kept',r.li);
 check(r.d.max<2e-3,'save/open: picture the same (float16 file storage only)',r.d);
 check(JSON.stringify(r.li2[4][1].pts)==='[[0,10],[70,40],[180,230],[255,240]]'&&r.d2.max<2e-3,'a file with adj:{t:"curves",pts:[..]} opens with the same curve',r.li2[4]);
 check(p.errs.length===0,'no console/page errors (files)',p.errs);await ctx.close();
 const o=await open(b,OURL,{viewport:{width:1280,height:800}});const ro=await o.p.evaluate(async b64=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);try{const h=await paintAPI.openProjectBytes(u);return{ok:true,n:paintAPI.layers().length,W:h.W};}catch(e){return{ok:false,e:''+e};}},r.b64);
 check(ro.ok&&ro.n===6&&ro.W===250,'v0.56 opens a v0.57 file with the new adjustment types (shown as empty layers)',ro);check(o.p.errs.length===0,'no errors in the older build',o.p.errs);await o.ctx.close();}
// ================= no adjustment: bit-identical to v0.56 =================
{console.log('== no-adjustment output vs '+OLD);
 const script=()=>{const A=paintAPI;A.pause(true);A.newCanvas(300,220);A.setMedium(1,'oil');A.selectPig(3);A.setSize(26);A.stroke([[.1,.3],[.9,.4]],.8);A.step(10);
  A.L.add();A.setMed('water');A.selectPig(6);A.setSize(40);A.stroke([[.15,.75],[.85,.6]],.7);A.step(40);A.L.blend('multiply');A.L.opacity(.7,true);A.maskAdd('hide');A.maskStroke([[20,110],[280,120]],{v:1,o:.8,s:60});
  A.L.add();A.setMedium(1,'oil');A.selectPig(1);A.setSize(20);A.stroke([[.5,.1],[.55,.9]],.7);A.step(10);A.L.select(1);A.adjAdd('lv',{ib:20,g:1.3,iw:230});A.adjAdd('hsl',{h:40,s:20});A.step(5);A.render();
  const s=composite();const c0=readTarget(s,0),c1=readTarget(s,1);const lit=A.exportData('lit')[0][1];const px=lit.getContext('2d').getImageData(0,0,lit.width,lit.height).data;
  let h=0;const acc=a=>{for(let i=0;i<a.length;i++){h=(h*31+Math.round(a[i]*1e6))|0;}};acc(c0);acc(c1);let hp=0;for(let i=0;i<px.length;i++)hp=(hp*31+px[i])|0;return{h,hp,sum:c0.reduce((x,y)=>x+y,0)};};
 const res=[];for(const u of[OURL,URL]){const o=await open(b,u,{viewport:{width:1280,height:800}},true);res.push(await o.p.evaluate(script));check(o.p.errs.length===0,'no errors ('+(u===URL?'new':'old')+')',o.p.errs);await o.ctx.close();}
 check(res[0].h===res[1].h&&res[0].hp===res[1].hp&&res[0].sum>0,'3 layers, multiply 70%, mask, Levels + Hue/Sat adjustments, live + baked: composite (float) and lit export bit-identical to v0.56',res);}
// ================= replay =================
{console.log('== replay');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 await p.evaluate(()=>{paintAPI.recSetPref(true,true);paintAPI.newCanvas(384,288);paintAPI.pause(true);});await p.waitForTimeout(400);
 await p.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return a;};
  A.setMedium(1,'oil');A.selectPig(6);A.setSize(30);A.stroke(ln(.1,.3,.9,.4,30),.8);A.step(6);
  A.adjAdd('curves');for(let i=1;i<=6;i++)A.adjPreview({pts:[[0,0],[100,100+i*10],[255,255]]});A.adjCommit({pts:[[0,0],[100,160],[255,255]]});A.adjSet({pts:[[0,20],[100,160],[200,210],[255,240]]});A.maskAdd('hide');A.maskStroke([[30,100,.5],[350,120,1]],{v:1,o:.8,s:60});A.step(2);
  A.L.add();A.setMed('water');A.setSize(40);A.selectPig(1);A.stroke(ln(.08,.7,.92,.74,30),.7);A.step(6);
  A.adjAdd('post',{n:6});A.adjSet({n:5});A.adjAdd('inv');A.L.opacity(.35,true);A.adjAdd('thr',{v:100});A.undo();A.redo();A.L.opacity(.25,true);A.L.select(1);A.L.down();A.step(4);
  A.L.select(2);A.L.merge();A.L.select(0);A.step(4);});
 const info=await p.evaluate(()=>paintAPI.recInfo());check(info&&info.on&&info.events>10,'recording captured the curves session',info);
 const nP=await p.evaluate(()=>REC.ev.filter(e=>e[0]==='L'&&e[3]==='adjSet').length);check(nP===3,'curve drag recorded once (adjSet events: commit + 2 direct sets)',nP);
 const L0=await p.evaluate(()=>paintAPI.exportData('lit')[0][1].toDataURL('image/png'));
 await p.keyboard.press('y');let ok=null;{const t0=Date.now();while(Date.now()-t0<120000&&!ok){ok=await p.evaluate(()=>paintAPI.replayState().ready);await p.waitForTimeout(200);}}check(ok,'replay opens');
 await p.selectOption('#rpSpd','64');
 {const t0=Date.now();let dn=false;while(Date.now()-t0<300000&&!dn){dn=await p.evaluate(()=>paintAPI.replayState().done);await p.waitForTimeout(250);}check(dn,'replay reaches the end');}
 await p.evaluate(()=>paintAPI.replaySnap());let R=null;{const t0=Date.now();while(Date.now()-t0<120000&&!R){R=await p.evaluate(()=>paintAPI.replaySnapResult());await p.waitForTimeout(200);}}
 const df=R?await p.evaluate(async([a,b])=>{const ld=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});const[A,B]=await Promise.all([ld(a),ld(b)]);const c=document.createElement('canvas');c.width=A.width;c.height=A.height;const g=c.getContext('2d');g.drawImage(A,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(B,0,0);const db=g.getImageData(0,0,c.width,c.height).data;let n=0,sm=0;for(let i=0;i<da.length;i+=4){const d=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2]);sm+=d;if(d>48)n++;}return{frac:n/(da.length/4),mean:sm/(da.length/4)/3};},[L0,R.url||R]):null;
 check(df&&df.frac<.01&&df.mean<1.5,'replayed picture (curves drag, posterise, invert, threshold, mask, undo/redo, reorder, merge) matches the live painting',df);
 check(p.errs.length===0,'no console/page errors (replay)',p.errs);await ctx.close();}
// ================= desktop UI (mouse) =================
{console.log('== desktop UI');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);paintAPI.pause(true);__rect([60,60,340,240],'#cc3322');paintAPI.fit();setPanel(true,'lay');});await p.waitForTimeout(300);
 const vis=sel=>p.evaluate(s=>{const e=document.querySelector(s);if(!e)return false;const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&!e.closest('[hidden]')&&r.width>0;},sel);
 await p.click('#lAdj');const ty=await p.evaluate(()=>[...document.querySelectorAll('#lAdjAdd button')].map(e=>{const r=e.getBoundingClientRect();return[e.id,e.textContent,Math.round(r.width),Math.round(r.height),r.right<=document.getElementById('lBody').getBoundingClientRect().right+.5];}));
 check(ty.length===7&&JSON.stringify(ty.slice(3).map(x=>x[1]))==='["Curves","Invert","Posterise","Threshold"]'&&ty.every(x=>x[2]>=40&&x[3]>=28&&x[4]),'+ Adjustment lists 7 types incl. Curves, Invert, Posterise, Threshold (all inside the panel)',ty);
 let u0=await U(p);await p.click('#laCRV');await p.waitForTimeout(250);let ai_=await A('adjInfo');check(ai_.active&&ai_.active.t==='curves'&&(await U(p))===u0+1&&!(await vis('#lAdjAdd')),'Curves button adds the layer (menu closes)');
 const cg=await p.evaluate(()=>{const c=document.getElementById('lcCv'),r=c.getBoundingClientRect(),pr=document.getElementById('lcPre').getBoundingClientRect(),lb=document.getElementById('lBody').getBoundingClientRect();return{w:r.width,h:r.height,in:r.left>=lb.left-.5&&r.right<=lb.right+.5,pre:pr.width>40&&pr.right<=lb.right+.5,title:document.getElementById('laTitle').textContent,sliders:document.querySelectorAll('#laBody input[type=range]').length};});
 check(cg.w>=190&&cg.w<=262&&Math.abs(cg.w-cg.h)<1&&cg.in&&cg.pre&&cg.title==='Curves'&&cg.sliders===0,'curve editor: square 190-260 px inside the panel, preset menu, title',cg);
 await p.waitForTimeout(400);check(await p.evaluate(()=>{const c=document.getElementById('lcCv'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>200&&d[i+1]>200)n++;return n>c.width;}),'curve drawn on the editor');
 const XY=(x,y)=>p.evaluate(([x,y])=>paintAPI.curvXY(x,y),[x,y]);const pts=async()=>(await A('adjInfo')).active.p.pts;const near=(q,x,y)=>Math.abs(q[0]-x)<=2&&Math.abs(q[1]-y)<=2;
 // add a point by clicking empty space
 let q=await XY(64,110);u0=await U(p);await p.mouse.click(q[0],q[1]);await p.waitForTimeout(250);let P=await pts();
 check(P.length===3&&near(P[1],64,110)&&(await U(p))===u0+1,'click adds a point where clicked (one undo step)',P);
 check(/In 6\d → Out 1[01]\d/.test(await p.evaluate(()=>document.getElementById('lcRd').textContent)),'readout shows In / Out of the point',await p.evaluate(()=>document.getElementById('lcRd').textContent));
 // drag it
 await p.waitForTimeout(500);u0=await U(p);q=await XY(64,110);const q2=await XY(70,50);await p.mouse.move(q[0],q[1]);await p.mouse.down();for(let i=1;i<=10;i++){await p.mouse.move(q[0]+(q2[0]-q[0])*i/10,q[1]+(q2[1]-q[1])*i/10);await p.waitForTimeout(25);}
 const mid=await pts(),um=await U(p);await p.mouse.up();await p.waitForTimeout(250);P=await pts();
 check(near(mid[1],70,50)&&um===u0,'dragging a point previews live (no undo step while dragging)',{mid,um,u0});check(near(P[1],70,50)&&P.length===3&&(await U(p))===u0+1,'release = one undo step',P);
 // drag past the next point: x stays left of it
 await p.waitForTimeout(500);q=await XY(P[1][0],P[1][1]);const q3=await XY(300,60);await p.mouse.move(q[0],q[1]);await p.mouse.down();await p.mouse.move(q3[0],q3[1],{steps:8});await p.mouse.up();await p.waitForTimeout(250);P=await pts();
 check(P.length===3&&P[1][0]===254&&P[2][0]===255,'a point cannot pass its neighbour (stays 1 left of it)',P);await A('undo');P=await pts();
 // double-click deletes
 await p.waitForTimeout(500);u0=await U(p);q=await XY(P[1][0],P[1][1]);await p.mouse.dblclick(q[0],q[1]);await p.waitForTimeout(250);P=await pts();check(P.length===2&&(await U(p))===u0+1,'double-click deletes the point (one undo step)',P);
 // up to 8 points
 for(const x of [30,60,90,120,150,180,210]){await p.waitForTimeout(460);const r=await XY(x,x+((x/30)%2?25:-25));await p.mouse.click(r[0],r[1]);}await p.waitForTimeout(250);P=await pts();
 check(P.length===8,'up to 8 points (the 9th click is refused)',P.length);check(/8 points/.test(await p.evaluate(()=>document.getElementById('toast').textContent)),'and says why');
 // keyboard nudge
 await p.waitForTimeout(500);q=await XY(P[3][0],P[3][1]);await p.mouse.click(q[0],q[1]);await p.waitForTimeout(200);const sel=await A('curvSel');const before=(await pts())[sel];u0=await U(p);
 const v0=await p.evaluate(()=>JSON.stringify(paintAPI.view));for(let i=0;i<3;i++)await p.keyboard.press('ArrowUp');await p.keyboard.press('Shift+ArrowLeft');await p.waitForTimeout(150);const after=(await pts())[sel];
 check(sel===3&&after[1]===Math.min(255,before[1]+3)&&after[0]===before[0]-10>=(P[2][0]+1)?true:after[0]===Math.max(P[2][0]+1,before[0]-10),'arrow keys nudge the selected point (Shift = 10)',{sel,before,after});
 check((await U(p))===u0+4&&(await p.evaluate(()=>JSON.stringify(paintAPI.view)))===v0,'one undo step per nudge; the view does not pan',{u:await U(p),u0});
 await p.keyboard.press('Delete');await p.waitForTimeout(150);check((await pts()).length===7,'Delete removes the selected point');
 // presets + reset
 await p.selectOption('#lcPre','cp');await p.waitForTimeout(200);check(JSON.stringify(await pts())==='[[0,0],[64,48],[192,208],[255,255]]'&&/Contrast \+/.test(await p.evaluate(()=>document.querySelector('.ly.on .asum').textContent)),'preset Contrast + (row summary names it)');
 await p.selectOption('#lcPre','inv');await p.waitForTimeout(200);check(JSON.stringify(await pts())==='[[0,255],[255,0]]','preset Invert');
 u0=await U(p);await p.click('#laReset');check(JSON.stringify(await pts())==='[[0,0],[255,255]]'&&(await U(p))===u0+1,'Reset = straight curve (one undo step)');
 // the other types
 await p.click('#lAdj');await p.click('#laPOS');check((await p.evaluate(()=>document.querySelectorAll('#laBody input[type=range]').length))===1&&(await A('adjInfo')).active.p.n===4,'Posterise: one slider (4 levels)');
 await p.evaluate(()=>{const s=document.querySelector('#laBody input[data-k="n"]');s.value='6';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));});check((await A('adjInfo')).active.p.n===6&&/6 levels/.test(await p.evaluate(()=>document.querySelector('.ly.on .asum').textContent)),'posterise slider sets the levels');
 await p.click('#lAdj');await p.click('#laTHR');check((await p.evaluate(()=>document.querySelectorAll('#laBody input[type=range]').length))===1&&(await A('adjInfo')).active.p.v===128,'Threshold: one slider (128)');
 await p.click('#lAdj');await p.click('#laINV');check((await p.evaluate(()=>document.querySelectorAll('#laBody input[type=range]').length))===0&&!(await vis('#laReset'))&&(await A('adjInfo')).active.draws,'Invert: no settings, no Reset, applied');
 await p.click('.ly[data-i="0"]');check(!(await vis('#lAdjSec')),'selecting a paint layer hides the section');
 await p.click('.ly[data-i="1"]');await p.waitForTimeout(300);check(await vis('#lcCv'),'selecting the curves layer again shows the editor');
 await p.screenshot({path:path.resolve(__dirname,'_wip/v057/ui-desktop.png')});
 check(p.errs.length===0,'no console/page errors (desktop UI)',p.errs);await ctx.close();}
// ================= phone (touch) =================
{console.log('== phone');const{ctx,p}=await open(b,URL,{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);__rect([60,60,340,240],'#2a6fb0');});await p.waitForTimeout(400);
 await p.tap('#tLay');await p.waitForTimeout(300);await p.tap('#lAdj');await p.waitForTimeout(150);
 let g=await p.evaluate(()=>[...document.querySelectorAll('#lAdjAdd button')].map(e=>{const r=e.getBoundingClientRect();return{w:r.width,h:r.height,r:r.right};}));check(g.length===7&&g.every(x=>x.w>=44&&x.h>=44&&x.r<=390),'phone: seven type buttons >= 44 px',g);
 await p.tap('#laCRV');await p.waitForTimeout(400);check((await A('adjInfo')).active.t==='curves','phone: + Adjustment > Curves');
 await p.evaluate(()=>document.getElementById('lcCv').scrollIntoView({block:'center'}));await p.waitForTimeout(300);
 g=await p.evaluate(()=>{const R=e=>{const r=e.getBoundingClientRect();return{w:r.width,h:r.height,l:r.left,r:r.right,t:r.top,b:r.bottom};};const c=R(document.getElementById('lcCv')),s=R(document.getElementById('lAdjSec'));
  return{c,s,pre:R(document.getElementById('lcPre')),rs:R(document.getElementById('laReset')),vw:innerWidth,vh:innerHeight,ov:document.getElementById('lBody').scrollWidth>document.getElementById('lBody').clientWidth+1};});
 check((g.c.w>=g.s.w-30||g.c.w>=Math.round(g.vh*.5-190)-1)&&g.c.w>=220&&Math.abs(g.c.w-g.c.h)<1&&g.c.r<=g.vw&&g.c.t>=0&&g.c.b<=g.vh,'phone: curve editor big (full width, capped by screen height so header + editor fit the sheet), square, on screen',g);
 check(g.pre.h>=44&&g.rs.h>=44&&g.rs.w>=44&&!g.ov,'phone: preset menu and Reset >= 44 px, no overflow',g);
 const cdp=await ctx.newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i,radiusX:4,radiusY:4,force:.5}))});
 const XY=(x,y)=>p.evaluate(([x,y])=>paintAPI.curvXY(x,y),[x,y]);const pts=async()=>(await A('adjInfo')).active.p.pts;const near=(q,x,y)=>Math.abs(q[0]-x)<=2&&Math.abs(q[1]-y)<=2;
 const tap=async q=>{await T('touchStart',[q]);await p.waitForTimeout(30);await T('touchEnd',[]);};
 let u0=await U(p);let q=await XY(180,120);await tap(q);await p.waitForTimeout(300);let P=await pts();check(P.length===3&&near(P[1],180,120)&&(await U(p))===u0+1,'phone: tap adds a point (one undo step)',P);
 // a finger 18 px off still grabs the point (44 px target)
 await p.waitForTimeout(500);u0=await U(p);q=await XY(180,120);const q2=await XY(150,200);const st=[q[0]+13,q[1]+12];await T('touchStart',[st]);for(let i=1;i<=10;i++){await T('touchMove',[[st[0]+(q2[0]-q[0])*i/10,st[1]+(q2[1]-q[1])*i/10]]);await p.waitForTimeout(20);}
 const mid=await pts(),um=await U(p);await T('touchEnd',[]);await p.waitForTimeout(300);P=await pts();
 check(P.length===3&&um===u0&&(await U(p))===u0+1&&Math.abs(P[1][0]-150)<=6&&Math.abs(P[1][1]-200)<=6,'phone: finger drag (18 px off the point) moves it; one undo step on release',{mid,P,um,u0});
 check(await p.evaluate(()=>getComputedStyle(document.getElementById('lcCv')).touchAction==='none'),'phone: the editor does not scroll the panel while dragging (touch-action none)');
 await p.waitForTimeout(500);u0=await U(p);q=await XY(P[1][0],P[1][1]);await tap(q);await p.waitForTimeout(120);await tap(q);await p.waitForTimeout(300);P=await pts();check(P.length===2&&(await U(p))===u0+1,'phone: double-tap deletes the point',P);
 await p.waitForTimeout(500);q=await XY(0,0);u0=await U(p);await tap(q);await p.waitForTimeout(120);await tap(q);await p.waitForTimeout(300);check((await pts()).length===2&&(await U(p))===u0,'phone: an end point can’t be deleted when only two are left');
 await p.screenshot({path:path.resolve(__dirname,'_wip/v057/ui-phone.png')});
 for(const [w,h] of [[844,390],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(400);await p.evaluate(()=>setPanel(true,'lay'));await p.waitForTimeout(300);
  const z=await p.evaluate(()=>{const bt=[...document.querySelectorAll('#lBtns button,#laReset,#lcPre')].map(e=>e.getBoundingClientRect());const c=document.getElementById('lcCv').getBoundingClientRect();return{ok:bt.every(r=>r.width>=44&&r.height>=44&&r.right<=innerWidth+.5),c:c.width>=200&&c.right<=innerWidth+.5,ov:document.getElementById('lBody').scrollWidth>document.getElementById('lBody').clientWidth+1,cw:c.width};});
  check(z.ok&&z.c&&!z.ov,'phone '+w+'x'+h+': buttons/preset >= 44 px, editor fits, no overflow',z);}
 check(p.errs.length===0,'no console/page errors (phone)',p.errs);await ctx.close();}
await b.close();console.log(fails?('FAILED '+fails+' of '+n):('ALL PASS '+n+'/'+n));process.exit(fails?1:0);})().catch(e=>{console.log('ERROR',e);process.exit(2);});
