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
  const b=await chromium.launch();const ctx=await b.newContext({...devices['iPhone 13'],permissions:[]});
  // v0.3.0: record every location request (the stub never answers, so GPS stays 'acquiring' until the test feeds fixes)
  await ctx.addInitScript(()=>{window.__geo={watch:0,get:0};const g=navigator.geolocation;if(g){g.watchPosition=function(){window.__geo.watch++;return 1};g.getCurrentPosition=function(){window.__geo.get++};g.clearWatch=function(){}}});
  const pg=await ctx.newPage();const errs=[];pg.on('dialog',d=>d.accept());
  pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto('http://localhost:8821/');await pg.waitForTimeout(800);
  const pv=await pg.evaluate(()=>({pill:document.getElementById('roundBtn').textContent,geo:window.__geo.watch+window.__geo.get,wanted:window.__play.gps.wanted(),modal:document.getElementById('teeModal').classList.contains('open'),
    hn:document.getElementById('hn').textContent,view:document.getElementById('viewBtn').textContent,sim:!document.getElementById('simBox').hidden,old:['autoBtn','gpsBtn','srcTag','tFly','tGreen','vTee','simBtn'].filter(i=>document.getElementById(i))}));
  ok('opens in Preview: Start Round pill, GPS off, no location request, Hole 9 Flyover, no sim controls, no tee prompt',pv.pill==='Start Round'&&pv.geo===0&&!pv.wanted&&!pv.modal&&pv.hn==='9'&&/^FLYOVER/.test(pv.view)&&!pv.sim,pv);
  ok('removed controls gone (Auto hole, GPS button/label, bottom tabs, Tee/Approach buttons, Simulate button)',pv.old.length===0,pv.old);
  await pg.click('#roundBtn');await pg.waitForTimeout(300);
  // tee choice
  const tees=await pg.$$eval('#teeList .teebtn',bs=>bs.map(x=>x.textContent));
  ok('tee choice lists White (default), Blue, Red with card totals',tees.length===3&&/White \(default\).*6,234/.test(tees[0])&&/Blue.*6,665/.test(tees[1])&&/Red.*5,551/.test(tees[2]),tees);
  await pg.click('#teeGo');await pg.waitForTimeout(800);
  const st=await pg.evaluate(()=>({geo:window.__geo.watch,wanted:window.__play.gps.wanted(),pill:document.getElementById('roundBtn').textContent,cls:document.getElementById('roundBtn').className,round:!!window.__play.R()}));
  ok('Start Round starts the round and live GPS (location request; pill amber Acquiring)',st.round&&st.wanted&&st.geo>=1&&/Acquiring/.test(st.pill)&&/acq/.test(st.cls),st);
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
  // ---- v0.3.0 live pill + one-time automatic Flyover -> Approach transition (live GPS only)
  const live=await pg.evaluate(()=>{const P=window.__play,S=P.S,a=P.course.alongFromGreen(9,300),c=P.course.alongFromGreen(9,150),d=P.course.alongFromGreen(9,100),out={};
    P.fix(a[0],a[1],5);P.goHole(8,true);P.goHole(9,true);out.reset=S.vstate;
    P.fix(a[0],a[1],5);out.at300=S.vstate;out.pill=document.getElementById('roundBtn').textContent;out.pc=document.getElementById('roundBtn').className;
    P.fix(c[0],c[1],5);out.at150=S.vstate;
    P.fix(d[0],d[1],5);out.zoom100=S.zoom&&S.zoom.z;
    P.cycleView();out.tap=S.vstate;P.fix(a[0],a[1],5);P.fix(c[0],c[1],5);out.afterRecross=S.vstate;
    P.fix(a[0],a[1],5);P.goHole(8,true);P.goHole(9,true);out.reset2=S.vstate;P.fix(a[0],a[1],5);P.cycleView();P.cycleView();P.cycleView();out.manualFly=S.vstate;P.fix(c[0],c[1],5);out.manualWins=S.vstate;
    P.fix(a[0],a[1],5);P.goHole(8,true);P.goHole(9,true);P.fix(c[0],c[1],5);out.once=S.vstate;P.fix(a[0],a[1],5);out.noBack=S.vstate;return out});
  ok('live fix: pill green with accuracy',/LIVE ±\d+ yd/.test(live.pill)&&/live/.test(live.pc),live);
  ok('new hole opens on Flyover; stays Flyover beyond 200 yd',live.reset==='fly'&&live.at300==='fly'&&live.reset2==='fly',live);
  ok('automatic transition once to Approach at the 200 yd threshold (live)',live.at150==='approach'&&live.once==='approach',live);
  ok('progressive approach zoom still active inside Approach (100 yd)',live.zoom100>1,live);
  ok('never switches back to Flyover, never auto to Green, no repeat on re-crossing',live.noBack==='approach'&&live.tap==='green'&&live.afterRecross==='green',live);
  ok('manual view choice wins for the rest of the hole',live.manualFly==='fly'&&live.manualWins==='fly',live);
  // ---- v0.3.0 simulation: manual only, GPS off, controls only while active
  const hid=await pg.evaluate(()=>document.getElementById('simBox').hidden);ok('simulation controls hidden during live play',hid);
  await pg.click('#menuBtn');await pg.click('#menuList [data-m="sim"]');await pg.waitForTimeout(400);
  const sm=await pg.evaluate(()=>{const P=window.__play,S=P.S;return {wanted:P.gps.wanted(),pill:document.getElementById('roundBtn').textContent,box:!document.getElementById('simBox').hidden,mode:S.mode,me:!!S.me,label:S.meLabel,c:document.getElementById('yC').textContent}});
  ok('Simulate (menu): GPS off, pill SIMULATION, controls shown, golfer placed at a mapped tee, labelled',!sm.wanted&&sm.pill==='SIMULATION'&&sm.box&&sm.mode==='sim'&&sm.me&&/SIMULATED/.test(sm.label)&&sm.c!=='—',sm);
  const fx=await pg.evaluate(()=>{const P=window.__play,S=P.S,a=P.course.alongFromGreen(9,100),m0=S.me.slice();P.gps.fix({coords:{longitude:a[0],latitude:a[1],accuracy:5}});return {same:S.me[0]===m0[0]&&S.me[1]===m0[1],mode:S.mode}});
  ok('a live fix never replaces the simulated position',fx.same&&fx.mode==='sim',fx);
  await pg.evaluate(()=>{const P=window.__play;P.S.view='tee';P.S.vstate='fly';P.S.viewManual=true;P.render()});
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
  const ts=await pg.evaluate(()=>{const P=window.__play,S=P.S;S.me=P.course.alongFromGreen(9,100);P.render();const before=S.me.slice();
    document.getElementById('teeBtn2').click();document.querySelector('#teeList .teebtn[data-t="Red"]').click();document.getElementById('teeGo').click();
    const after=S.me&&S.me.slice();document.getElementById('teeBtn2').click();document.querySelector('#teeList .teebtn[data-t="White"]').click();document.getElementById('teeGo').click();
    return {moved:!after||after[0]!==before[0],label:S.meLabel,mode:S.mode}});
  ok('tee change during simulation repositions the simulated golfer (Hole 9 tees have no tee-set assignment, so the first mapped tee is used)',ts.moved&&ts.mode==='sim'&&/SIMULATED/.test(ts.label),ts);
  await pg.click('#simExit');await pg.waitForTimeout(300);
  const ex=await pg.evaluate(()=>({sim:window.__play.S.simActive,mode:window.__play.S.mode,box:document.getElementById('simBox').hidden,pill:document.getElementById('roundBtn').textContent}));
  ok('Exit simulation: no simulated or live position, simulation controls hidden, pill shows GPS OFF',!ex.sim&&ex.mode==='off'&&ex.box&&ex.pill==='GPS OFF',ex);
  await pg.click('#menuBtn');await pg.click('#menuList [data-m="gps"]');await pg.waitForTimeout(200);
  const lt=await pg.evaluate(()=>{const P=window.__play,S=P.S,a=P.course.alongFromGreen(9,120);P.fix(a[0],a[1],5);const before=S.me.slice();
    document.getElementById('teeBtn2').click();document.querySelector('#teeList .teebtn[data-t="Red"]').click();document.getElementById('teeGo').click();
    const same=S.me[0]===before[0]&&S.me[1]===before[1];document.getElementById('teeBtn2').click();document.querySelector('#teeList .teebtn[data-t="White"]').click();document.getElementById('teeGo').click();return {same,mode:S.mode}});
  ok('tee change during live play never moves the GPS position',lt.same&&lt.mode==='live',lt);
  while(!/^GREEN/.test(await pg.$eval('#viewBtn',e=>e.textContent))){await pg.click('#viewBtn');await pg.waitForTimeout(150)}
  await pg.waitForTimeout(600);
  const gi=await pg.evaluate(()=>{const i=document.getElementById('greenImg');return i&&{w:i.naturalWidth,src:i.getAttribute('src')}});
  ok('green tab shows the Hole 9 heat map',gi&&gi.w>0&&/heatmap/.test(gi.src),gi);await pg.screenshot({path:path.join(SHOTS,'04_green_heat.png')});
  await pg.click('#g3d');await pg.waitForTimeout(600);
  const g3=await pg.evaluate(()=>{const i=document.getElementById('greenImg');return {w:i.naturalWidth,src:i.getAttribute('src')}});
  ok('green tab 3D contour view',g3.w>0&&/contours3d/.test(g3.src),g3);await pg.screenshot({path:path.join(SHOTS,'05_green_3d.png')});
  const pinUI=await pg.evaluate(()=>!!document.getElementById('inFront')||/ezLocator|pin sheet/i.test(document.body.innerText));
  ok('no daily-pin / EZLocator / pin-sheet controls',!pinUI);
  // scoring
  await pg.click('#scoreBtn');await pg.waitForTimeout(300);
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
  // ---- v0.3.0 End Round
  await pg.evaluate(()=>{const P=window.__play,a=P.course.alongFromGreen(9,120);P.fix(a[0],a[1],5)});
  await pg.click('#menuBtn');await pg.click('#menuList [data-m="end"]');await pg.waitForTimeout(400);
  const er=await pg.evaluate(()=>({r:window.__play.R(),wanted:window.__play.gps.wanted(),mode:window.__play.S.mode,hist:JSON.parse(localStorage.getItem('falmouth_v1:history')||'[]').length,pill:document.getElementById('roundBtn').textContent,c:document.getElementById('yC').textContent}));
  ok('End Round saves the round to history and stops GPS (back to Start Round)',!er.r&&!er.wanted&&er.mode==='off'&&er.hist===1&&er.pill==='Start Round'&&er.c==='—',er);
  await pg.reload();await pg.waitForTimeout(600);
  const rr=await pg.evaluate(()=>({wanted:window.__play.gps.wanted(),pill:document.getElementById('roundBtn').textContent}));
  ok('after End Round a reload stays in Preview with GPS off',!rr.wanted&&rr.pill==='Start Round',rr);
  ok('no console errors',errs.length===0,errs);
  // ---- v0.3.0 iPhone sizes: one navigation row, 44 px touch targets, no sideways scrolling
  for(const dn of ['iPhone SE','iPhone 13','iPhone 15 Pro Max']){const c2=await b.newContext({...devices[dn]});const p2=await c2.newPage();
    await p2.goto('http://localhost:8821/');await p2.waitForTimeout(700);
    const L=await p2.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),st=r('stage'),nav=[r('prev'),r('viewBtn'),r('next')];
      return {vw:innerWidth,vh:innerHeight,sw:document.documentElement.scrollWidth,oneRow:nav.every(x=>Math.abs(x.top-nav[0].top)<2),navH:Math.min(...nav.map(x=>x.height),r('roundBtn').height,r('scoreBtn').height,r('menuBtn').height),pillH:r('roundBtn').height,scoreH:r('scoreBtn').height,
        imgTop:Math.round(st.top),imgVisible:Math.round(Math.min(st.bottom,innerHeight)-st.top)}});
    ok(dn+': nav in one row, nav, round, menu and score targets at least 44 px, no sideways scroll',L.oneRow&&L.navH>=44&&L.sw<=L.vw,L);
    await p2.screenshot({path:path.join(SHOTS,'07_'+dn.replace(/ /g,'_')+'.png')});await c2.close()}
  fs.writeFileSync(path.join(SHOTS,'test_result.json'),JSON.stringify(R,null,1));
  console.log(fails?`${fails} FAILED`:'ALL PASS',Object.keys(R.checks).length,'checks');
  await b.close();srv.close();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
