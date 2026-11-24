// v0.44 watercolour: darker drying rims (deposition rework: pigment floats while wet, settles at the drying front) (Edge darkening slider) + damp-paper feathering (wet paint creeping into damp paper along fibres).
// R: one blue wash on dry paper, dried; rim ratio = mean darkness in the outer 3 px band / interior darkness. v0.43 vs new (100%) vs new (0%, 200%).
// D: damp paper (clear water wash left 400 steps to soak), blue stroke; edge texture (edgeHF) vs v0.43.
const {chromium}=require('playwright');const fs=require('fs');
const NEW=process.argv[2]||'index.html';let OLD=process.argv[3]||'index-v0.43.html';
// old versions have no drying-speed test hook: make a patched copy that adds it (no other change)
if(!OLD.includes('://')){let h=fs.readFileSync(__dirname+'/'+OLD,'utf8');if(!h.includes('setEvapMul')){h=h.replace('evB=fin?Math.min(1+(idle-45000)/1500,24):1;','evB=(fin?Math.min(1+(idle-45000)/1500,24):1)*(st.evMul||1);').replace('setKLift:v=>setKLift(v),','setKLift:v=>setKLift(v),setEvapMul:v=>{st.evMul=+v||1;},');
 if(!h.includes('setEvapMul'))throw new Error('cannot patch '+OLD);OLD='_t-'+OLD;fs.writeFileSync(__dirname+'/'+OLD,h);}}
