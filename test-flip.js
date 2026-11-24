// v0.45 view flip (mirror check): H / Shift+H and view-bar buttons next to rotate; strokes land under the pointer while flipped;
// the painting and exports are never mirrored; same buttons in the same order on desktop and phone (incl. <=400px wide). Exit 0 = pass.
const {chromium}=require('playwright');const path=require('path');
const URL=process.argv[2]||('file://'+path.resolve(__dirname,'index.html'));
const MOB={deviceScaleFactor:2,hasTouch:true,isMobile:true};
let fails=0;const check=(c,m,x)=>{console.log((c?'PASS ':'FAIL ')+m+(c?'':' '+JSON.stringify(x===undefined?'':x)));if(!c)fails++;};
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const prep=async p=>{await p.goto(URL);await p.waitForFunction(()=>window.paintAPI,null,{timeout:60000});await p.waitForTimeout(900);
 await p.evaluate(()=>{const w=document.getElementById('wc');if(w&&!w.hidden){const x=w.querySelector('button');x&&x.click();}if(document.getElementById('panel').classList.contains('open'))document.getElementById('dClose').click();});await p.waitForTimeout(400);};
const order=p=>p.evaluate(()=>[...document.querySelectorAll('#viewc>button')].filter(e=>e.offsetWidth>0).map(e=>e.id));
let deskOrder;
// ---- desktop: toggles, stroke under the pointer, export not mirrored
{const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(''+e));await prep(p);
 deskOrder=await order(p);const i=deskOrder.indexOf('vFH');
 check(i>0&&deskOrder[i+1]==='vFV'&&['vRL','vRR','rotv'].every(x=>deskOrder.indexOf(x)>-1&&deskOrder.indexOf(x)<i)&&i-deskOrder.indexOf('rotv')===1,'flip buttons sit right after the rotate buttons',deskOrder);
 const st=()=>p.evaluate(()=>({fh:document.body.classList.contains('fh'),fv:document.body.classList.contains('fv'),bh:document.getElementById('vFH').classList.contains('on'),ah:document.getElementById('vFH').getAttribute('aria-pressed'),bv:document.getElementById('vFV').classList.contains('on'),tf:getComputedStyle(document.getElementById('c')).transform}));
 await p.click('#vFH');let s=await st();check(s.fh&&s.bh&&s.ah==='true'&&/matrix\(-1/.test(s.tf),'horizontal flip button turns on (mirrors the view, button shows on)',s);
 await p.click('#vFV');s=await st();check(s.fh&&s.fv&&s.bv,'vertical flip button turns on too',s);
 await p.click('#vFV');s=await st();check(s.fh&&!s.fv&&!s.bv,'vertical flip button turns off',s);
 // stroke on the LEFT part of the sheet while mirrored left-right
 await p.keyboard.press('g');await p.evaluate(()=>{paintAPI.setSize&&paintAPI.setSize(40);const r=document.getElementById('phard');if(r){r.value=1;r.dispatchEvent(new Event('input',{bubbles:true}));}});
const exLR=()=>p.evaluate(()=>{const c=paintAPI.exportData('flat',false)[0][1];const g=c.getContext('2d');const d=g.getImageData(0,0,c.width,c.height).data;let L=0,R=0;for(let yy=0;yy<c.height;yy+=2)for(let xx=0;xx<c.width;xx+=2){const i=(yy*c.width+xx)*4;const dk=d[i+3]>0?(255-(d[i]+d[i+1]+d[i+2])/3)*d[i+3]/255:0;if(xx<c.width/2)L+=dk;else R+=dk;}return{L,R};});
 const ex0=await exLR();
 const sh=await p.evaluate(()=>paintAPI.sheetRect());const y=(sh.top+sh.bottom)/2,x0=sh.left+(sh.right-sh.left)*.15,x1=sh.left+(sh.right-sh.left)*.35;
 await p.mouse.move(x0,y);await p.mouse.down();for(let k=1;k<=20;k++){await p.mouse.move(x0+(x1-x0)*k/20,y+Math.sin(k)*3);await p.waitForTimeout(16);}await p.mouse.up();await p.waitForTimeout(700);
 const lum=async(cx,cy)=>{const buf=await p.screenshot({clip:{x:cx-20,y:cy-8,width:40,height:16}});return p.evaluate(async b64=>{const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let t=0;for(let i=0;i<d.length;i+=4)t+=d[i]+d[i+1]+d[i+2];return t/(d.length/4)/3;},buf.toString('base64'));};
 const mx=(x0+x1)/2,mirror=sh.left+sh.right-mx;
 const under=await lum(mx,y),opp=await lum(mirror,y);check(under<opp-8,'stroke shows under the pointer while flipped',{under,opp});
 // export: the painting itself is not mirrored -> the mark is on the RIGHT of the exported picture
 const ex1=await exLR(),ex={dL:ex1.L-ex0.L,dR:ex1.R-ex0.R};
 check(ex.dR>1000&&ex.dR>Math.abs(ex.dL)*5,'export is not mirrored (mark is where it is in the painting)',ex);
 await p.click('#vFH');s=await st();check(!s.fh&&!s.bh&&s.tf==='none','flip off restores the normal view',s);
 await p.waitForTimeout(300);const u2=await lum(mx,y),o2=await lum(mirror,y);check(o2<u2-8,'with flip off the mark shows on the other side (it was really painted there)',{u2,o2});
 const ex2=await p.evaluate(()=>{const c=paintAPI.exportData('flat',false)[0][1];return c.width+'x'+c.height;});check(!!ex2,'export still works',ex2);
 await p.keyboard.press('h');s=await st();check(s.fh,'H mirrors left-right',s);await p.keyboard.press('Shift+H');s=await st();check(s.fv,'Shift+H flips upside down',s);await p.keyboard.press('h');await p.keyboard.press('Shift+H');s=await st();check(!s.fh&&!s.fv,'H / Shift+H again turn it off',s);
 // vertical flip: stroke still under the pointer
 await p.keyboard.press('Shift+H');const yt=sh.top+(sh.bottom-sh.top)*.2,xm=(sh.left+sh.right)/2;await p.mouse.move(xm-40,yt);await p.mouse.down();for(let k=1;k<=16;k++){await p.mouse.move(xm-40+80*k/16,yt);await p.waitForTimeout(16);}await p.mouse.up();await p.waitForTimeout(700);
 const uv=await lum(xm,yt),ov=await lum(xm,sh.top+sh.bottom-yt);check(uv<ov-8,'upside-down flip: stroke shows under the pointer',{uv,ov});await p.keyboard.press('Shift+H');
 await p.screenshot({path:'screenshot-v0.45-flip-desktop.png'});
 check(!errs.length,'no page errors (desktop)',errs);await ctx.close();}
