// Falmouth AI Caddie — release test for /play/ (Hole 9). node tests/test_falmouth_play.js
// iPhone emulation (Chromium). Reference values come from Python (tests/make_ref_hole09.py), not from the page's code.
const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),DIR=process.env.PLAY_DIR||path.join(ROOT,'prototype','play'),SHOTS=path.join(ROOT,'prototype','screenshots');
fs.mkdirSync(SHOTS,{recursive:true});
const REF=JSON.parse(fs.readFileSync(path.join(__dirname,'ref_hole09.json')));
const R={checks:{}};let fails=0;
function ok(n,p,d){R.checks[n]={pass:!!p,detail:d};if(!p)fails++;console.log((p?'PASS ':'FAIL ')+n+(d!==undefined?' '+JSON.stringify(d).slice(0,300):''));return !!p}
const T={'.html':'text/html','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png'};
const srv=http.createServer((q,res)=>{let f=path.join(DIR,decodeURIComponent(q.url.split('?')[0]));if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
  if(!fs.existsSync(f)){res.writeHead(404);return res.end()}res.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)}).listen(8821);
(async()=>{
  const b=await chromium.launch();const ctx=await b.newContext({...devices['iPhone 13'],permissions:[]});const pg=await ctx.newPage();const errs=[];
  pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto('http://localhost:8821/');await pg.waitForTimeout(500);
  // tee choice
  const tees=await pg.$$eval('#teeList .teebtn',bs=>bs.map(x=>x.textContent));
  ok('tee choice lists White (default), Blue, Red with card totals',tees.length===3&&/White \(default\).*6,234/.test(tees[0])&&/Blue.*6,665/.test(tees[1])&&/Red.*5,551/.test(tees[2]),tees);
  await pg.click('#teeGo');await pg.waitForTimeout(800);
  const head=await pg.evaluate(()=>({n:document.getElementById('hn').textContent,par:document.getElementById('par').textContent,card:document.getElementById('cardTxt').textContent}));
  ok('round opens on Hole 9, par 4, White 393 yd',head.n==='9'&&head.par==='PAR 4'&&/White tee 393 yd/.test(head.card),head);
  await pg.screenshot({path:path.join(SHOTS,'01_start.png')});
  // yardages at reference points, simulated and live
  for(const mode of ['sim','live']){
    for(const r of REF){
      const o=await pg.evaluate(([p,mode])=>{const P=window.__play,S=P.S;
        if(mode==='live')P.fix(p[0],p[1],5);else{S.mode='sim';S.me=p;S.acc=null;P.render()}
        const g=id=>document.getElementById(id).textContent,min=document.getElementById('yard').classList.contains('min');
        const labels=[...document.querySelectorAll('#ov text')].map(t=>t.textContent).filter(t=>/^\d+ · \d+$/.test(t));   // hazard labels are 'front · carry'
        return {f:g('yF'),c:g('yC'),b:g('yB'),min,rows:document.querySelectorAll('#haz tr').length,ov:document.getElementById('ov').innerHTML.length,
                zoom:S.zoom?S.zoom.z:null,ey:P.edgeYards(9,p),labels:labels.length}},[r.lonlat,mode]);
      if(r.name.startsWith('off course')){
        ok(`${mode} ${r.name}: ${mode==='live'?'no yardages shown':'yardages still shown (simulation)'}`,mode==='live'?o.c==='—':+o.c===r.center,o);continue}
      ok(`${mode} ${r.name}: front/centre/back = Python ${r.front}/${r.center}/${r.back}`,+o.f===r.front&&+o.c===r.center&&+o.b===r.back,o);
      ok(`${mode} ${r.name}: simplified display ${r.center>250?'ON (centre only)':'off'}`,o.min===(r.center>250));
      ok(`${mode} ${r.name}: zoom uses nearest green edge (${r.edge_yd.toFixed(1)} yd)`,Math.abs(o.ey-r.edge_yd)<0.05,{page:o.ey});
      ok(`${mode} ${r.name}: at most 3 hazard labels`,o.labels<=3,o.labels);
    }
  }
  // hazards: sim and live at the same spot give the same hazard table; labels only within 250 yd
  const hz=await pg.evaluate(()=>{const P=window.__play,S=P.S,hd=P.HD[9],out=[];
    for(const y of [380,300,250,200,150,100,50]){const ll=P.course.alongFromGreen(9,y);if(!ll)continue;
      S.mode='sim';S.me=ll;P.render();const a=document.getElementById('haz').innerText;
      P.fix(ll[0],ll[1],5);const b2=document.getElementById('haz').innerText;
      const z=hd.hole.hazards(hd.hole.frame.toUV(ll[0],ll[1]),{corridor_m:40*0.9144,max:Infinity});
      const lab=[...document.querySelectorAll('#ov text')].map(t=>t.textContent).join('|');
      out.push({y,same:a===b2,table:a.replace(/\s+/g,' ').slice(0,160),reach:z.map(h=>Math.round(h.reach/0.9144)),lab})}return out});
  ok('hazard table identical in simulated and live mode at 7 positions',hz.every(h=>h.same),hz);
  ok('Hole 9 bunker listed when ahead and within 40 yd of the line',hz.some(h=>/Bunker/.test(h.table)),hz.map(h=>h.table));
  // Move Me: tap the picture in "move me" mode
  await pg.evaluate(()=>{const P=window.__play;P.gps.stop(true);P.S.mode='off';P.S.me=null;P.S.view='tee';P.S.viewManual=true;P.render()});
  await pg.click('#mMe');
  await pg.evaluate(()=>{const P=window.__play;P.S.mode='sim';P.S.me=P.course.alongFromGreen(9,300);P.render();window.scrollTo(0,0)});
  await pg.waitForTimeout(300);const box=await (await pg.$('#stage')).boundingBox();
  await pg.mouse.click(box.x+box.width*0.5,box.y+Math.min(box.height*0.45,600-box.y));await pg.waitForTimeout(300);
  const mm=await pg.evaluate(()=>{const S=window.__play.S;return {mode:S.mode,me:S.me,label:S.meLabel,c:document.getElementById('yC').textContent,haz:document.getElementById('haz').innerText.slice(0,200)}});
  ok('Move Me: tapping the picture moves the golfer there (simulated, labelled)',mm.mode==='sim'&&/tapped/.test(mm.label)&&mm.c!=='—',mm);
  fs.writeFileSync(path.join(SHOTS,'moveme_point.json'),JSON.stringify(mm));
  await pg.screenshot({path:path.join(SHOTS,'02_moveme.png')});
  // presets (incl. mapped tees that match no card tee)
  const pre=await pg.$$eval('#presets button',bs=>bs.map(x=>x.textContent));
  ok('simulation presets include mapped tees and 250/200/150/100/60 yd',pre.some(t=>/Mapped tee/.test(t))&&['250','200','150','100','60'].every(y=>pre.some(t=>t.startsWith(y+' yd'))),pre);
  // approach view at 100 yd, screenshots at 300 / 100 / 40
  for(const y of [300,100,40]){await pg.evaluate(y=>{const P=window.__play;P.S.viewManual=false;P.S.mode='sim';P.S.me=P.course.alongFromGreen(9,y);P.render()},y);await pg.waitForTimeout(700);
    await pg.screenshot({path:path.join(SHOTS,'03_sim_'+y+'yd.png')})}
  const view100=await pg.evaluate(()=>window.__play.S.view);ok('automatic approach view inside 200 yd',view100==='approach',view100);
  // green tab
  await pg.click('#tGreen');await pg.waitForTimeout(600);
  const gi=await pg.evaluate(()=>{const i=document.getElementById('greenImg');return i&&{w:i.naturalWidth,src:i.getAttribute('src')}});
  ok('green tab shows the Hole 9 heat map',gi&&gi.w>0&&/heatmap/.test(gi.src),gi);await pg.screenshot({path:path.join(SHOTS,'04_green_heat.png')});
  await pg.click('#g3d');await pg.waitForTimeout(600);
  const g3=await pg.evaluate(()=>{const i=document.getElementById('greenImg');return {w:i.naturalWidth,src:i.getAttribute('src')}});
  ok('green tab 3D contour view',g3.w>0&&/contours3d/.test(g3.src),g3);await pg.screenshot({path:path.join(SHOTS,'05_green_3d.png')});
  const pinUI=await pg.evaluate(()=>!!document.getElementById('inFront')||/ezLocator|pin sheet/i.test(document.body.innerText));
  ok('no daily-pin / EZLocator / pin-sheet controls',!pinUI);
  // scoring
  await pg.click('#tScore');await pg.waitForTimeout(300);
  await pg.click('#sPlus');await pg.click('#pPlus');await pg.click('#sPlus');
  const sc=await pg.evaluate(()=>({s:document.getElementById('strokes').textContent,p:document.getElementById('putts').textContent,t:document.getElementById('tStrokes').textContent,par:document.getElementById('tPar').textContent,
    out:[...document.querySelectorAll('#scTable tr.sum')].map(r=>r.innerText.replace(/\s+/g,' '))}));
  ok('scoring: first tap = par (4), +1 = 5; putts first tap = 2; to par +1',sc.s==='5'&&sc.p==='2'&&sc.t==='5'&&sc.par==='+1',sc);
  ok('scorecard OUT/IN/TOT yardages (White 2,918 / 3,316 / 6,234)',/OUT 35 2918/.test(sc.out[0])&&/IN 37 3316/.test(sc.out[1])&&/TOT 72 6234/.test(sc.out[2]),sc.out);
  await pg.screenshot({path:path.join(SHOTS,'06_score.png'),fullPage:true});
  // tee change keeps scores
  await pg.evaluate(()=>document.getElementById('teeBtn2').click());await pg.click('#teeList .teebtn[data-t="Blue"]');await pg.click('#teeGo');
  const tc=await pg.evaluate(()=>({card:document.getElementById('cardTxt').textContent,s:window.__play.R().holes[8].strokes,tee:window.__play.R().tee}));
  ok('tee change to Blue: 426 yd shown, score kept',/Blue tee 426 yd/.test(tc.card)&&tc.s===5&&tc.tee==='Blue',tc);
  await pg.reload();await pg.waitForTimeout(600);
  const rl=await pg.evaluate(()=>({tee:window.__play.R().tee,s:window.__play.R().holes[8].strokes,hole:window.__play.R().hole}));
  ok('round, tee and hole persist across reload',rl.tee==='Blue'&&rl.s===5&&rl.hole===9,rl);
  const keys=await pg.evaluate(()=>Object.keys(localStorage));
  ok('storage: only falmouth_v1: keys',keys.length>0&&keys.every(k=>k.startsWith('falmouth_v1:')),keys);
  const imgs=await pg.evaluate(async()=>{const out={};for(const s of ['img/hole09_tee.jpg','img/hole09_approach.jpg','img/hole09_heatmap.png','img/hole09_contours3d.png']){const r=await fetch(s);out[s]=r.status}return out});
  ok('all images load',Object.values(imgs).every(s=>s===200),imgs);
  ok('no console errors',errs.length===0,errs);
  fs.writeFileSync(path.join(SHOTS,'test_result.json'),JSON.stringify(R,null,1));
  console.log(fails?`${fails} FAILED`:'ALL PASS',Object.keys(R.checks).length,'checks');
  await b.close();srv.close();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
