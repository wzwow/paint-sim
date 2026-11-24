// v0.46 clear water / clear medium brush (the clear swatch: no pigment). Exit 0 = pass. (test-clear.js is the older v0.34 Clear-layer test.)
// Numeric, on a 360x360 canvas via paintAPI.stroke (Playwright + SwiftShader, headless):
//  W  dried Ultramarine watercolour band, two clear-water passes across it, dried again: the crossed part is lighter (pigment lifted),
//     the band's edge contrast there drops (softened), the untouched part is unchanged, v0.45 lifted clearly less.
//  O  thick oil band (wet), two clear-medium passes: crossed part flatter (height) and smoother (ridge roughness), edge blended, hue kept.
//  G  thinned acrylic glaze, two clear-medium passes: crossed part lighter / more transparent, hue kept.
//  B  clear brush on blank paper (watercolour, dried) and blank canvas (oil): no colour added.
//  UI desktop + phone: the water-drop button in the colour column toggles clear on/off (back to the previous colour), W key does the same,
//     label says Clear water / Clear medium by medium, help lists W. Writes before/after images to screenshot-v0.46-*.png.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const NEW=process.argv[2]||'index.html',OLD=process.argv[3]||'index-v0.45.html';
const url=f=>(/^(https?|file):/.test(f)?f:'file://'+path.resolve(__dirname,f));
let fails=0;const check=(c,m,x)=>{console.log((c?'PASS ':'FAIL ')+m+(x===undefined?'':' '+JSON.stringify(x)));if(!c)fails++;};
const GL=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const save=(f,u)=>fs.writeFileSync(path.join(__dirname,f),Buffer.from(u.split(',')[1],'base64'));
async function scene(b,file,sc){const p=await (await b.newContext({viewport:{width:900,height:700}})).newPage();const errs=[];
 p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto(url(file)+'?simfull=1&welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(300);
 const r=await p.evaluate((sc)=>{const A=paintAPI;A.newCanvas(360,360);A.pause(true);
  const ln=(x0,y0,x1,y1,n,pr=.7)=>{const a=[];for(let i=0;i<=n;i++)a.push([x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,pr]);return a;};
  const img=k=>{const cv=A.exportData(k||'flat')[0][1];const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const x=c.getContext('2d');x.drawImage(cv,0,0);return{d:x.getImageData(0,0,c.width,c.height).data,W:c.width,H:c.height,url:c.toDataURL('image/png')};};
  const avg=(I,x0,x1,y0,y1)=>{let s=[0,0,0],n=0;for(let y=Math.floor(y0*I.H);y<y1*I.H;y++)for(let x=Math.floor(x0*I.W);x<x1*I.W;x++){const i=4*(y*I.W+x);s[0]+=I.d[i];s[1]+=I.d[i+1];s[2]+=I.d[i+2];n++;}return s.map(v=>v/n);};
  const maxDev=(I,J)=>{let m=0,s=0,n=0;for(let i=0;i<I.d.length;i+=4){const d=Math.max(Math.abs(I.d[i]-J.d[i]),Math.abs(I.d[i+1]-J.d[i+1]),Math.abs(I.d[i+2]-J.d[i+2]));m=Math.max(m,d);s+=d;n++;}return{max:m,mean:s/n};};
  // edge contrast: per column, the largest step between neighbouring rows across the band's upper edge
  const edge=(I,x0,x1)=>{let g=0,n=0;for(let x=Math.floor(x0*I.W);x<x1*I.W;x++){let mx=0;for(let y=Math.floor(.25*I.H);y<.5*I.H;y++){const a=I.d[4*(y*I.W+x)],c=I.d[4*((y+1)*I.W+x)];mx=Math.max(mx,Math.abs(a-c));}g+=mx;n++;}return g/n;};
  const hm=(o,x0,x1,y0,y1)=>{let s=0,n=0;for(let y=Math.floor(y0*o.H);y<y1*o.H;y++)for(let x=Math.floor(x0*o.W);x<x1*o.W;x++){s+=o.h[y*o.W+x];n++;}return s/n;};
  const rough=(o,x0,x1,y0,y1)=>{let s=0,n=0;for(let y=Math.floor(y0*o.H)+2;y<y1*o.H-2;y++)for(let x=Math.floor(x0*o.W)+2;x<x1*o.W-2;x++){let m=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)m+=o.h[(y+dy)*o.W+x+dx];s+=Math.abs(o.h[y*o.W+x]-m/25);n++;}return s/n;};
  const out={};const MID=[.4,.6,.42,.5],SIDE=[.1,.25,.42,.5],MIDN=[.45,.55,.42,.5];
  if(sc==='W'){A.setMed('water');A.setSize(70);A.setHex('#1f3a93');for(let j=0;j<2;j++)A.stroke(ln(.1,.42+j*.08,.9,.42+j*.08,24),.7);A.setEvapMul(20);A.step(800);A.setEvapMul(1);A.dryAll();A.step(2);
   const I0=img();out.b={mid:avg(I0,...MID),side:avg(I0,...SIDE),eM:edge(I0,.42,.58),eS:edge(I0,.1,.25)};out.u0=I0.url;
   A.selectPig(0);A.setSize(60);for(let k=0;k<2;k++)A.stroke(ln(.5,.1,.5,.9,24),.7);A.step(200);out.uw=img().url;
   A.setEvapMul(20);A.step(800);A.setEvapMul(1);A.dryAll();A.step(2);
   const I1=img();out.a={mid:avg(I1,...MID),side:avg(I1,...SIDE),eM:edge(I1,.42,.58),eS:edge(I1,.1,.25)};out.u1=I1.url;}
  else if(sc==='B'){A.setMed('water');const I0=img();A.selectPig(0);A.setSize(60);for(let k=0;k<3;k++)A.stroke(ln(.2,.2+k*.25,.8,.25+k*.25,24),.7);A.setEvapMul(20);A.step(600);A.setEvapMul(1);A.dryAll();A.step(2);
   out.water=maxDev(I0,img());A.clear&&A.clear();A.newCanvas(360,360);A.pause(true);A.setMedium(1,'oil');const J0=img();A.selectPig(0);for(let k=0;k<3;k++)A.stroke(ln(.2,.2+k*.25,.8,.25+k*.25,24),.8);A.step(40);out.oil=maxDev(J0,img());}
  else{if(sc==='G')A.setMedium(.42,'acrylic');else A.setMedium(1,'oil');A.setSize(60);A.setHex('#c8452a');for(let j=0;j<2;j++)A.stroke(ln(.1,.42+j*.08,.9,.42+j*.08,24),.8);A.step(20);
   const I0=img();out.b={mid:avg(I0,...MID),side:avg(I0,...SIDE),eM:edge(I0,.42,.58),eS:edge(I0,.1,.25)};out.u0=I0.url;out.l0=img('lit').url;
   A.selectPig(0);A.setSize(60);for(let k=0;k<2;k++)A.stroke(ln(.5,.1,.5,.9,24),.8);A.step(120);
   const H1=A.olHeight();const I1=img();out.a={mid:avg(I1,...MID),side:avg(I1,...SIDE),eM:edge(I1,.42,.58),eS:edge(I1,.1,.25),hM:hm(H1,...MIDN),hS:hm(H1,...SIDE),rM:rough(H1,...MIDN),rS:rough(H1,...SIDE),nan:H1.nan};out.u1=I1.url;out.l1=img('lit').url;}
  return out;},sc);
 await p.context().close();r.errs=errs;return r;}
