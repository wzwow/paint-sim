// v0.59 NaN regression test. Before v0.59 a dab whose rectangle stuck out past the canvas edge (seen with soft oil / thinned body paint that
// carries water: kind 'oil' with medium < 1, e.g. paintAPI.setMedium(.58,'oil')) made the sim copy undefined scratch pixels into the
// water/pigment targets -> NaN speckle (yellow/cyan/black blocks) in the picture. For every medium (watercolour, ink, gouache, acrylic, oil,
// soft oil, oil-kind at acrylic/gouache values) this paints, with the sim paused, strokes that run off all four edges and through the corners,
// then asserts there are no non-finite values in the composite (colour + height), the body-paint targets OL 0-2 and the water targets WT 0-2,
// right after the strokes, after 1 sim step and after 8 more. Usage: node test-nan.js [file.html]  exit 0 pass / 1 fail / 2 error. ~10-15 min on the box (SwiftShader).
const {chromium}=require('playwright');const path=require('path');
const FILE=process.argv[2]||'index.html';
const CASES=[['water',0],['ink',0],['gouache',.32],['acrylic',.58],['acrylic',.45],['oil',1],['oil',.8],['oil',.58],['oil',.32]];
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});let code=0;
 try{const ctx=await b.newContext({viewport:{width:1440,height:900}});
  await ctx.addInitScript(`(()=>{let a=59;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};})()`);
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(''+e));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('file://'+path.resolve(__dirname,FILE)+'?welcome=0');await p.waitForFunction(()=>window.paintAPI,null,{timeout:90000});await p.waitForTimeout(500);
  const fails=[];
  for(const [kd,m] of CASES){
   const r=await p.evaluate(([kd,m])=>{const A=paintAPI;A.pause(true);A.newCanvas(512,384);
    const ln=(x0,y0,x1,y1,n,w)=>{const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push([x0+(x1-x0)*t,1-(y0+(y1-y0)*t+(w||.02)*Math.sin(t*7))]);}return a;};
    const bad=(t,k)=>{const c=readTarget(t,k);let n=0;for(let i=0;i<c.length;i++)if(!isFinite(c[i]))n++;return n;};
    const stats=()=>{const s=composite();const o={comp:bad(s,0),h:bad(s,1)};for(const k of [0,1,2]){o['OL'+k]=OL.r===ZERO3?0:bad(OL.r,k);o['WT'+k]=WT.r===ZERO3?0:bad(WT.r,k);}return o;};
    A.setMedium(m,kd);A.setSize(70);A.setHex('#3f7d3a');
    A.stroke(ln(.02,.62,.98,.66,30,.05),.85);           // the v0.58 probe5 stroke (runs to the right edge)
    A.setHex('#c8a020');A.stroke(ln(-.05,.05,1.05,.08,36,.02),.9); // along/over the top edge
    A.setHex('#2050a0');A.stroke(ln(1.03,.95,-.03,.93,36,.02),.9); // along/over the bottom edge, right to left
    A.setHex('#a03020');A.stroke(ln(.01,-.04,.03,1.04,36,.01),.9); // down the left edge
    A.setHex('#202020');A.stroke(ln(.99,1.04,.97,-.04,36,.01),.9); // up the right edge
    A.setSize(110);A.setHex('#e0e0d0');A.stroke(ln(-.02,-.02,1.02,1.02,40,0),1); // corner to corner, big brush
    const s1=stats();A.step(1);const s2=stats();A.step(8);A.render();return{s1,s2,end:stats()};},[kd,m]);
   const tot=o=>Object.values(o).reduce((a,v)=>a+v,0);const n=tot(r.s1)+tot(r.s2)+tot(r.end);
   console.log(`${kd} ${m}: ${n?'NaN/Inf FOUND':'ok'} after-strokes ${JSON.stringify(r.s1)} step1 ${tot(r.s2)} end ${tot(r.end)}`);
   if(n)fails.push(`${kd} ${m}: non-finite values (after strokes ${tot(r.s1)}, after 1 step ${tot(r.s2)}, after 9 steps ${tot(r.end)})`);}
  if(errs.length)fails.push('page errors: '+errs.join(';'));
  console.log(fails.length?'FAIL\n '+fails.join('\n '):'ALL PASS ('+CASES.length+' media cases: no non-finite values in composite/height/OL/WT)');code=fails.length?1:0;}
 catch(e){console.error(e);code=2;}await b.close();process.exit(code);})();
