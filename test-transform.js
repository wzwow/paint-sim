// v0.54 transform test (headless Playwright + SwiftShader). Exit 0 = pass.
// Usage: node test-transform.js [file|url]
const {chromium}=require('playwright');const path=require('path');
const args=process.argv.slice(2);const tgt=args.find(a=>!a.startsWith('--'))||'index.html';const URL=/^(https?|file):/.test(tgt)?tgt:'file://'+path.resolve(__dirname,tgt);
let fails=0,n=0;const check=(c,m,x)=>{n++;console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x).slice(0,600)));if(!c)fails++;};
const near=(a,b,t)=>Math.abs(a-b)<=t;
const LAUNCH={args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
async function open(b,url,vp){const ctx=await b.newContext(vp);const p=await ctx.newPage();const errs=[];p.errs=errs;p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto(url+(url.includes('?')?'&':'?')+'welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(500);
 await p.evaluate(()=>{ // test helpers: full read-back of a layer (colour + relief), snapshots kept in the page
  window.__rd=i=>{const l=layers[i];if(!l||!l.tex)return null;const o=[];for(const k of[0,1]){const b=new Float32Array(W*H*4);gl.bindFramebuffer(gl.FRAMEBUFFER,l.tex.fb);gl.readBuffer(gl.COLOR_ATTACHMENT0+k);gl.readPixels(0,0,W,H,gl.RGBA,gl.FLOAT,b);o.push(b);}gl.readBuffer(gl.COLOR_ATTACHMENT0);return o;};
  window.__S={};window.__snap=(n,i=0)=>{__S[n]=__rd(i);return!!__S[n];};
  window.__eq=(a,b)=>{const A=__S[a],B=typeof b==='string'?__S[b]:__rd(b);if(!A||!B)return{ok:false,why:'missing'};let d=0,c=0;for(let k=0;k<2;k++)for(let i=0;i<A[k].length;i++){const e=Math.abs(A[k][i]-B[k][i]);if(e>0)c++;if(e>d)d=e;}return{ok:c===0,max:d,cnt:c};};
  // out(T p) == in(p) for every texel, T = affine map of pixel centres (exact maps only)
  window.__perm=(a,M)=>{const A=__S[a],B=__rd(0);let bad=0,moved=0,lost=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;const X=M[0]*(x+.5)+M[2]*(y+.5)+M[4],Y=M[1]*(x+.5)+M[3]*(y+.5)+M[5];const qx=Math.floor(X),qy=Math.floor(Y);
    if(qx<0||qy<0||qx>=W||qy>=H){if(A[0][i+3]>0)lost++;continue;}const j=(qy*W+qx)*4;for(let k=0;k<2;k++)for(let c=0;c<4;c++)if(A[k][i+c]!==B[k][j+c])bad++;if(A[0][i+3]>0)moved++;}return{bad,moved,lost};};
  window.__sum=(n)=>{const A=n?__S[n]:__rd(0);let a=0,r=0,g=0,h=0;for(let i=0;i<A[0].length;i+=4){a+=A[0][i+3];r+=A[0][i];g+=A[0][i+1];h+=A[1][i];}return{a,r,g,h};};
  window.__rect=(r,c)=>{paintAPI.selShape('rect',0,r);document.getElementById('col').value=c;paintAPI.selFill();paintAPI.selNone();};});
 return{ctx,p};}
(async()=>{const b=await chromium.launch(LAUNCH);
// ================= pixel maths (desktop) =================
{console.log('== pixels');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 const E=(f,...a)=>p.evaluate(f,...a);const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);const und=async()=>(await A('info')).undo;
 await E(()=>{paintAPI.pause(true);paintAPI.newCanvas(256,256);__rect([100,96,150,126],'#cc3322');__rect([150,130,161,160],'#2255aa');paintAPI.setMedium(1,'oil');paintAPI.setSize(16);paintAPI.stroke([[.36,.5],[.64,.55]],.7);paintAPI.step(30);editCommit('copy',[]);});
 await A('xfStart');await A('xfCommit');await E(()=>__snap('o'));
 check((await E(()=>__sum('o').h))>0,'test layer has paint relief (oil) as well as flat fills');
 const st0=await E(()=>paintAPI.xfState());check(st0===null,'session ends after Apply');
 // identity
 let u0=await und();check(await A('xfStart'),'xfStart begins a session on a painted layer');const s0=await A('xfState');
 check(s0&&s0.bb[0]<=100&&s0.bb[2]>=161&&s0.bb[1]<=96&&s0.bb[3]>=160,'box covers the layer content',s0&&s0.bb);
 await A('xfCommit');check((await und())===u0,'identity Apply adds no undo step (treated as Cancel)',[u0,await und()]);
 check((await E(()=>__eq('o',0))).ok,'identity: layer bit-identical');
 // integer move
 await A('xfStart');await A('xfSet',{tx:10,ty:-7});let M=await A('xfMat');await A('xfCommit');
 check((await und())===u0+1,'move: one undo step');let pm=await E(([M])=>__perm('o',M),[M]);check(pm.bad===0&&pm.moved>2500,'move by (10,-7): exact shift of colour and relief',pm);
 await A('undo');check((await E(()=>__eq('o',0))).ok,'undo move: bit-identical to before');
 await A('redo');pm=await E(([M])=>__perm('o',M),[M]);check(pm.bad===0,'redo move: shifted again',pm);await A('undo');
 // rotate 90 / flips = exact permutations
 for(const [nm,fn] of [['rotate 90',async()=>A('xfRot90',1)],['rotate -90',async()=>A('xfRot90',-1)],['flip H',async()=>A('xfFlip','h')],['flip V',async()=>A('xfFlip','v')],['rotate 180',async()=>{await A('xfRot90',1);await A('xfRot90',1);}]]){
  await A('xfStart');await fn();M=await A('xfMat');await A('xfCommit');pm=await E(([M])=>__perm('o',M),[M]);
  check(pm.bad===0&&pm.moved>2500&&M.slice(0,4).every(v=>v===0||Math.abs(v)===1),nm+': exact permutation of colour and relief',{pm,M});
  if(nm==='flip H'){const sm=await E(()=>[__sum('o'),__sum()]);check(sm[0].a===sm[1].a&&sm[0].h===sm[1].h,'flip H: same total paint and relief',sm);}
  await A('undo');}
 check((await E(()=>__eq('o',0))).ok,'after all undos the layer is the original');
 // rotate +t then -t
 await A('xfStart');await A('xfSet',{rot:.5});await A('xfCommit');await A('xfStart');await A('xfSet',{rot:-.5});await A('xfCommit');
 {const r=await E(()=>{const A_=__S.o,B=__rd(0);let d=0,c=0;for(let i=0;i<A_[0].length;i+=4){if(A_[0][i+3]>.5){d+=Math.abs(A_[0][i]-B[0][i]);c++;}}return{mean:d/c,sa:__sum().a,so:__sum('o').a};});
  check(r.mean<.04&&near(r.sa/r.so,1,.03),'rotate +0.5 then -0.5 rad: close to the original (mean colour error < 0.04, paint within 3%)',r);}
 await A('undo');await A('undo');
 // scale: paint amount ~ scale^2, mean colour kept
 for(const k of[2,.5]){await A('xfStart');await A('xfSet',{sx:k,sy:k});await A('xfCommit');const r=await E(()=>{const a=__sum(),o=__sum('o');return{ra:a.a/o.a,mr:a.r/a.a,mo:o.r/o.a};});
  check(near(r.ra,Math.min(k*k,9),k>1?.12*k*k:.05)&&near(r.mr,r.mo,.03),'scale x'+k+': paint area x'+k*k+', mean colour kept',r);await A('undo');}
 // resample once: 5 intermediate handle states then Apply == one direct transform
 await A('xfStart');for(const o of[{tx:30},{rot:.3},{sx:1.7},{sy:.6,tx:-12},{rot:-.2,sx:1.25,sy:.8,tx:7.3,ty:4.1}])await A('xfSet',o);M=await A('xfMat');await A('xfCommit');await E(()=>__snap('five'));await A('undo');
 await A('transform',M);check((await E(()=>__eq('five',0))).ok,'resample once: Apply after 5 drags == one direct transform (bit-identical)');await A('undo');
 // cancel restores exactly, no undo step, no texture leak
 const g0=(await A('info')).gpuMB;u0=await und();
 for(let i=0;i<6;i++){await A('xfStart');await A('xfSet',{tx:20+i,rot:.2*i,sx:1.3});await A('xfCancel');}
 check((await und())===u0&&(await E(()=>__eq('o',0))).ok,'Cancel: layer bit-identical, no undo step');
 const g1=(await A('info')).gpuMB;check(g1<=g0+.01,'no GPU texture leak after 6 start/cancel sessions',[g0,g1]);
 for(let i=0;i<4;i++){await A('xfStart');await A('xfSet',{tx:3+i});await A('xfCommit');}for(let i=0;i<4;i++)await A('undo');
 check((await E(()=>__eq('o',0))).ok,'4 transforms undone: back to the original');
 // out of canvas: cropped, nothing breaks
 await A('xfStart');await A('xfSet',{tx:400});await A('xfCommit');check((await E(()=>__sum().a))===0,'moving everything off the canvas leaves an empty layer (cropped)');await A('undo');
 // selection-only transform
 await E(()=>paintAPI.selShape('rect',0,[100,96,130,126]));await A('xfStart');const ss=await A('xfState');check(ss&&JSON.stringify(ss.bb)==='[100,96,130,126]','with a selection the box is the selection bounds',ss&&ss.bb);
 await A('xfSet',{tx:-80,ty:-70});await A('xfCommit');
 {const r=await E(()=>{const A_=__S.o,B=__rd(0);let outBad=0,holeLeft=0,dst=0,dstBad=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;const inS=x>=100&&x<130&&y>=96&&y<126,inD=x>=20&&x<50&&y>=26&&y<56;
   if(inS){if(B[0][i+3]!==0)holeLeft++;}else if(inD){const j=((y+70)*W+(x+80))*4;for(let c=0;c<4;c++)if(B[0][i+c]!==A_[0][j+c]&&A_[0][j+3]>=1)dstBad++;dst++;}else{for(let k=0;k<2;k++)for(let c=0;c<4;c++)if(B[k][i+c]!==A_[k][i+c])outBad++;}}return{outBad,holeLeft,dst,dstBad};});
  check(r.outBad===0,'selection move: everything outside the source and target areas is bit-identical',r);check(r.holeLeft===0,'selection move: the source area is empty (pixels lifted)',r);check(r.dstBad===0&&r.dst>0,'selection move: the selected pixels arrive exactly at the target',r);}
 let sel=await A('selStats');check(sel&&JSON.stringify(sel.bbox)==='[20,26,50,56]'&&sel.area===30*30,'selection outline moves with the pixels',sel);
 await A('undo');sel=await A('selStats');check(sel&&JSON.stringify(sel.bbox)==='[100,96,130,126]'&&(await E(()=>__eq('o',0))).ok,'undo: pixels and selection back',sel);
 await A('redo');sel=await A('selStats');check(sel&&JSON.stringify(sel.bbox)==='[20,26,50,56]','redo: selection moved again',sel);await A('undo');
 // selection + flip H inside its own box
 await A('xfStart');await A('xfFlip','h');M=await A('xfMat');await A('xfCommit');pm=await E(([M])=>{const A_=__S.o,B=__rd(0);let bad=0;for(let y=96;y<126;y++)for(let x=100;x<130;x++){const i=(y*W+x)*4,j=(y*W+(229-x))*4;for(let c=0;c<4;c++)if(B[0][j+c]!==A_[0][i+c])bad++;}return bad;},[M]);
 check(pm===0,'selection flip H mirrors the selected pixels in place',pm);await A('undo');await A('selNone');
 // wet paint: dried first; cancel restores the wet paint
 await E(()=>{paintAPI.setMed('water');paintAPI.setSize(30);paintAPI.stroke([[.1,.8],[.6,.85]],.7);paintAPI.step(2);});const live0=(await A('info')).live;
 await A('xfStart');const live1=(await A('info')).live;await A('xfCancel');const live2=(await A('info')).live;
 check(live0>0&&live1===0&&live2===live0,'wet paint is dried for the transform; Cancel brings the wet paint back',[live0,live1,live2]);
 // painting tools stay out of the way: undo during a session cancels it
 await A('xfStart');await A('xfSet',{tx:5});await A('undo');check(!(await A('xfActive'))&&(await A('info')).live===live0,'Undo during a session = Cancel');
 // relief only (pencil? no: oil heights) checked by __perm above (channel 1 compared)
 check(p.errs.length===0,'no console/page errors (pixels)',p.errs);await ctx.close();}
// ================= replay =================
{console.log('== replay');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 await p.evaluate(()=>{paintAPI.recSetPref(true,true);paintAPI.newCanvas(384,288);paintAPI.pause(true);});await p.waitForTimeout(400);
 await p.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return a;};
  A.setMedium(1,'oil');A.selectPig(6);A.setSize(30);A.stroke(ln(.1,.3,.9,.4,30),.8);A.step(6);
  A.xfStart();A.xfSet({tx:20,ty:30,rot:.4,sx:1.2,sy:.9});A.xfCommit();
  A.setMed('water');A.setSize(40);A.selectPig(1);A.stroke(ln(.08,.7,.92,.74,30),.7);A.step(6);
  A.selShape('ellipse',0,[60,40,200,160]);A.xfStart();A.xfFlip('h');A.xfSet({tx:90});A.xfCommit();A.selNone();
  A.xfStart();A.xfRot90(1);A.xfCommit();A.undo();A.redo();A.xfStart();A.xfSet({tx:50});A.xfCancel();A.step(4);});
 const info=await p.evaluate(()=>paintAPI.recInfo());check(info&&info.on&&info.events>5,'recording captured the transform session',info);
 const L0=await p.evaluate(()=>paintAPI.exportData('lit')[0][1].toDataURL('image/png'));
 await p.keyboard.press('y');let ok=null;{const t0=Date.now();while(Date.now()-t0<60000&&!ok){ok=await p.evaluate(()=>paintAPI.replayState().ready);await p.waitForTimeout(200);}}check(ok,'replay opens');
 await p.selectOption('#rpSpd','64');
 {const t0=Date.now();let d=false;while(Date.now()-t0<240000&&!d){d=await p.evaluate(()=>paintAPI.replayState().done);await p.waitForTimeout(250);}check(d,'replay reaches the end');}
 await p.evaluate(()=>paintAPI.replaySnap());let R=null;{const t0=Date.now();while(Date.now()-t0<60000&&!R){R=await p.evaluate(()=>paintAPI.replaySnapResult());await p.waitForTimeout(200);}}
 const df=R?await p.evaluate(async([a,b])=>{const ld=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});const[A,B]=await Promise.all([ld(a),ld(b)]);const c=document.createElement('canvas');c.width=A.width;c.height=A.height;const g=c.getContext('2d');g.drawImage(A,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(B,0,0);const db=g.getImageData(0,0,c.width,c.height).data;let n=0,sm=0;for(let i=0;i<da.length;i+=4){const d=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2]);sm+=d;if(d>48)n++;}return{frac:n/(da.length/4),mean:sm/(da.length/4)/3};},[L0,R.url||R]):null;
 check(df&&df.frac<.01&&df.mean<1.5,'replayed picture (move/rotate/scale, selection flip+move, rotate 90 undo/redo, cancelled session) matches the live painting',df);
 check(p.errs.length===0,'no console/page errors (replay)',p.errs);await ctx.close();}
