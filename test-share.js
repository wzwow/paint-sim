// v0.41 Share: toolbar button + Ctrl+Shift+S open a Share dialog; PNG picture with editable project embedded (chunk mpNt);
// reopening that PNG (Open project file picker / openAnyProject) restores layers + pixels; untick = picture only; plain PNG refused politely;
// dialog fits the screen on desktop + mobile; Download gives .png; zero console/page errors. Exit 0 pass / 1 fail.
const {chromium}=require('playwright');const fs=require('fs');
const BASE=(process.argv[2]||('file://'+__dirname+'/index.html'));
let fails=0;const check=(c,m,x)=>{console.log((c?'PASS ':'FAIL ')+m+(c||x===undefined?'':' '+JSON.stringify(x)));if(!c)fails++;};
const sig=p=>p.evaluate(()=>{const c=paintAPI.exportData('flat')[0][1];const x=document.createElement('canvas');x.width=128;x.height=Math.round(128*c.height/c.width);const g=x.getContext('2d');g.drawImage(c,0,0,x.width,x.height);
 const d=g.getImageData(0,0,x.width,x.height).data;const bg=[d[0],d[1],d[2]];let ink=0;const v=[];for(let i=0;i<d.length;i+=4){const df=Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2]);if(df>30)ink++;v.push(d[i],d[i+1],d[i+2]);}return{ink:ink/(d.length/4),v,layers:paintAPI.layers().map(l=>l.name)};});
const mad=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/a.length;};
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for(const vp of [{name:'desktop',o:{viewport:{width:1440,height:900},acceptDownloads:true}},{name:'mobile',o:{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,acceptDownloads:true}}]){
 const ctx=await b.newContext(vp.o);const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error'&&!/ReadPixels/.test(m.text()))errs.push(m.text());});
 const T=s=>vp.name+' · '+s;const mob=vp.name==='mobile';
 await p.goto(BASE+'?welcome=0');await p.waitForFunction(()=>window.paintAPI&&paintAPI.openShare,null,{timeout:30000});await p.waitForTimeout(1500);
 const box=await p.evaluate(()=>{const r=document.getElementById('c').getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};});const cx=box.x+box.w/2,cy=box.y+box.h/2;
 if(mob){const cdp=await ctx.newCDPSession(p);const tp=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,force:.6}]});
  await tp('touchStart',cx-120,cy);for(let i=1;i<=30;i++){await tp('touchMove',cx-120+i*8,cy+Math.sin(i/5)*30);await p.waitForTimeout(16);}await tp('touchEnd');}
 else{await p.mouse.move(cx-200,cy);await p.mouse.down();for(let i=1;i<=40;i++){await p.mouse.move(cx-200+i*10,cy+Math.sin(i/6)*40);await p.waitForTimeout(16);}await p.mouse.up();}
 await p.waitForTimeout(2500);const a=await sig(p);check(a.ink>.005,T('stroke painted'),a.ink);
 // button visible and opens dialog
 const btn=await p.evaluate(()=>{const e=document.getElementById('tShare'),r=e.getBoundingClientRect();return{w:r.width,h:r.height,in:r.left>=0&&r.right<=innerWidth&&r.top>=0,hit:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('#tShare')!==null};});
 check(btn.w>=24&&btn.in&&btn.hit,T('Share button visible, on screen and clickable'),btn);
 await p.click('#tShare');await p.waitForFunction(()=>paintAPI.shareReady(),null,{timeout:30000}).catch(()=>{});
 const d=await p.evaluate(()=>{const g=document.getElementById('dlgShr'),r=g.getBoundingClientRect(),im=document.getElementById('shPrev');return{open:g.open,in:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,img:im.naturalWidth>0||!!im.src,info:document.getElementById('shInfo').textContent};});
 check(d.open&&d.in&&d.img&&/PNG/.test(d.info)&&/keep painting/.test(d.info),T('Share dialog open, fits the screen, shows preview + editable-copy note'),d);
 await p.screenshot({path:'screenshot-v0.41-share-'+vp.name+'.png'});
 const f=await p.evaluate(async()=>{const fl=paintAPI.shareFile();const b=new Uint8Array(await fl.arrayBuffer());const pj=paintAPI.pngProject(b);
  const ok=await new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth>0);i.onerror=()=>r(false);i.src=URL.createObjectURL(fl);});return{name:fl.name,type:fl.type,size:b.length,pj:pj?pj.length:0,decodes:ok};});
 check(/\.png$/.test(f.name)&&f.type==='image/png'&&f.pj>100&&f.decodes,T('shared file is a valid PNG with the editable project inside ('+(f.size/1e3).toFixed(0)+' kB, project '+(f.pj/1e3).toFixed(0)+' kB)'),f);
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#shDl')]);
 let dlPath=null;if(dl){dlPath='/tmp/share-'+vp.name+'.png';await dl.saveAs(dlPath);}
 check(dl&&/\.png$/.test(dl.suggestedFilename())&&!(await p.evaluate(()=>paintAPI.shareOpen())),T('Download saves a .png and closes the dialog'),dl&&dl.suggestedFilename());
 // picture only
 await p.keyboard.press('Control+Shift+S');await p.waitForFunction(()=>paintAPI.shareReady(),null,{timeout:30000}).catch(()=>{});
 await p.click('#shEd');await p.waitForTimeout(200);await p.waitForFunction(()=>paintAPI.shareReady(),null,{timeout:30000}).catch(()=>{});
 const f2=await p.evaluate(async()=>{const fl=paintAPI.shareFile();const b=new Uint8Array(await fl.arrayBuffer());return{pj:!!paintAPI.pngProject(b),info:document.getElementById('shInfo').textContent};});
 check(!f2.pj&&/Picture only/.test(f2.info),T('unticking gives a picture-only PNG'),f2);
 await p.keyboard.press('Escape');await p.waitForTimeout(250);check(!(await p.evaluate(()=>paintAPI.shareOpen())),T('Esc closes Share'));
 await p.evaluate(()=>document.getElementById('shEd').checked=true);
 // reopen the shared PNG via Open project file picker
 await p.evaluate(()=>paintAPI.clearAllLayers&&paintAPI.clearAllLayers(true));await p.waitForTimeout(800);const c0=await sig(p);
 if(dlPath){const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}).catch(()=>null),p.evaluate(()=>document.getElementById('bOpenP').click())]);
  if(fc){await fc.setFiles(dlPath);await p.waitForTimeout(3000);}}
 const r=await sig(p);const m=mad(a.v,r.v);
 check(r.ink>.005&&Math.abs(r.ink-a.ink)<=Math.max(.01,a.ink*.15)&&m<4&&JSON.stringify(r.layers)===JSON.stringify(a.layers),T('opening the shared PNG restores the painting (cleared ink '+c0.ink.toFixed(3)+', reopened '+r.ink.toFixed(3)+' vs '+a.ink.toFixed(3)+', diff '+m.toFixed(2)+')'),{layers:[a.layers,r.layers]});
 // plain PNG refused politely
 const plain=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=c.height=8;const bl=await new Promise(r=>c.toBlob(r,'image/png'));try{await paintAPI.openAnyProject(await bl.arrayBuffer());return'opened';}catch(e){return e.message;}});
 check(/no editable copy/.test(plain),T('a plain PNG gives a clear "no editable copy" message'),plain);
 check(errs.length===0,T('no console/page errors'),errs);await ctx.close();}
await b.close();console.log(fails?'FAILURES: '+fails:'ALL PASS');process.exit(fails?1:0);})().catch(e=>{console.error(e);process.exit(2);});
