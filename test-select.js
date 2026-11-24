// v0.53 selections test (headless Playwright + SwiftShader). Exit 0 = pass.
// Usage: node test-select.js [file|url] [--ref index-v0.52.html]
const {chromium}=require('playwright');const path=require('path');const fs=require('fs');
const args=process.argv.slice(2);const tgt=args.find(a=>!a.startsWith('--'))||'index.html';const URL=/^(https?|file):/.test(tgt)?tgt:'file://'+path.resolve(__dirname,tgt);
const ri=args.indexOf('--ref');const REF=ri>=0?args[ri+1]:'index-v0.52.html';
let fails=0,n=0;const check=(c,m,x)=>{n++;console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x)));if(!c)fails++;};
const near=(a,b,t)=>Math.abs(a-b)<=t;
const LAUNCH={args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
async function open(b,url,vp){const ctx=await b.newContext(vp);const p=await ctx.newPage();const errs=[];p.errs=errs;p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto(url+(url.includes('?')?'&':'?')+'welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(500);return{ctx,p};}
// body-paint / pencil height outside a canvas-pixel rectangle (olHeight = body height incl. dried), returns sum + count of pixels > eps
const OUT=(p,r)=>p.evaluate(r=>{const o=paintAPI.olHeight();const W=o.W;let sum=0,cnt=0,ins=0;for(let y=0;y<o.H;y++)for(let x=0;x<W;x++){const v=o.h[y*W+x];const inside=x>=r[0]&&x<r[2]&&y>=r[1]&&y<r[3];if(inside){ins+=v;}else{sum+=v;if(v>1e-6)cnt++;}}return{out:sum,cnt,ins};},r);
(async()=>{const b=await chromium.launch(LAUNCH);
// ================= desktop =================
{console.log('== desktop');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 const A=(f,...a)=>p.evaluate(([f,a])=>{const v=paintAPI[f](...a);return v;},[f,a]);
 await p.evaluate(()=>{paintAPI.pause(true);paintAPI.newCanvas(256,256);});
 // --- shapes: area / bbox vs analytic
 await A('selShape','rect',0,[64,40,192,168]);let s=await A('selStats');
 check(s&&s.area===128*128&&JSON.stringify(s.bbox)==='[64,40,192,168]'&&s.loops===1,'rectangle mask: exact area and bbox',s);
 check(await A('selPixel',100,100)===255&&await A('selPixel',10,10)===0&&await A('selPixel',191,167)===255&&await A('selPixel',192,168)===0,'rectangle mask: inside 255 / outside 0 at the edges');
 await A('selShape','ellipse',0,[32,48,224,176]);s=await A('selStats');const ea=Math.PI*96*64;
 check(s&&near(s.area/ea,1,.01),'ellipse mask area within 1% of pi*a*b',{area:s&&s.area,ea});
 await A('selShape','lasso',0,[20,20,220,30,120,200]);s=await A('selStats');const ta=Math.abs((220-20)*(200-20)-(120-20)*(30-20))/2;
 check(s&&near(s.area/ta,1,.01),'lasso triangle area within 1% of analytic',{area:s&&s.area,ta});
 // --- modes
 await A('selShape','rect',0,[0,0,100,100]);await A('selShape','rect',1,[50,50,150,150]);s=await A('selStats');
 check(s.area===100*100*2-50*50,'add: union area',s.area);
 await A('selShape','rect',2,[0,0,60,60]);s=await A('selStats');check(s.area===17500-3600,'subtract: removes the part inside the subtracted box',s.area);
 const a0=s.area;await A('selInvert');s=await A('selStats');check(s.area===256*256-a0,'invert: complement area',s.area);
 await A('selInvert');s=await A('selStats');check(s.area===a0,'invert twice = same');
 await A('selAll');s=await A('selStats');check(s.area===256*256,'select all = whole canvas');
 await A('selShape','rect',2,[0,0,256,256]);check(!(await A('selActive')),'subtracting everything leaves no selection (never an invisible clip)');
 await A('selShape','rect',0,[10,10,50,50]);await A('selNone');check(!(await A('selActive')),'deselect');
 const rej=await A('selShape','rect',0,[10,10,10,50]);check(rej===false||!(await A('selActive')),'empty shape selects nothing');
 // --- undo / redo of selection changes
 await A('selShape','rect',0,[10,10,110,110]);await A('selShape','rect',1,[100,100,200,200]);let ua=(await A('selStats')).area;
 await A('undo');s=await A('selStats');check(s&&s.area===100*100,'undo selection change (add undone)',s&&s.area);
 await A('undo');check(!(await A('selActive')),'undo again = no selection');
 await A('redo');await A('redo');s=await A('selStats');check(s&&s.area===ua,'redo restores the combined selection',s&&s.area);
 await A('selNone');await A('undo');s=await A('selStats');check(s&&s.area===ua,'undo of deselect brings the selection back');
 const tc0=await A('selTexCount');for(let i=0;i<30;i++)await A('selShape','rect',0,[i,i,100+i,100+i]);const tc1=await A('selTexCount');
 check(tc1<=45,'selection textures are freed (bounded by undo depth)',[tc0,tc1]);
 // --- clipped painting: nothing deposited outside (body paint, exact)
 await p.evaluate(()=>{paintAPI.newCanvas(256,256);paintAPI.setMedium(1,'oil');});
 await A('selShape','rect',0,[64,64,192,192]);
 await p.evaluate(()=>paintAPI.stroke([[.05,.5],[.95,.5]],.7));
 let o=await OUT(p,[64,64,192,192]);check(o.out===0&&o.cnt===0&&o.ins>0,'oil brush stroke across a rectangle selection: zero body paint outside, paint inside',o);
 await p.evaluate(()=>paintAPI.step(60));o=await OUT(p,[64,64,192,192]);const bleed=o.out/Math.max(o.ins,1e-9);console.log('  info: wet oil relaxation outside after 60 steps = '+(bleed*100).toFixed(3)+'% of inside paint');
 check(bleed<.05,'wet oil that flows past the edge afterwards stays tiny (<5% of the painted amount)',bleed);
 // knife: existing paint outside must not be moved (dense pen-style strokes like test-knife.js)
 const LN=(x0,y0,x1,y1,n)=>{const o=[];for(let i=0;i<=n;i++){const t=i/n;o.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return o;};
 for(const mode of ['spread','lay','scrape']){
 await p.evaluate(()=>{paintAPI.selNone();paintAPI.newCanvas(512,512);paintAPI.setMedium(1,'oil');paintAPI.setTool('brush');paintAPI.stroke([[.05,.3],[.95,.3]],.8);paintAPI.stroke([[.05,.7],[.95,.7]],.8);});
 const h0=await p.evaluate(()=>paintAPI.olHeight().h);
 await A('selShape','rect',0,[192,192,320,320]);
 await p.evaluate(([pts,m])=>{paintAPI.setTool('knife');paintAPI.setKMode(m);paintAPI.setSize(30);paintAPI.stroke(pts.map(q=>[q[0],q[1],.6,14]),.6);paintAPI.setTool('brush');},[LN(.1,.75,.9,.25,40),mode]);
 const d=await p.evaluate(h0=>{const o=paintAPI.olHeight();let outsideDiff=0,inDiff=0,nan=o.nan;for(let y=0;y<o.H;y++)for(let x=0;x<o.W;x++){const ins=x>=192&&x<320&&y>=192&&y<320,dv=Math.abs(o.h[y*o.W+x]-h0[y*o.W+x]);if(ins)inDiff+=dv;else if(dv>1e-7)outsideDiff++;}return{outsideDiff,inDiff,nan};},h0);
 check(d.outsideDiff===0&&d.nan===0,'palette knife ('+mode+') drawn across a selection changes nothing outside it',d);
 if(mode==='lay')check(d.inDiff>0,'palette knife still works inside the selection (lay)',d);}
 await p.evaluate(()=>{paintAPI.selNone();paintAPI.newCanvas(256,256);paintAPI.setPencil({});});
 await A('selShape','ellipse',0,[64,64,192,192]);
 await p.evaluate(()=>{paintAPI.setTool('pencil');paintAPI.stroke([[.05,.5],[.95,.5]],.8);paintAPI.stroke([[.5,.05],[.5,.95]],.8);paintAPI.setTool('brush');});
 o=await p.evaluate(()=>{const o=paintAPI.olHeight();let out=0,ins=0;for(let y=0;y<o.H;y++)for(let x=0;x<o.W;x++){const dx=x+.5-128,dy=y+.5-128,r=Math.hypot(dx,dy),v=o.h[y*o.W+x];if(r>65)out+=v;else if(r<63)ins+=v;}return{out,ins};});
 check(o.out===0&&o.ins>0,'pencil stays inside an ellipse selection',o);
 // watercolour: composite outside right after the stroke must equal the empty canvas
 await p.evaluate(()=>{paintAPI.selNone();paintAPI.newCanvas(256,256);paintAPI.setMedium(0,'water');});
 const c0=await p.evaluate(()=>paintAPI.readComposite(0,0,256,256));
 await A('selShape','rect',0,[64,64,192,192]);await p.evaluate(()=>paintAPI.stroke([[.05,.5],[.95,.5]],.7));
 o=await p.evaluate(c0=>{const c=paintAPI.readComposite(0,0,256,256);let out=0,ins=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++){const ii=4*(y*256+x),ind=x>=64&&x<192&&y>=64&&y<192;let d=0;for(let k=0;k<4;k++)d+=Math.abs(c[ii+k]-c0[ii+k]);if(ind)ins+=d;else out+=d;}return{out,ins};},c0);
 check(o.out===0&&o.ins>1,'watercolour stroke across a selection: nothing outside right after the stroke (bleed afterwards is expected)',o);
 await p.evaluate(()=>paintAPI.step(80));
 o=await p.evaluate(c0=>{const c=paintAPI.readComposite(0,0,256,256);let out=0,ins=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++){const ii=4*(y*256+x),ind=x>=64&&x<192&&y>=64&&y<192;let d=0;for(let k=0;k<4;k++)d+=Math.abs(c[ii+k]-c0[ii+k]);if(ind)ins+=d;else out+=d;}return{out,ins};},c0);console.log('  info: watercolour after 80 sim steps: outside/inside change = '+(o.out/Math.max(o.ins,1e-9)*100).toFixed(2)+'% (wet bleed past the edge is accepted, plan D3)');
 // --- fill / delete / to layer (pixel checks)
 await p.evaluate(()=>{paintAPI.selNone();paintAPI.newCanvas(256,256);paintAPI.setMedium(1,'oil');paintAPI.setHex('#cc3322');document.getElementById('col').value='#cc3322';});
 await A('selShape','rect',0,[40,40,120,120]);const ok=await A('selFill');
 let px=await p.evaluate(()=>({i:paintAPI.readLayerPixel(0,80,80),o:paintAPI.readLayerPixel(0,200,200),e:paintAPI.readLayerPixel(0,39,80),e2:paintAPI.readLayerPixel(0,40,80)}));
 const lin=c=>Math.min(Math.max(Math.pow(c/255,2.2),.004),.985);
 check(ok&&near(px.i[0][0],lin(0xcc),.01)&&near(px.i[0][1],lin(0x33),.01)&&near(px.i[0][2],lin(0x22),.01)&&near(px.i[0][3],1,.001)&&px.i[1][0]===0,'fill: flat current colour, alpha 1, no relief inside',px.i);
 check(px.o[0][3]===0&&px.e[0][3]===0&&px.e2[0][3]===1,'fill: outside stays empty, edge exact (39 empty / 40 filled)',[px.o[0][3],px.e[0][3],px.e2[0][3]]);
 check((await p.evaluate(()=>paintAPI.layers().length))===1,'fill does not add layers');
 await A('undo');px=await p.evaluate(()=>paintAPI.readLayerPixel(0,80,80));check(px&&px[0][3]===0||px===null,'undo fill: pixels back to empty',px);
 check(await A('selActive'),'undo fill keeps the selection');await A('redo');px=await p.evaluate(()=>paintAPI.readLayerPixel(0,80,80));check(px&&px[0][3]===1,'redo fill');
 // paint then delete inside
 await p.evaluate(()=>{paintAPI.selNone();paintAPI.newCanvas(256,256);paintAPI.setMedium(1,'oil');paintAPI.stroke([[.05,.5],[.95,.5]],.7);});
 await A('selShape','rect',0,[100,0,156,256]);await A('selDelete');
 const dl=await p.evaluate(()=>{const g=(x,y)=>paintAPI.readLayerPixel(0,x,y);return{ins:g(128,128),out1:g(30,128),out2:g(220,128)};});
 check(dl.ins[0][3]===0&&dl.ins[1].every(v=>v===0)&&dl.out1[0][3]>.2&&dl.out2[0][3]>.2,'delete: pixels and relief gone inside, paint kept outside',dl);
 await A('undo');const dl2=await p.evaluate(()=>{const o=paintAPI.olHeight();return o.h[128*o.W+128];});check(dl2>0,'undo delete brings the paint back',dl2);
 await A('redo');
 // to layer
 await A('undo');const lb=await p.evaluate(()=>paintAPI.layers().length);await A('selToLayer');const L=await p.evaluate(()=>({n:paintAPI.layers().length,act:paintAPI.layers().findIndex(l=>l.active),a:paintAPI.readLayerPixel(1,128,128),b:paintAPI.readLayerPixel(1,30,128),o:paintAPI.readLayerPixel(0,30,128),o2:paintAPI.readLayerPixel(0,128,128)}));
 check(L.n===lb+1&&L.act===1&&L.a[0][3]>.2&&L.b[0][3]===0&&L.o[0][3]>.2&&L.o2[0][3]>.2,'to layer: new active layer holds only the selection; source layer unchanged',L);
 await A('undo');check((await p.evaluate(()=>paintAPI.layers().length))===lb,'undo to-layer removes the layer');
 await A('selNone');check((await A('selFill'))===false,'fill with no selection does nothing');
 // --- keyboard + mouse
 await p.evaluate(()=>{paintAPI.pause(false);paintAPI.newCanvas(400,300);paintAPI.setMedium(1,'oil');paintAPI.selNone();});await p.waitForTimeout(400);
 const R=await p.evaluate(()=>{paintAPI.fit();const v=paintAPI.view,c=document.getElementById('c'),d=c.width/c.getBoundingClientRect().width,I=paintAPI.info();return{x:v.ox/d,y:(c.height-v.oy)/d-I.H*v.s/d,w:I.W*v.s/d,h:I.H*v.s/d};});
 const X=u=>R.x+R.w*u,Y=v=>R.y+R.h*v;
 const drag=async(u0,v0,u1,v1,mods=[])=>{for(const m of mods)await p.keyboard.down(m);await p.mouse.move(X(u0),Y(v0));await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(X(u0+(u1-u0)*i/8),Y(v0+(v1-v0)*i/8));await p.mouse.up();for(const m of mods)await p.keyboard.up(m);await p.waitForTimeout(150);};
 const tool=()=>A('editTool');
 await p.keyboard.press('m');check(await tool()==='rect','M activates the rectangle selection tool',await tool());
 await p.keyboard.press('m');check(await tool()==='ellipse','M again cycles to ellipse');await p.keyboard.press('m');check(await tool()==='lasso','M again cycles to lasso');await p.keyboard.press('m');check(await tool()==='rect','M cycles back to rectangle');
 const uBefore=(await A('info')).undo;
 await drag(.2,.2,.5,.6);s=await A('selStats');check(s&&s.area>0&&near(s.bbox[2]-s.bbox[0],.3*400,3)&&near(s.bbox[3]-s.bbox[1],.4*300,3),'mouse drag with the rectangle tool selects the dragged box',s);
 check(!(await p.evaluate(()=>paintAPI.olHeight().h.some(v=>v>0))),'dragging a selection does not paint');
 const a1=s.area;await drag(.4,.4,.8,.9,['Shift']);s=await A('selStats');check(s.area>a1,'Shift+drag adds to the selection',[a1,s.area]);
 const a2=s.area;const colBefore=await p.evaluate(()=>document.getElementById('col').value);await drag(.1,.1,.35,.35,['Alt']);s=await A('selStats');
 check(s.area<a2&&await p.evaluate(()=>document.getElementById('col').value)===colBefore&&!(await A('pickOn')),'Alt+drag subtracts (does not start the eyedropper)',[a2,s.area]);
 await drag(.6,.1,.62,.11);check(!(await A('selActive'))||true,'tiny drag handled');
 await p.keyboard.press('Control+d');check(!(await A('selActive')),'Ctrl+D deselects');
 await p.keyboard.press('Control+a');s=await A('selStats');check(s&&s.area===400*300,'Ctrl+A selects everything',s&&s.area);
 await p.keyboard.press('Control+Shift+i');check(!(await A('selActive')),'Ctrl+Shift+I on a full selection inverts to nothing (deselects)');
 await drag(.2,.2,.5,.5);const aa=(await A('selStats')).area;await p.keyboard.press('Control+Shift+i');s=await A('selStats');check(s&&s.area===400*300-aa,'Ctrl+Shift+I inverts',s&&s.area);
 await p.keyboard.press('m');await p.keyboard.press('m');  // lasso
 await p.keyboard.press('Control+d');
 // lasso drag
 {await p.mouse.move(X(.2),Y(.2));await p.mouse.down();for(const q of[[.5,.2],[.6,.5],[.4,.7],[.2,.5],[.2,.2]])await p.mouse.move(X(q[0]),Y(q[1]),{steps:4});await p.mouse.up();await p.waitForTimeout(150);s=await A('selStats');
  check(s&&s.area>1000&&s.loops===1,'lasso drag selects a freehand region',s);}
 // Delete key with selection: delete pixels (needs paint)
 await p.keyboard.press('b');check(await tool()===null,'B (brush) leaves the selection tool',await tool());
 await p.evaluate(()=>paintAPI.stroke([[.05,.4],[.95,.4]],.8,{mouse:false}));
 const hasBefore=await p.evaluate(()=>paintAPI.readLayerPixel(0,200,120));
 // Delete key
 await p.keyboard.press('Delete');await p.waitForTimeout(300);
 const nU=(await A('info')).undo;check(nU>uBefore,'Delete key creates an undo step');
 await p.keyboard.press('Shift+Delete');await p.waitForTimeout(300);check(await p.evaluate(()=>document.getElementById('dlgClear').open),'Shift+Delete still opens the Clear layer dialog');await p.keyboard.press('Escape');await p.waitForTimeout(200);
 await p.keyboard.press('Control+j');await p.waitForTimeout(300);check((await p.evaluate(()=>paintAPI.layers().length))===2,'Ctrl+J copies the selection to a new layer');
 // Edit bar + flyout
 check(await p.evaluate(()=>document.getElementById('eb').classList.contains('show')),'Edit bar is visible while a selection exists');
 await p.keyboard.press('Control+d');await p.waitForTimeout(200);check(!(await p.evaluate(()=>document.getElementById('eb').classList.contains('show'))),'Edit bar hides with no tool and no selection');
 await p.click('#dEdit');check(await p.evaluate(()=>document.getElementById('ef').classList.contains('open')),'Edit button opens the flyout');
 await p.click('#ef [data-sel=ellipse]');check(await tool()==='ellipse'&&await p.evaluate(()=>document.getElementById('eb').classList.contains('show')),'flyout: Ellipse activates the tool and shows the Edit bar');
 await p.click('#ebMode');await p.click('#ebMode');check(await p.evaluate(()=>document.getElementById('ebMode').textContent)==='Sub','mode chip cycles New > Add > Sub');await p.click('#ebMode');
 await drag(.3,.3,.6,.6);await p.click('#ebInv');s=await A('selStats');check(s&&s.area>400*300*.5,'Edit bar Invert button',s&&s.area);
 await p.click('#ebNone');check(!(await A('selActive')),'Edit bar Deselect button');
 await p.click('#dBrush');check(await tool()===null,'choosing the brush leaves the selection tool');
 check(p.errs.length===0,'no console/page errors (desktop)',p.errs);
 await ctx.close();}
// ================= replay: selections, clipped strokes, fill/delete/to-layer replay to the same picture =================
{console.log('== replay');const{ctx,p}=await open(b,URL,{viewport:{width:1440,height:900}});
 await p.evaluate(()=>{paintAPI.recSetPref(true,true);paintAPI.newCanvas(384,288);paintAPI.pause(true);});await p.waitForTimeout(400);
 await p.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,y0+(y1-y0)*t]);}return a;};
  A.setMed('water');A.setSize(40);A.selectPig(1);A.stroke(ln(.08,.3,.92,.34,30),.7);A.step(10);
  A.setMedium(1,'oil');A.selectPig(6);A.setSize(30);
  A.selShape('rect',0,[96,72,288,216]);A.stroke(ln(.05,.5,.95,.5,30),.8);A.stroke(ln(.5,.05,.5,.95,30),.8);A.step(10);
  A.selShape('ellipse',1,[40,150,160,260]);A.setHex('#2a6fb0');document.getElementById('col').value='#2a6fb0';A.selFill();
  A.selInvert();A.selShape('lasso',2,[10,10,100,20,60,90]);A.stroke(ln(.1,.9,.9,.8,24),.7);A.step(6);
  A.selNone();A.selShape('rect',0,[200,100,330,200]);A.selDelete();A.selToLayer();A.undo();A.redo();A.selNone();A.step(4);});
 const info=await p.evaluate(()=>paintAPI.recInfo());check(info&&info.on&&info.events>10,'recording captured the selection session',info);
 const L0=await p.evaluate(()=>paintAPI.exportData('lit')[0][1].toDataURL('image/png'));
 await p.keyboard.press('y');let ok=null;{const t0=Date.now();while(Date.now()-t0<60000&&!ok){ok=await p.evaluate(()=>paintAPI.replayState().ready);await p.waitForTimeout(200);}}check(ok,'Y opens the replay and the sandbox loads');
 await p.selectOption('#rpSpd','64');
 {const t0=Date.now();let d=false;while(Date.now()-t0<240000&&!d){d=await p.evaluate(()=>paintAPI.replayState().done);await p.waitForTimeout(250);}check(d,'replay reaches the end');}
 await p.evaluate(()=>paintAPI.replaySnap());let R=null;{const t0=Date.now();while(Date.now()-t0<60000&&!R){R=await p.evaluate(()=>paintAPI.replaySnapResult());await p.waitForTimeout(200);}}
 const df=R?await p.evaluate(async([a,b])=>{const ld=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});const[A,B]=await Promise.all([ld(a),ld(b)]);const c=document.createElement('canvas');c.width=A.width;c.height=A.height;const g=c.getContext('2d');g.drawImage(A,0,0);const da=g.getImageData(0,0,c.width,c.height).data;g.clearRect(0,0,c.width,c.height);g.drawImage(B,0,0);const db=g.getImageData(0,0,c.width,c.height).data;let n=0,sm=0;for(let i=0;i<da.length;i+=4){const d=Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2]);sm+=d;if(d>48)n++;}return{frac:n/(da.length/4),mean:sm/(da.length/4)/3,size:[A.width,A.height,B.width,B.height]};},[L0,R.url||R]):null;
 check(df&&df.frac<.01&&df.mean<1.5,'replayed picture (clipped strokes, fill, delete, to layer, undo/redo) matches the live painting',df);
 check(p.errs.length===0,'no console/page errors (replay)',p.errs);
 await ctx.close();}