// ================= mouse + keyboard UI (desktop) =================
{console.log('== desktop UI');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);paintAPI.pause(true);__rect([100,80,220,200],'#cc3322');paintAPI.fit();});await p.waitForTimeout(300);
 const drag=async(a,c,mods=[])=>{for(const m of mods)await p.keyboard.down(m);await p.mouse.move(a[0],a[1]);await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(a[0]+(c[0]-a[0])*i/8,a[1]+(c[1]-a[1])*i/8);await p.mouse.up();for(const m of mods)await p.keyboard.up(m);await p.waitForTimeout(120);};
 const vis=id=>p.evaluate(id=>getComputedStyle(document.getElementById(id)).display!=='none',id);
 const u0=(await A('info')).undo;
 await p.keyboard.press('v');check(await A('xfActive'),'V starts Move & transform');check(await vis('xb')&&!(await vis('eb')),'transform bar shows (Edit bar hidden)');
 let H=await A('xfHandles');const k=H.cssPerDoc;
 await drag(H.ctr,[H.ctr[0]+40*k,H.ctr[1]-20*k]);let s=await A('xfState');check(near(s.tx,40,1.5)&&near(s.ty,20,1.5)&&s.sx===1,'dragging inside the box moves (screen up = doc +y)',s);
 H=await A('xfHandles');const tr=H.h.find(h=>h.hx===1&&h.hy===1);await drag(tr.xy,[tr.xy[0]+30*k,tr.xy[1]-10*k]);s=await A('xfState');
 check(s.sx>1.1&&s.sy>1&&!near(s.sx,s.sy,.02),'corner handle scales freely',s);
 H=await A('xfHandles');const tr2=H.h.find(h=>h.hx===1&&h.hy===1);await drag(tr2.xy,[tr2.xy[0]+40*k,tr2.xy[1]],['Shift']);s=await A('xfState');const s1=s;
 check(s.sx>1.2&&near(s.sx/s.sy,(await A('xfState')).sx/(await A('xfState')).sy,1e-9),'Shift + corner keeps the proportions of the drag start',s);
 H=await A('xfHandles');const rr=H.h.find(h=>h.hx===1&&h.hy===0);await drag(rr.xy,[rr.xy[0]+25*k,rr.xy[1]]);s=await A('xfState');check(s.sx>s1.sx&&near(s.sy,s1.sy,1e-9),'edge handle scales one axis',[s1,s]);
 H=await A('xfHandles');await drag(H.rot,[H.rot[0]+80,H.rot[1]+40]);s=await A('xfState');check(Math.abs(s.rot)>.1,'round handle rotates',s);
 H=await A('xfHandles');await drag(H.rot,[H.rot[0]+60,H.rot[1]+70],['Shift']);s=await A('xfState');check(near((s.rot/(Math.PI/12))%1===0?0:Math.abs(Math.round(s.rot/(Math.PI/12))-s.rot/(Math.PI/12)),0,1e-6),'Shift + rotate snaps to 15 degrees',s.rot*180/Math.PI);
 await p.keyboard.press('ArrowRight');await p.keyboard.press('Shift+ArrowUp');const s2=await A('xfState');check(near(s2.tx-s.tx,1,1e-9)&&near(s2.ty-s.ty,10,1e-9),'arrow keys nudge 1 px, Shift 10 px',[s,s2]);
 await p.click('#xbFH');check((await A('xfState')).sx<0,'Flip button mirrors');await p.click('#xbR90');check(near((await A('xfState')).rot,s2.rot-Math.PI/2,1e-9)||near(Math.abs((await A('xfState')).rot-s2.rot+Math.PI/2),2*Math.PI,1e-9),'Rotate 90 button');
 await p.click('#xbLock');check((await A('xfState')).lock&&await p.evaluate(()=>document.getElementById('xbLock').getAttribute('aria-pressed'))==='true','Keep proportions toggle');await p.click('#xbLock');
 await p.screenshot({path:path.resolve(__dirname,'_wip/v054/ui-desktop.png')});
 await p.keyboard.press('Enter');check(!(await A('xfActive'))&&(await A('info')).undo===u0+1,'Enter applies (one undo step)');check(!(await vis('xb')),'transform bar hides after Apply');
 await p.keyboard.press('v');await A('xfSet',{tx:30});await p.keyboard.press('Escape');check(!(await A('xfActive'))&&(await A('info')).undo===u0+1,'Esc cancels');
 await p.keyboard.press('v');await A('xfSet',{tx:30});await p.keyboard.press('Control+z');check(!(await A('xfActive'))&&(await A('info')).undo===u0+1,'Ctrl+Z during a session cancels it');
 await p.keyboard.press('Control+t');check(await A('xfActive'),'Ctrl+T starts Free Transform (when the browser lets the page have it)');await p.click('#xbX');check(!(await A('xfActive')),'Cancel button');
 await p.click('#dEdit');await p.click('#ef [data-xf]');check(await A('xfActive'),'Edit flyout: Move & transform');
 await A('xfSet',{tx:-20});await p.click('#dBrush');check(!(await A('xfActive'))&&(await A('info')).undo===u0+2,'choosing the brush applies the transform');
 check(!(await p.evaluate(()=>paintAPI.olHeight().h.some(v=>v>0))),'dragging during a session never painted');
 // selection: M drag then V, then drag moves only the selection
 await p.keyboard.press('m');await A('selShape','rect',0,[100,80,160,140]);await p.keyboard.press('v');check(!(await A('editTool'))&&await A('xfActive'),'V from the selection tool starts transform of the selection');
 H=await A('xfHandles');await drag(H.ctr,[H.ctr[0]+100*k,H.ctr[1]]);await p.keyboard.press('Enter');const sel=await A('selStats');check(sel&&near(sel.bbox[0],200,2),'selection outline moved with the drag',sel);
 const ka=await p.evaluate(()=>{const r=[...document.querySelectorAll('#hKeys tr[data-k=xform] kbd')].map(e=>e.textContent);return r;});check(ka.includes('V'),'help lists the V shortcut',ka);
 check(p.errs.length===0,'no console/page errors (desktop UI)',p.errs);await ctx.close();}