async function run(b,file,scene,rim){const p=await (await b.newContext({viewport:{width:900,height:700}})).newPage();const errs=[];
 p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
 await p.goto((file.includes('://')?file:'file://'+__dirname+'/'+file)+'?simfull=1');await p.waitForFunction(()=>window.paintAPI,null,{timeout:30000});await p.waitForTimeout(300);
 const r=await p.evaluate(([scene,rim])=>{const A=paintAPI;A.newCanvas(360,360);A.pause(true);A.setMed('water');if(rim!=null&&A.setWRim)A.setWRim(rim);
  const ln=(y0,y1,x0,x1,n)=>{const a=[];for(let i=0;i<=n;i++)a.push([x0+(x1-x0)*i/n,y0+(y1-y0)*i/n]);return a;};
  if(scene==='D'){A.setSize(70);A.selectPig(0);A.setEvapMul(20);const wl=document.getElementById('wload');wl.value=.04;wl.dispatchEvent(new Event('input'));
   for(let j=0;j<5;j++)A.stroke(ln(.2+j*.15,.2+j*.15,.1,.9,24),.7);A.step(600);A.setEvapMul(1);wl.value=.7;wl.dispatchEvent(new Event('input'));}
  A.setSize(scene==='R'?90:22);A.setHex('#1f3a93');
  if(scene==='R'){for(let j=0;j<3;j++)A.stroke(ln(.4+j*.08,.4+j*.08,.3,.7,20),.7);}else{A.stroke(ln(.5,.5,.2,.8,24),.65);A.stroke(ln(.3,.7,.5,.52,24),.65);}
  A.setEvapMul(20);for(let i=0;i<1200;i++)A.step(1);A.dryAll();A.step(2);
  const cv=A.exportData('flat')[0][1];const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;const x=c.getContext('2d');x.drawImage(cv,0,0);
  const W=c.width,H=c.height,d=x.getImageData(0,0,W,H).data,url=c.toDataURL('image/png');let nan=false;for(let i=0;i<d.length;i++)if(!(d[i]>=0))nan=true;
  const R=new Float32Array(W*H);for(let i=0;i<W*H;i++)R[i]=d[4*i];const bg=R[5*W+5];const D=R.map(v=>Math.max(bg-v,0));
  let mx=0;for(const v of D)mx=Math.max(mx,v);const M=new Uint8Array(W*H);for(let i=0;i<W*H;i++)M[i]=D[i]>mx*.15?1:0;
  // distance to outside (chamfer-ish BFS, 4-neighbour)
  const dist=new Int32Array(W*H).fill(1e6);const q=[];for(let i=0;i<W*H;i++)if(!M[i]){dist[i]=0;q.push(i);}
  for(let h=0;h<q.length;h++){const i=q[h],y=(i/W)|0,xx=i%W;for(const j of [xx>0?i-1:-1,xx<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1])if(j>=0&&dist[j]>dist[i]+1){dist[j]=dist[i]+1;q.push(j);}}
  let e=0,ne=0,n=0,nn=0;for(let i=0;i<W*H;i++){if(dist[i]>=1&&dist[i]<=3){e+=D[i];ne++;}else if(dist[i]>=10){n+=D[i];nn++;}}
  let hf=0,nh=0;for(let y=2;y<H-2;y++)for(let xx=2;xx<W-2;xx++){const i=y*W+xx,t=D[i]/mx;if(t<=.06||t>.5)continue;let s=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)s+=D[i+dy*W+dx];hf+=Math.abs(D[i]-s/9);nh++;}
  let area=0;for(const v of M)area+=v;
  return{rim:(e/Math.max(ne,1))/Math.max(n/Math.max(nn,1),1e-3),edgeHF:hf/Math.max(nh,1)/mx*100,area,mx,nan,url};},[scene,rim]);
 await p.context().close();r.errs=errs;return r;}
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const res={};fs.mkdirSync(__dirname+'/_wip',{recursive:true});
 for(const [k,f,sc,rim] of [['Rold',OLD,'R',null],['Rnew',NEW,'R',100],['R0',NEW,'R',0],['R200',NEW,'R',200],['Dold',OLD,'D',null],['Dnew',NEW,'D',100],['D0',NEW,'D',0],['D200',NEW,'D',200]].filter(a=>!process.env.ONLY||process.env.ONLY.split(',').includes(a[0]))){
  const r=await run(b,f,sc,rim);fs.writeFileSync(__dirname+`/_wip/rim-${k}.png`,Buffer.from(r.url.split(',')[1],'base64'));delete r.url;res[k]=r;console.log(k,JSON.stringify(r));}
 await b.close();if(process.env.ONLY)process.exit(0);let ok=true;const chk=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)ok=false;};
 // v0.44 (deposition rework): rim measured on the even-width cross (D); the big R wash has a bristle-streaked fringe whose outer 3 px are
 // always pale, so R only checks that nothing gets worse/blotchy there.
 chk(res.Dnew.rim>res.Dold.rim*1.1,`default edge darker than v0.43 (cross): ${res.Dnew.rim.toFixed(3)} vs ${res.Dold.rim.toFixed(3)} (>=x1.1)`);
 chk(res.D200.rim>res.Dnew.rim&&res.Dnew.rim>res.D0.rim,`slider orders rims 0% < 100% < 200%: ${res.D0.rim.toFixed(3)} ${res.Dnew.rim.toFixed(3)} ${res.D200.rim.toFixed(3)}`);
 chk(Math.abs(res.D0.rim/res.Dold.rim-1)<.03&&Math.abs(res.R0.rim/res.Rold.rim-1)<.03,`0% = v0.43 look (rim D x${(res.D0.rim/res.Dold.rim).toFixed(3)}, R x${(res.R0.rim/res.Rold.rim).toFixed(3)})`);
 chk(res.Rnew.rim>=res.Rold.rim*.97,`big wash edge not paler than v0.43: ${res.Rnew.rim.toFixed(3)} vs ${res.Rold.rim.toFixed(3)}`);
 chk(Math.abs(res.Rnew.area/res.Rold.area-1)<.1&&Math.abs(res.Dnew.area/res.Dold.area-1)<.1,`wash size unchanged (area x${(res.Rnew.area/res.Rold.area).toFixed(3)}, x${(res.Dnew.area/res.Dold.area).toFixed(3)})`);
 chk(res.Dnew.edgeHF>=res.Dold.edgeHF*1.1,`damp-paper edge texture x${(res.Dnew.edgeHF/res.Dold.edgeHF).toFixed(2)} vs v0.43 (>=1.1)`);
 chk(Math.abs(res.Rnew.mx/res.Rold.mx-1)<.12&&Math.abs(res.Dnew.mx/res.Dold.mx-1)<.12,'peak darkness within 12% of v0.43 (no muddy blobs)');
 chk(Object.values(res).every(r=>!r.nan&&r.mx<255),'no NaN / no black blow-up');chk(Object.values(res).every(r=>!r.errs.length),'no console/page errors');
 console.log(ok?'ALL PASS':'FAILED');process.exit(ok?0:1);})().catch(e=>{console.error(e);process.exit(2);});