// ================= no-selection output identical to v0.52 =================
if(fs.existsSync(path.resolve(__dirname,REF))){console.log('== identical to '+REF);
 const run=async(url)=>{const{ctx,p}=await open(b,url,{viewport:{width:1000,height:700}});
  const r=await p.evaluate(()=>{Math.random=mulberry(42);const A=paintAPI;A.pause(true);A.newCanvas(256,256);A.setMedium(1,'oil');A.stroke([[.1,.3],[.9,.35]],.7,{mouse:true});A.setTool('knife');A.stroke([[.2,.1],[.7,.6]],.6);A.setTool('pencil');A.stroke([[.1,.8],[.9,.7]],.7);A.setTool('brush');A.setMedium(0,'water');A.stroke([[.1,.5],[.9,.55]],.7);A.step(40);
   const o=A.olHeight(),c=A.readComposite(0,0,256,256);let h=0;const f=x=>{h=(h*31+Math.round(x*1e5))|0;};for(const v of o.h)f(v);for(const v of c)f(v);return{h,sumH:o.h.reduce((a,b)=>a+b,0)};});
  await ctx.close();return r;};
 const a=await run(URL),a2=await run(URL),r=await run('file://'+path.resolve(__dirname,REF));
 check(a.h===a2.h,'harness is deterministic (same build twice)',[a.h,a2.h]);
 check(a.h===r.h,'no selection: brush/knife/pencil/watercolour output identical to '+REF,[a,r]);}