// ---- phones: same buttons, same order, row fits
for(const [w,h] of [[390,844],[360,780],[412,915],[844,390]]){const ctx=await b.newContext(Object.assign({viewport:{width:w,height:h}},MOB));const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(''+e));await prep(p);
 const o=await order(p);check(JSON.stringify(o)===JSON.stringify(deskOrder),w+'x'+h+' phone canvas controls = desktop set and order',{o,deskOrder});
 const fit=await p.evaluate(()=>{const bs=[...document.querySelectorAll('#viewc>button')].filter(e=>e.offsetWidth>0).map(e=>e.getBoundingClientRect());const v=document.getElementById('viewc').getBoundingClientRect();
  return{min:Math.min(...bs.map(r=>Math.min(r.width,r.height))),inV:bs.every(r=>r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight),ov:document.documentElement.scrollWidth>innerWidth,rows:new Set(bs.map(r=>Math.round(r.top))).size,vb:[v.left,v.right,v.top,v.bottom]};});
 check(fit.min>=40&&fit.inV&&!fit.ov&&fit.rows<=2,w+'x'+h+' canvas controls fit (>=40px, on screen, max 2 rows)',fit);
 await p.tap('#vFH');const on=await p.evaluate(()=>document.body.classList.contains('fh')&&document.getElementById('vFH').classList.contains('on'));check(on,w+'x'+h+' tap flips the view',on);
 const pn=await p.evaluate(()=>{document.getElementById('dSet').click();return new Promise(r=>setTimeout(()=>{const a=document.getElementById('panel').getBoundingClientRect(),v=document.getElementById('viewc').getBoundingClientRect();r({pb:a.bottom,vt:v.top,pt:a.top,tb:document.getElementById('barL').getBoundingClientRect().bottom});},500));});
 check(pn.pb<=pn.vt+1&&pn.pt>=pn.tb-1,w+'x'+h+' Settings drawer sits between the top bar and the canvas controls',pn);
 if(w===390){await p.evaluate(()=>document.getElementById('dClose').click());await p.waitForTimeout(500);await p.screenshot({path:'screenshot-v0.45-flip-phone-closed.png'});}
 if(w===390||w===844)await p.screenshot({path:'screenshot-v0.45-flip-phone-'+w+'x'+h+'.png'});
 check(!errs.length,'no page errors',errs);await ctx.close();}
await b.close();console.log(fails?fails+' FAIL':'ALL PASS');process.exit(fails?1:0);})();