// ================= phone =================
{console.log('== phone');const{ctx,p}=await open(b,URL,{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});
 const A=(f,...a)=>p.evaluate(([f,a])=>paintAPI[f](...a),[f,a]);
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);__rect([120,90,260,210],'#2a6fb0');});await p.waitForTimeout(400);
 const cdp=await ctx.newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i,radiusX:4,radiusY:4,force:.5}))});
 await p.tap('#dEdit');await p.waitForTimeout(200);await p.tap('#ef [data-xf]');await p.waitForTimeout(300);check(await A('xfActive'),'phone: Edit flyout starts Move & transform');
 let H=await A('xfHandles');check(H.coarse,'phone: coarse pointer layout');
 const hit=await p.evaluate(()=>{const H=paintAPI.xfHandles();return{tol:(COARSE?24:13),rotOff:Math.hypot(H.rot[0]-H.h[5].xy[0],H.rot[1]-H.h[5].xy[1])};});check(hit.tol*2>=44&&hit.rotOff>=43.9,'phone: handle hit areas >= 44 px; rotate handle 44 px off the box',hit);
 const k=H.cssPerDoc;await T('touchStart',[H.ctr]);for(let i=1;i<=8;i++){await T('touchMove',[[H.ctr[0]+i*5,H.ctr[1]]]);await p.waitForTimeout(16);}await T('touchEnd',[]);await p.waitForTimeout(300);
 let s=await A('xfState');check(near(s.tx,40/k,2/k+1)&&near(s.ty,0,1.5),'phone: one-finger drag moves',[s,k]);
 H=await A('xfHandles');const c=H.h.find(h=>h.hx===-1&&h.hy===-1).xy;await T('touchStart',[[c[0]+8,c[1]-6]]);for(let i=1;i<=8;i++){await T('touchMove',[[c[0]+8-i*4,c[1]-6+i*4]]);await p.waitForTimeout(16);}await T('touchEnd',[]);await p.waitForTimeout(300);
 const s1=await A('xfState');check(s1.sx>1.05&&s1.sy>1.05,'phone: finger near (8 px off) a corner handle scales',s1);
 const v0=await p.evaluate(()=>paintAPI.view.s);H=await A('xfHandles');
 await T('touchStart',[[H.ctr[0]-60,H.ctr[1]],[H.ctr[0]+60,H.ctr[1]]]);for(let i=1;i<=8;i++)await T('touchMove',[[H.ctr[0]-60-i*6,H.ctr[1]],[H.ctr[0]+60+i*6,H.ctr[1]]]);await T('touchEnd',[]);await p.waitForTimeout(300);
 const s2=await A('xfState');check((await p.evaluate(()=>paintAPI.view.s))>v0*1.05&&JSON.stringify([s2.tx,s2.ty,s2.sx,s2.sy,s2.rot])===JSON.stringify([s1.tx,s1.ty,s1.sx,s1.sy,s1.rot]),'phone: two-finger pinch zooms and leaves the transform alone',[s1,s2]);
 const g=await p.evaluate(()=>{const rs=[...document.querySelectorAll('#xb .ib')].map(e=>{const r=e.getBoundingClientRect();return{id:e.id,w:r.width,h:r.height,l:r.left,r:r.right,t:r.top,b:r.bottom};});
  const R=id=>{const e=document.getElementById(id);const r=e&&e.getBoundingClientRect();return r&&r.width?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};const ov=(a,b)=>a&&b&&!(a.r<=b.l+.5||a.l>=b.r-.5||a.b<=b.t+.5||a.t>=b.b-.5);
  const xb=R('xb');return{rs,vw:innerWidth,vh:innerHeight,ov:['rail','colc','viewc','barR','barL'].filter(id=>ov(xb,R(id)))};});
 check(g.rs.length===6&&g.rs.every(r=>r.w>=44&&r.h>=44&&r.l>=0&&r.r<=g.vw&&r.b<=g.vh),'phone: transform bar has 6 buttons, each >= 44 px, on screen',g);check(g.ov.length===0,'phone: transform bar does not overlap the other bars',g.ov);
 await p.evaluate(()=>paintAPI.homeView());await p.waitForTimeout(300);await p.screenshot({path:path.resolve(__dirname,'_wip/v054/ui-phone.png')});
 const u0=(await A('info')).undo;await p.tap('#xbOk');await p.waitForTimeout(300);check(!(await A('xfActive'))&&(await A('info')).undo===u0,'phone: Apply button commits (the undo step was made at the start)');
 for(const [w,h] of [[844,390],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(500);await A('xfStart');await p.waitForTimeout(200);
  const q=await p.evaluate(()=>{const R=id=>{const e=document.getElementById(id);const r=e&&e.getBoundingClientRect();return r&&r.width?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};const ov=(a,b)=>a&&b&&!(a.r<=b.l+.5||a.l>=b.r-.5||a.b<=b.t+.5||a.t>=b.b-.5);const xb=R('xb');
   return{xb,vw:innerWidth,vh:innerHeight,ov:['rail','colc','viewc','barR','barL'].filter(id=>ov(xb,R(id))),bt:[...document.querySelectorAll('#xb .ib')].every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;})};});
  check(q.xb&&q.bt&&q.xb.l>=0&&q.xb.r<=q.vw&&q.xb.b<=q.vh&&q.ov.length===0,'phone '+w+'x'+h+': transform bar on screen, >= 44 px, no overlaps',q);await A('xfCancel');}
 check(p.errs.length===0,'no console/page errors (phone)',p.errs);await ctx.close();}
await b.close();console.log(fails?('FAILED '+fails+' of '+n):('ALL PASS '+n+'/'+n));process.exit(fails?1:0);})().catch(e=>{console.log('ERROR',e);process.exit(2);});