const hue=c=>{const[r,g,b]=c.map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(d<1e-6)return 0;let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return(h*60+360)%360;};
const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
async function compose(b,urls,file,gap=10){const p=await (await b.newContext()).newPage();const u=await p.evaluate(async([urls,gap])=>{const ims=await Promise.all(urls.map(s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;})));
 const W=ims.reduce((a,i)=>a+i.width,0)+gap*(ims.length-1),H=Math.max(...ims.map(i=>i.height));const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);let x=0;for(const i of ims){g.drawImage(i,x,0);x+=i.width+gap;}return c.toDataURL('image/png');},[urls,gap]);
 save(file,u);await p.context().close();}
(async()=>{const b=await chromium.launch({args:GL});const only=process.env.ONLY?process.env.ONLY.split(','):null;const want=k=>!only||only.includes(k);
 if(want('W')){const n=await scene(b,NEW,'W');const o=await scene(b,OLD,'W');
  console.log('W new',JSON.stringify({b:n.b,a:n.a}));console.log('W old',JSON.stringify({b:o.b,a:o.a}));
  const lift=lum(n.a.mid)-lum(n.b.mid),liftO=lum(o.a.mid)-lum(o.b.mid);
  check(lift>=12,'watercolour: clear water lifts dried pigment (crossed part lighter by >=12 lum)',{lift:+lift.toFixed(1)});
  check(lift>liftO*1.5+3,'watercolour: lifts clearly more than v0.45 clear water',{lift:+lift.toFixed(1),v045:+liftO.toFixed(1)});
  check(n.a.eM<n.a.eS*.4,'watercolour: band edge softened where re-wet (edge contrast < 40% of untouched)',{eM:+n.a.eM.toFixed(1),eS:+n.a.eS.toFixed(1)});
  check(Math.abs(lum(n.a.side)-lum(n.b.side))<1,'watercolour: untouched part unchanged',{b:n.b.side,a:n.a.side});
  check(Math.abs(hue(n.a.mid)-hue(n.b.mid))<8,'watercolour: lifted area keeps its hue',{b:+hue(n.b.mid).toFixed(1),a:+hue(n.a.mid).toFixed(1)});
  check(!n.errs.length,'no page errors (W)',n.errs);
  await compose(b,[n.u0,n.uw,n.u1],'screenshot-v0.46-clearwater-before-after.png');await compose(b,[o.u1,n.u1],'screenshot-v0.46-clearwater-v045-vs-v046.png');}
 if(want('O')){const n=await scene(b,NEW,'O');console.log('O',JSON.stringify({b:n.b,a:n.a}));
  check(n.a.hM<n.a.hS*.75,'oil: clear medium thins the paint (height < 75% of untouched)',{hM:+n.a.hM.toFixed(2),hS:+n.a.hS.toFixed(2)});
  check(n.a.rM<n.a.rS*.75,'oil: ridges softened (roughness < 75% of untouched)',{rM:+n.a.rM.toFixed(3),rS:+n.a.rS.toFixed(3)});
  check(n.a.eM<n.a.eS*.4,'oil: band edge blended where worked (edge contrast < 40%)',{eM:+n.a.eM.toFixed(1),eS:+n.a.eS.toFixed(1)});
  check(Math.abs(hue(n.a.mid)-hue(n.b.mid))<4,'oil: no colour added, hue kept',{b:+hue(n.b.mid).toFixed(1),a:+hue(n.a.mid).toFixed(1)});
  check(!n.a.nan&&!n.errs.length,'no NaN / page errors (O)',{nan:n.a.nan,e:n.errs});
  await compose(b,[n.l0,n.l1],'screenshot-v0.46-clearmedium-oil-before-after.png');}
 if(want('G')){const n=await scene(b,NEW,'G');console.log('G',JSON.stringify({b:n.b,a:n.a}));
  const dl=(lum(n.a.mid)-lum(n.b.mid))-(lum(n.a.side)-lum(n.b.side));
  check(dl>=10,'acrylic glaze: clear medium makes it more transparent (crossed part gets lighter by >=10 lum, relative to untouched)',{dl:+dl.toFixed(1)});
  check(Math.abs(hue(n.a.mid)-hue(n.b.mid))<6,'acrylic glaze: hue kept',{b:+hue(n.b.mid).toFixed(1),a:+hue(n.a.mid).toFixed(1)});
  check(!n.errs.length,'no page errors (G)',n.errs);
  await compose(b,[n.u0,n.u1],'screenshot-v0.46-clearmedium-glaze-before-after.png');}
 if(want('B')){const n=await scene(b,NEW,'B');console.log('B',JSON.stringify(n));
  check(n.water.mean<.5&&n.water.max<=12,'clear water on blank paper adds no colour (dried)',n.water);
  check(n.oil.mean<1.5&&n.oil.max<=30,'clear medium on blank canvas adds no colour (only a faint wet sheen)',n.oil);
  check(!n.errs.length,'no page errors (B)',n.errs);}
 if(want('UI')){const shots={};
  for(const [vp,ctxo] of [['desktop',{viewport:{width:1440,height:900}}],['phone',{viewport:{width:412,height:915},deviceScaleFactor:2,isMobile:true,hasTouch:true}]]){
   const ctx=await b.newContext(ctxo);const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(''+e));
   await p.goto(url(NEW)+'?welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(900);
   await p.evaluate(()=>{const w=document.getElementById('wc');if(w&&!w.hidden){const x=w.querySelector('button');x&&x.click();}if(document.getElementById('panel').classList.contains('open'))document.getElementById('dClose').click();});await p.waitForTimeout(300);
   const S=()=>p.evaluate(()=>{const e=document.getElementById('qClr'),r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return{w:r.width,h:r.height,hit:!!h&&(h===e||e.contains(h)),on:e.classList.contains('on'),ap:e.getAttribute('aria-pressed'),clr:paintAPI.isClr(),pn:document.getElementById('pn').textContent,col:document.getElementById('col').value,svg:!!e.querySelector('svg'),tip:e.dataset.tip||''};});
   let s=await S();const minS=vp==='phone'?44:22;
   check(s.w>=minS&&s.h>=minS&&s.hit&&s.svg&&!s.on&&!s.clr&&/\(W\)/.test(s.tip),vp+': clear button visible in the colour column (drop icon, tooltip with W), off at start',s);
   const col0=s.col;await p.click('#qClr');await p.waitForTimeout(500);s=await S();check(s.on&&s.ap==='true'&&s.clr&&s.pn==='Clear water','click: clear water on (button shows on)',s);
   if(vp==='desktop'){await p.mouse.click(5,450);await p.keyboard.press('w');await p.waitForTimeout(500);s=await S();check(!s.on&&!s.clr&&s.col===col0&&s.pn!=='Clear water','W: back to the previous colour',{s,col0});
    await p.keyboard.press('w');await p.waitForTimeout(400);s=await S();check(s.clr&&s.on,'W again: clear on',s);
    await p.evaluate(()=>paintAPI.setMed('oil'));await p.waitForTimeout(500);s=await S();check(s.clr&&s.pn==='Clear medium','label says Clear medium for oil',s);
    await p.evaluate(()=>paintAPI.setMed('water'));await p.waitForTimeout(400);s=await S();check(s.pn==='Clear water','and Clear water again for watercolour',s);
    const hk=await p.evaluate(()=>!!document.querySelector('#hKeys tr[data-k="clearbrush"]')&&/W/.test(document.querySelector('#hKeys tr[data-k="clearbrush"] kbd').textContent));check(hk,'help lists the W shortcut');
    await p.click('#qClr');await p.waitForTimeout(400);s=await S();check(!s.clr&&!s.on,'click again: clear off',s);}
   else{await p.click('#qClr');await p.waitForTimeout(400);s=await S();check(!s.clr&&!s.on&&s.col===col0,'tap again: back to the colour',s);}
   // painted demo, shown in the real UI: dried wash, then a clear-water pass lifting through it
   await p.evaluate(()=>{const A=paintAPI;A.newCanvas(480,360);A.pause(true);A.setMed('water');A.setSize(46);A.selectPig(1);
    const ln=(x0,y0,x1,y1,n,pr=.7)=>{const a=[];for(let i=0;i<=n;i++)a.push([x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,pr]);return a;};
    for(let j=0;j<3;j++)A.stroke(ln(.08,.35+j*.1,.92,.35+j*.1,24),.7);A.setEvapMul(20);A.step(500);A.setEvapMul(1);A.dryAll();A.step(2);A.render&&A.render();});
   if(vp==='desktop')await p.mouse.move(700,880);await p.waitForTimeout(400);const sb=await p.screenshot();
   await p.evaluate(()=>{const A=paintAPI;const ln=(x0,y0,x1,y1,n,pr=.7)=>{const a=[];for(let i=0;i<=n;i++)a.push([x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,pr]);return a;};
    document.getElementById('qClr').click();A.setSize(40);A.stroke(ln(.3,.15,.45,.85,24),.7);A.stroke(ln(.62,.15,.7,.85,24),.7);A.setEvapMul(20);A.step(500);A.setEvapMul(1);A.dryAll();A.step(2);A.render&&A.render();});
   await p.waitForTimeout(500);const sa=await p.screenshot();shots[vp]=[sb,sa];check(!errs.length,vp+': no page errors',errs);await ctx.close();}
  await compose(b,shots.desktop.map(x=>'data:image/png;base64,'+x.toString('base64')),'screenshot-v0.46-clear-desktop-before-after.png',16);
  await compose(b,shots.phone.map(x=>'data:image/png;base64,'+x.toString('base64')),'screenshot-v0.46-clear-phone-before-after.png',16);}
 await b.close();console.log(fails?`${fails} FAILED`:'ALL PASS');process.exit(fails?1:0);})();