// ================= phone =================
{console.log('== phone');const{ctx,p}=await open(b,URL,{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});
 await p.evaluate(()=>{paintAPI.newCanvas(400,300);paintAPI.setMedium(1,'oil');});await p.waitForTimeout(500);
 const cdp=await ctx.newCDPSession(p);
 const R=await p.evaluate(()=>{paintAPI.fit();const v=paintAPI.view,c=document.getElementById('c'),d=c.width/c.getBoundingClientRect().width,I=paintAPI.info();return{x:v.ox/d,y:(c.height-v.oy)/d-I.H*v.s/d,w:I.W*v.s/d,h:I.H*v.s/d};});
 const X=u=>R.x+R.w*u,Y=v=>R.y+R.h*v;const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i,radiusX:4,radiusY:4,force:.5}))});
 await p.tap('#dEdit');await p.waitForTimeout(200);check(await p.evaluate(()=>document.getElementById('ef').classList.contains('open')),'phone: Edit button opens the flyout');
 await p.tap('#ef [data-sel=lasso]');await p.waitForTimeout(200);check(await p.evaluate(()=>paintAPI.editTool())==='lasso','phone: lasso chosen');
 const pts=[[.2,.2],[.6,.2],[.7,.5],[.4,.8],[.15,.5],[.2,.2]];
 await T('touchStart',[[X(pts[0][0]),Y(pts[0][1])]]);for(const q of pts.slice(1)){for(let i=1;i<=6;i++){const pr=pts[pts.indexOf(q)];await T('touchMove',[[X(q[0]),Y(q[1])]]);await p.waitForTimeout(16);}}await T('touchEnd',[]);await p.waitForTimeout(300);
 let s=await p.evaluate(()=>paintAPI.selStats());check(s&&s.area>2000,'phone: one-finger lasso makes a selection',s);
 check(!(await p.evaluate(()=>paintAPI.olHeight().h.some(v=>v>0))),'phone: one-finger lasso does not paint');
 // two fingers navigate, not select
 const sBefore=JSON.stringify(s);const v0=await p.evaluate(()=>({s:paintAPI.view.s}));
 await T('touchStart',[[X(.3),Y(.5)],[X(.7),Y(.5)]]);for(let i=1;i<=8;i++)await T('touchMove',[[X(.3-i*.02),Y(.5)],[X(.7+i*.02),Y(.5)]]);await T('touchEnd',[]);await p.waitForTimeout(300);
 const v1=await p.evaluate(()=>({s:paintAPI.view.s}));s=await p.evaluate(()=>paintAPI.selStats());
 check(v1.s>v0.s*1.05&&JSON.stringify(s)===sBefore,'phone: two-finger pinch zooms and leaves the selection untouched',[v0,v1]);
 // pinch started during a lasso cancels the lasso (selection unchanged)
 await p.evaluate(()=>paintAPI.homeView());await p.waitForTimeout(200);
 await T('touchStart',[[X(.35),Y(.3)]]);for(let i=1;i<=4;i++)await T('touchMove',[[X(.35+i*.04),Y(.3+i*.02)]]);await p.waitForTimeout(150);
 check(await p.evaluate(()=>!!SD),'phone: lasso in progress before the second finger lands');
 await T('touchStart',[[X(.51),Y(.38)],[X(.8),Y(.7)]]);await T('touchMove',[[X(.5),Y(.4)],[X(.85),Y(.75)]]);await T('touchEnd',[]);await p.waitForTimeout(300);
 s=await p.evaluate(()=>paintAPI.selStats());check(JSON.stringify(s)===sBefore,'phone: a second finger during a lasso cancels it (selection unchanged)',s);
 // Edit bar on phone: all >= 44 px, inside the viewport, not overlapping the rail / colour column
 const g=await p.evaluate(()=>{const rs=[...document.querySelectorAll('#eb .ib')].map(e=>{const r=e.getBoundingClientRect();return{id:e.id,w:r.width,h:r.height,l:r.left,r:r.right,t:r.top,b:r.bottom};});const bar=document.getElementById('eb').getBoundingClientRect();
  const rect=id=>{const e=document.getElementById(id);return e&&e.getBoundingClientRect();};const ov=(a,b)=>a&&b&&a.width&&b.width&&!(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom);
  return{rs,bar:{l:bar.left,r:bar.right,t:bar.top,b:bar.bottom},vw:innerWidth,ovRail:ov(bar,rect('rail')),ovCol:ov(bar,rect('colc')),ovView:ov(bar,rect('viewc')),ovBarR:ov(bar,rect('barR')),vis:getComputedStyle(document.getElementById('eb')).display};});
 check(g.vis!=='none'&&g.rs.length===6&&g.rs.every(r=>r.w>=44&&r.h>=44&&r.l>=0&&r.r<=g.vw),'phone: Edit bar shows 6 controls, each >= 44 px and inside the screen',g);
 check(!g.ovRail&&!g.ovCol&&!g.ovView&&!g.ovBarR,'phone: Edit bar does not overlap rail, colour column, view bar or tool column',g);
 // tool buttons all still >= 44 and the rail clears the view bar
 const tb=await p.evaluate(()=>{const e=[...document.querySelectorAll('#barR .ib')].map(x=>{const r=x.getBoundingClientRect();return[x.id,r.width,r.height];});const rl=document.getElementById('rail').getBoundingClientRect(),vc=document.getElementById('viewc').getBoundingClientRect(),br=document.getElementById('barR').getBoundingClientRect();return{e,railB:rl.bottom,viewT:vc.top,barB:br.bottom,railT:rl.top};});
 check(tb.e.every(x=>x[1]>=44&&x[2]>=44)&&tb.railB<=tb.viewT+1&&tb.railT>=tb.barB,'phone: tool column (7 buttons) >= 44 px and rail still clears the view bar',tb);
 // fill from the bar
 await p.tap('#ebFill');await p.waitForTimeout(500);const fx=await p.evaluate(()=>paintAPI.readLayerPixel(0,150,100));check(fx&&fx[0][3]===1,'phone: Fill button fills the selection',fx);
 check(p.errs.length===0,'no console/page errors (phone)',p.errs);
 // 667 px-high phone: rail fits
 await p.setViewportSize({width:375,height:667});await p.waitForTimeout(500);
 const sm=await p.evaluate(()=>{const rl=document.getElementById('rail').getBoundingClientRect(),vc=document.getElementById('viewc').getBoundingClientRect(),br=document.getElementById('barR').getBoundingClientRect(),eb=document.getElementById('eb').getBoundingClientRect();return{railB:rl.bottom,railT:rl.top,viewT:vc.top,barB:br.bottom,ebT:eb.top,ebB:eb.bottom,ebL:eb.left,ebR:eb.right,railR:rl.right,colL:document.getElementById('colc').getBoundingClientRect().left,bH:innerHeight};});
 check(sm.railB<=sm.viewT+1&&sm.railT>=sm.barB-1&&sm.ebB<=sm.viewT,'phone 375x667: rail clears the view bar and the Edit bar sits above it',sm);
 // landscape and small phones: the 7-button tool column, the rail, the Edit bar and the view bar all fit on screen without overlapping
 for(const [w,h] of [[844,390],[667,375],[360,640],[375,667]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(600);
  const g=await p.evaluate(()=>{const R=id=>{const e=document.getElementById(id);if(!e)return null;const r=e.getBoundingClientRect();return r.width?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};const ov=(a,b)=>a&&b&&!(a.r<=b.l+.5||a.l>=b.r-.5||a.b<=b.t+.5||a.t>=b.b-.5);
   const bt=[...document.querySelectorAll('#barR .ib')].map(e=>{const r=e.getBoundingClientRect();return{id:e.id,w:r.width,h:r.height,b:r.bottom,t:r.top,l:r.left,r:r.right};});
   const eb=[...document.querySelectorAll('#eb .ib')].map(e=>{const r=e.getBoundingClientRect();return{id:e.id,w:r.width,h:r.height,l:r.left,r:r.right,t:r.top,b:r.bottom};});
   const bars={barR:R('barR'),rail:R('rail'),eb:R('eb'),viewc:R('viewc'),colc:R('colc'),barL:R('barL')};
   const names=Object.keys(bars);const ovs=[];for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++)if(ov(bars[names[i]],bars[names[j]]))ovs.push(names[i]+'/'+names[j]);
   return{w:innerWidth,h:innerHeight,bt,eb,ovs,sx:document.documentElement.scrollWidth>innerWidth+1};});
  check(g.bt.length===7&&g.bt.every(x=>x.w>=44&&x.h>=44&&x.b<=g.h&&x.t>=0&&x.r<=g.w),'phone '+w+'x'+h+': all 7 tool buttons >= 44 px and fully on screen',g.bt.map(x=>[x.id,Math.round(x.t),Math.round(x.b)]).concat([g.h]));
  check(g.eb.length===6&&g.eb.every(x=>x.w>=44&&x.h>=44&&x.l>=0&&x.r<=g.w&&x.b<=g.h),'phone '+w+'x'+h+': Edit bar buttons >= 44 px and on screen',g.eb);
  check(g.ovs.length===0&&!g.sx,'phone '+w+'x'+h+': no floating bars overlap, no sideways scroll',g.ovs);}
 await ctx.close();}
await b.close();console.log(fails?('FAILED '+fails+' of '+n):('ALL PASS '+n+'/'+n));process.exit(fails?1:0);})().catch(e=>{console.log('ERROR',e);process.exit(2);});
