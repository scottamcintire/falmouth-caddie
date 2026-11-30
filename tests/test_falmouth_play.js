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
    hn:document.getElementById('hn').textContent,view:document.getElementById('viewBtn').textContent,sim:!document.getElementById('simBox').hidden,old:['autoBtn','gpsBtn','srcTag','tFly','tGreen','vTee','simBtn','gHeat','g3d'].filter(i=>document.getElementById(i))}));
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
  const h250=await pg.evaluate(()=>{const P=window.__play,S=P.S,out=[];for(const y of [380,330,300,260,240,150]){const ll=P.course.alongFromGreen(9,y);if(!ll)continue;S.mode='sim';S.me=ll;P.render();
    const fr=[...document.querySelectorAll('#haz tr')].slice(1).map(tr=>tr.querySelectorAll('td.n')[0]).filter(Boolean).map(td=>+td.textContent);
    const lab=[...document.querySelectorAll('#ov text')].map(t=>t.textContent).filter(t=>/^\d+ · \d+$/.test(t)).map(t=>+t.split(' · ')[0]);
    out.push({y,fr,lab,none:/No bunkers or water/.test(document.getElementById('haz').innerText)})}return out});
  ok('hazards beyond 250 yd hidden in both the table and the map; within 250 yd shown with front and carry',h250.every(o=>o.fr.every(v=>v<=250)&&o.lab.every(v=>v<=250))&&h250.some(o=>o.fr.length>0)&&h250.some(o=>o.none),h250);
  ok('Hole 9 bunker listed when ahead and within 40 yd of the line',hz.some(h=>/Bunker/.test(h.table)),hz.map(h=>h.table));
  // Move Me: tap the picture in "move me" mode
  // ---- v0.3.0 live pill + one-time automatic Flyover -> Approach transition (live GPS only)
  const live=await pg.evaluate(()=>{const P=window.__play,S=P.S,a=P.course.alongFromGreen(9,300),c=P.course.alongFromGreen(9,95),d=P.course.alongFromGreen(9,100),out={appYd:P.HD[9].appYd};
    P.fix(a[0],a[1],5);P.goHole(8,true);P.goHole(9,true);out.reset=S.vstate;
    P.fix(a[0],a[1],5);out.at300=S.vstate;out.pill=document.getElementById('roundBtn').textContent;out.pc=document.getElementById('roundBtn').className;
    P.fix(P.course.alongFromGreen(9,150)[0],P.course.alongFromGreen(9,150)[1],5);out.at150=S.vstate;P.fix(c[0],c[1],5);out.at95=S.vstate;
    P.fix(d[0],d[1],5);out.zoom100=S.zoom&&S.zoom.z;
    P.cycleView();out.tap=S.vstate;P.fix(a[0],a[1],5);P.fix(c[0],c[1],5);out.afterRecross=S.vstate;
    P.fix(a[0],a[1],5);P.goHole(8,true);P.goHole(9,true);out.reset2=S.vstate;P.fix(a[0],a[1],5);P.cycleView();P.cycleView();out.manualFly=S.vstate;P.fix(c[0],c[1],5);out.manualWins=S.vstate;
    P.fix(a[0],a[1],5);P.goHole(8,true);P.goHole(9,true);P.fix(c[0],c[1],5);out.once=S.vstate;P.fix(a[0],a[1],5);out.noBack=S.vstate;return out});
  ok('live fix: pill green with accuracy',/LIVE ±\d+ yd/.test(live.pill)&&/live/.test(live.pc),live);
  ok('Approach switch measured from the Approach picture: Hole 9 = 100 yd',live.appYd===100,live);
  ok('new hole opens on Flyover; stays Flyover at 300 and 150 yd',live.reset==='fly'&&live.at300==='fly'&&live.at150==='fly'&&live.reset2==='fly',live);
  ok('automatic transition once to Approach inside the switch (live, 95 yd)',live.at95==='approach'&&live.once==='approach',live);
  ok('progressive approach zoom still active inside Approach (100 yd)',live.zoom100>1,live);
  ok('never switches back to Flyover, never auto to Green, no repeat on re-crossing',live.noBack==='approach'&&live.tap==='green'&&live.afterRecross==='green',live);
  ok('manual view choice wins for the rest of the hole (Green chosen at 300 yd stays at 95 yd)',live.manualFly==='green'&&live.manualWins==='green',live);
  // ---- v0.3.0 simulation: manual only, GPS off, controls only while active
  const hid=await pg.evaluate(()=>document.getElementById('simBox').hidden);ok('simulation controls hidden during live play',hid);
  await pg.click('#menuBtn');await pg.click('#menuList [data-m="sim"]');await pg.waitForTimeout(400);
  const sm=await pg.evaluate(()=>{const P=window.__play,S=P.S;return {wanted:P.gps.wanted(),pill:document.getElementById('roundBtn').textContent,box:!document.getElementById('simBox').hidden,mode:S.mode,me:!!S.me,label:S.meLabel,c:document.getElementById('yC').textContent,status:!document.getElementById('gpsStatus').hidden}});
  ok('Simulate (menu): GPS off, pill SIMULATION, controls shown, golfer placed at a mapped tee, short label',!sm.wanted&&sm.pill==='SIMULATION'&&sm.box&&sm.mode==='sim'&&sm.me&&/tee/i.test(sm.label)&&sm.c!=='—'&&!sm.status,sm);
  const fx=await pg.evaluate(()=>{const P=window.__play,S=P.S,a=P.course.alongFromGreen(9,100),m0=S.me.slice();P.gps.fix({coords:{longitude:a[0],latitude:a[1],accuracy:5}});return {same:S.me[0]===m0[0]&&S.me[1]===m0[1],mode:S.mode}});
  ok('a live fix never replaces the simulated position',fx.same&&fx.mode==='sim',fx);
  // v0.3.1: automatic Approach transition in simulation (same 200 yd rule, same header centre yardage)
  const sa=await pg.evaluate(()=>{const P=window.__play,S=P.S,o={};const put=y=>{S.me=P.course.alongFromGreen(9,y);S.meLabel=y+' yd';S.mode='sim';P.render()};
    P.goHole(8,true);P.goHole(9,true);P.render();o.start=S.vstate;o.startC=+document.getElementById('yC').textContent;
    put(87);o.jump87=S.vstate;o.zoom=S.zoom&&S.zoom.z;put(300);o.back300=S.vstate;put(150);o.again=S.vstate;
    P.cycleView();o.tap=S.vstate;put(120);o.tapKept=S.vstate;
    P.goHole(8,true);P.goHole(9,true);P.render();P.cycleView();P.cycleView();P.cycleView();o.manual=S.vstate;put(150);o.manualWins=S.vstate;put(87);o.inside100=S.vstate;
    P.goHole(8,true);P.goHole(9,true);P.render();return o});
  ok('simulation: Move Me straight from the tee to 87 yd switches Flyover to Approach once (zoom active)',sa.start==='fly'&&sa.startC>200&&sa.jump87==='approach'&&sa.zoom>1,sa);
  ok('simulation: no switch back to Flyover, no auto Green, no repeat; manual choice wins beyond 100 yd',sa.back300==='approach'&&sa.again==='approach'&&sa.tap==='green'&&sa.tapKept==='green'&&sa.manual==='fly'&&sa.manualWins==='fly',sa);
  ok('inside 100 yd a button-chosen Flyover gives way to the Approach image',sa.inside100==='approach',sa);
  // ---- v0.3.2 view and zoom at set distances (fresh hole each time), around and behind the green
  const vz=await pg.evaluate(()=>{const P=window.__play,S=P.S,hd=P.HD[9],h=hd.hole,c=h.centerUV,out=[];
    const pts=[[300,P.course.alongFromGreen(9,300)],[200,P.course.alongFromGreen(9,200)],[150,P.course.alongFromGreen(9,150)],[100,P.course.alongFromGreen(9,100)],[50,P.course.alongFromGreen(9,50)],[16,P.course.alongFromGreen(9,16)],
      ['centre',h.frame.toLonLat(c[0],c[1])],['left 25 m',h.frame.toLonLat(c[0]-25,c[1])],['right 25 m',h.frame.toLonLat(c[0]+25,c[1])],['behind 30 m',h.frame.toLonLat(c[0],c[1]+30)]];
    for(const [name,ll] of pts){P.goHole(8,true);P.goHole(9,true);S.mode='sim';S.me=ll;S.meLabel=String(name);P.render();
      const v=hd.views[S.view],m=v.V.project(...h.frame.toUV(ll[0],ll[1])),g=v.V.project(c[0],c[1]),b=S.box||{x:0,y:0,w:v.width,h:v.height};
      const inB=p=>!!p&&p[0]>=b.x&&p[0]<=b.x+b.w&&p[1]>=b.y&&p[1]<=b.y+b.h;
      out.push({name,c:+document.getElementById('yC').textContent||document.getElementById('yC').textContent,vstate:S.vstate,img:document.getElementById('img').getAttribute('src').replace(/.*\//,''),zoom:S.zoom?+S.zoom.z.toFixed(2):null,box:!!S.box,me:inB(m),green:inB(g)})}
    return out});
  const byN=n=>vz.find(o=>o.name===n);
  ok('300, 200 and 150 yd: Flyover, whole hole, no magnification',[300,200,150].every(n=>byN(n).vstate==='fly'&&/tee/.test(byN(n).img)&&!byN(n).box&&byN(n).me&&byN(n).green),vz.slice(0,3));
  ok('100/50/16 yd: Approach image (not a magnified Flyover), golfer and green in the picture at the switch',[100,50,16].every(n=>byN(n).vstate==='approach'&&/approach/.test(byN(n).img)&&byN(n).me&&byN(n).green),vz.map(o=>[o.name,o.vstate,o.img,o.me]));
  ok('progressive zoom grows toward the green (by nearest edge); golfer and green in frame in every Approach case',byN(16).zoom>=byN(50).zoom&&byN(50).zoom>=byN(100).zoom&&byN(100).zoom>1&&vz.filter(o=>o.vstate==='approach').every(o=>o.green&&o.me),vz);

  ok('on, beside and behind the green: Approach image, golfer and green in frame',['centre','left 25 m','right 25 m','behind 30 m'].every(n=>byN(n).vstate==='approach'&&byN(n).me&&byN(n).green),vz.slice(6));
  const cy=await pg.evaluate(()=>{const P=window.__play,S=P.S,o={};P.goHole(8,true);P.goHole(9,true);S.mode='sim';S.me=P.course.alongFromGreen(9,50);P.render();
    o.a=S.vstate;P.cycleView();o.b=S.vstate;P.cycleView();o.c=S.vstate;P.cycleView();o.d=S.vstate;P.setTab('fly');
    S.me=P.course.alongFromGreen(9,150);P.render();P.cycleView();o.far=S.vstate;P.cycleView();o.far2=S.vstate;P.cycleView();o.far3=S.vstate;
    S.me=P.course.alongFromGreen(9,50);P.render();P.openMenu();o.menuFly=!!document.querySelector('#menuList [data-m="fly"]');document.querySelector('#menuList [data-m="fly"]').click();
    o.pinned=S.vstate;o.pinnedImg=document.getElementById('img').getAttribute('src').replace(/.*\//,'');o.pinnedZoom=!!S.box;S.me=P.course.alongFromGreen(9,40);P.render();o.pinnedStays=S.vstate;
    P.cycleView();o.fromPinned=S.vstate;
    const a=P.course.alongFromGreen(9,104),b2=P.course.alongFromGreen(9,96);P.goHole(8,true);P.goHole(9,true);S.me=b2;P.render();P.cycleView();o.j1=S.vstate;S.me=a;P.render();P.cycleView();o.j2=S.vstate;return o});
  ok('inside 100 yd the view button cycles Approach ↔ Green only',cy.a==='approach'&&cy.b==='green'&&cy.c==='approach'&&cy.d==='green',cy);
  ok('beyond 100 yd the view button cycles Flyover → Approach → Green',new Set([cy.far,cy.far2,cy.far3]).size===3&&({green:'fly',fly:'approach',approach:'green'})[cy.far]===cy.far2,cy);
  ok('full-hole Flyover from the menu inside 100 yd: whole hole, unmagnified, kept until the view button is tapped',cy.menuFly&&cy.pinned==='fly'&&/tee/.test(cy.pinnedImg)&&!cy.pinnedZoom&&cy.pinnedStays==='fly'&&cy.fromPinned==='approach',cy);
  ok('100 yd boundary: GPS jitter between 96 and 104 yd keeps the Approach ↔ Green cycle (no flip-flop)',cy.j1==='green'&&cy.j2==='approach',cy);
  await pg.evaluate(()=>{const P=window.__play;P.S.view='tee';P.S.vstate='fly';P.S.viewManual=true;P.render()});
  await pg.click('#mMe');
  await pg.evaluate(()=>{const P=window.__play;P.S.mode='sim';P.S.me=P.course.alongFromGreen(9,300);P.render();window.scrollTo(0,0)});
  await pg.waitForTimeout(300);const box=await (await pg.$('#stage')).boundingBox();
  await pg.mouse.click(box.x+box.width*0.5,box.y+Math.min(box.height*0.45,600-box.y));await pg.waitForTimeout(300);
  const mm=await pg.evaluate(()=>{const S=window.__play.S;return {mode:S.mode,me:S.me,label:S.meLabel,c:document.getElementById('yC').textContent,haz:document.getElementById('haz').innerText.slice(0,200)}});
  ok('Move Me: tapping the picture moves the golfer there (simulated, labelled)',mm.mode==='sim'&&/Tapped/.test(mm.label)&&mm.c!=='—',mm);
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
    return {same:!!after&&after[0]===before[0]&&after[1]===before[1],mode:S.mode,toast:document.getElementById('toast').textContent}});
  ok('tee change in simulation: Hole 9 has no verified tee-set assignment, so the position is kept (never invented) and the golfer is told',ts.same&&ts.mode==='sim'&&/isn’t mapped/.test(ts.toast),ts);
  await pg.click('#simExit');await pg.waitForTimeout(300);
  const ex=await pg.evaluate(()=>({sim:window.__play.S.simActive,mode:window.__play.S.mode,box:document.getElementById('simBox').hidden,pill:document.getElementById('roundBtn').textContent}));
  ok('Exit simulation during a round: simulation off, controls hidden, live GPS resumes (Acquiring)',!ex.sim&&ex.mode==='off'&&ex.box&&/Acquiring/.test(ex.pill),ex);
  const lt=await pg.evaluate(()=>{const P=window.__play,S=P.S,a=P.course.alongFromGreen(9,120);P.fix(a[0],a[1],5);const before=S.me.slice();
    document.getElementById('teeBtn2').click();document.querySelector('#teeList .teebtn[data-t="Red"]').click();document.getElementById('teeGo').click();
    const same=S.me[0]===before[0]&&S.me[1]===before[1];document.getElementById('teeBtn2').click();document.querySelector('#teeList .teebtn[data-t="White"]').click();document.getElementById('teeGo').click();return {same,mode:S.mode}});
  ok('tee change during live play never moves the GPS position',lt.same&&lt.mode==='live',lt);
  while(!/^GREEN/.test(await pg.$eval('#viewBtn',e=>e.textContent))){await pg.click('#viewBtn');await pg.waitForTimeout(150)}
  await pg.waitForTimeout(600);
  const gi=await pg.evaluate(()=>{const i=document.getElementById('greenImg');return i&&{w:i.naturalWidth,src:i.getAttribute('src')}});
  ok('green tab shows the Hole 9 heat map',gi&&gi.w>0&&/heatmap/.test(gi.src),gi);await pg.screenshot({path:path.join(SHOTS,'04_green_heat.png')});
  const g3=await pg.evaluate(()=>({toggle:!!document.getElementById('g3d'),c3d:JSON.stringify(window.COURSE.green_images).includes('contours3d')}));
  ok('Green view: approved greenkit rendering only (no screenshot-style view or toggle)',!g3.toggle&&!g3.c3d,g3);
  const pinUI=await pg.evaluate(()=>!!document.getElementById('inFront')||/ezLocator|pin sheet/i.test(document.body.innerText));
  ok('no daily-pin / EZLocator / pin-sheet controls',!pinUI);
  // scoring
  await pg.click('#scoreBtn');await pg.waitForTimeout(300);
  const d0=await pg.evaluate(()=>({shown:document.getElementById('strokes').textContent,pend:document.getElementById('strokes').classList.contains('pend'),saved:window.__play.R().holes[8].strokes,state:document.getElementById('scState').textContent}));
  ok('score: unsaved hole shows par 4 as a grey default, nothing recorded',d0.shown==='4'&&d0.pend&&d0.saved===null&&/NOT RECORDED/.test(d0.state),d0);
  await pg.click('#sSave');await pg.waitForTimeout(150);
  const d1=await pg.evaluate(()=>({saved:window.__play.R().holes[8].strokes,state:document.getElementById('scState').textContent}));
  ok('score: tapping Save records par without adjusting',d1.saved===4&&/SAVED/.test(d1.state),d1);
  await pg.click('#sPlus');await pg.click('#pPlus');
  const d2=await pg.evaluate(()=>({shown:document.getElementById('strokes').textContent,saved:window.__play.R().holes[8].strokes,state:document.getElementById('scState').textContent}));
  ok('score: changes are pending until Save; the saved score is kept',d2.shown==='5'&&d2.saved===4&&/UNSAVED/.test(d2.state),d2);
  await pg.click('#sSave');await pg.waitForTimeout(150);
  const d3=await pg.evaluate(()=>{const P=window.__play,o={unplayed:P.R().holes[9].strokes};return o});
  ok('score: an unplayed hole is never recorded automatically',d3.unplayed===null,d3);
  const sc=await pg.evaluate(()=>({s:document.getElementById('strokes').textContent,p:document.getElementById('putts').textContent,t:document.getElementById('tStrokes').textContent,par:document.getElementById('tPar').textContent,
    out:[...document.querySelectorAll('#scTable tr.sum')].map(r=>r.innerText.replace(/\s+/g,' '))}));
  ok('scoring: saved 5 with 2 putts; total 5, to par +1',sc.s==='5'&&sc.p==='2'&&sc.t==='5'&&sc.par==='+1',sc);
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
  ok('storage: only falmouth_v1: keys (plus the shared golfer profile key when loaded)',keys.length>0&&keys.every(k=>k.startsWith('falmouth_v1:')||k==='aic_profile_v1'),keys);
  const imgs=await pg.evaluate(async()=>{const out={};for(const s of ['img/hole09_tee.jpg','img/hole09_approach.jpg','img/hole09_heatmap.png']){const r=await fetch(s);out[s]=r.status}return out});
  ok('all images load',Object.values(imgs).every(s=>s===200),imgs);
  // ---- v0.4.0 compact Shot Advisor + private golfer profile
  // A fictional profile is used here (this test is published). With AIC_TEST_PROFILE=<private file> the owner's own checks run too.
  const SYN={schema:'ai-caddie-platform/golfer-profile@1',golfer:'test',distances_are:'typical playing yards (test)',
    clubs:[{name:'Driver',full:[205,215],tee_only:true},{name:'5-Hybrid',full:[175,185]},{name:'7-Iron',full:145},{name:'9-Iron',full:118},
      {name:'X1°',three_quarter:[65,75],full:100},{name:'X2°',quarter:[10,20],half:[30,40],three_quarter:[50,65],controlled:80,full:90},{name:'X3°',half:[15,20],three_quarter:35,full:70}],
    preferences:{reliable_swaps:[{instead_of:'Driver',use:'5-Hybrid',when:'off the tee'}],short_game:{below_yd:90,tight_lie_club:'X2°',tight_lie_avoid:['X3°'],prefer_partial_over_full:true}}};
  const OWN=process.env.AIC_TEST_PROFILE?JSON.parse(fs.readFileSync(process.env.AIC_TEST_PROFILE,'utf8')):null;
  const noAdv=await pg.evaluate(()=>{const P=window.__play;P.enterSim();P.S.me=P.course.alongFromGreen(9,150);P.render();return {hidden:document.getElementById('adv').hidden,prof:!!P.getProfile()}});
  ok('no golfer profile: advisor hidden, app otherwise unchanged',noAdv.hidden&&!noAdv.prof,noAdv);
  const link='http://localhost:8821/?t=1#aicp='+Buffer.from(JSON.stringify(OWN||SYN)).toString('base64url');
  await pg.goto(link);await pg.waitForTimeout(800);
  const imp=await pg.evaluate(()=>({hash:location.hash,href:location.href,stored:!!localStorage.getItem('aic_profile_v1'),toast:document.getElementById('toast').textContent}));
  ok('profile link: stored on the phone, removed from the address bar',imp.stored&&imp.hash===''&&!/aicp/.test(imp.href)&&/saved/.test(imp.toast),{hash:imp.hash,stored:imp.stored,toast:imp.toast});
  const pub=await pg.evaluate(async()=>{const t=(await (await fetch('index.html')).text())+(await (await fetch('course.js')).text())+(await (await fetch('advisor.js')).text());return {clubs:/"clubs"\s*:\s*\[\s*\{/.test(t),aicp:/aicp=[A-Za-z0-9_-]{20}/.test(t)}});
  ok('privacy: no golfer profile data in the published app files',!pub.clubs&&!pub.aicp,pub);
  const a1=await pg.evaluate(()=>{const P=window.__play,S=P.S;P.enterSim();S.me=P.course.alongFromGreen(9,300);P.render();
    const g=id=>document.getElementById(id),b=g('advBar').getBoundingClientRect(),st=g('stage').getBoundingClientRect();
    const o={shown:!g('adv').hidden,collapsed:g('advBody').hidden,l1:g('advL1').textContent,l2:g('advL2').textContent,c1:g('advC1').textContent,c2:g('advC2').textContent,h:Math.round(b.height),below:b.bottom<=innerHeight+0.5&&b.top>=st.top,sw:document.documentElement.scrollWidth<=innerWidth};
    S.me=P.course.alongFromGreen(9,140);P.render();o.c1b=g('advC1').textContent;o.l1b=g('advL1').textContent;o.collapsed2=g('advBody').hidden;return o});
  ok('advisor bar: shown collapsed, anchored on screen over the image bottom, 44–56 px, two labelled clubs, no sideways scroll',a1.shown&&a1.collapsed&&/ATTACK/.test(a1.l1)&&/PLAY SMART/.test(a1.l2)&&a1.c1.length>0&&a1.c2.length>0&&a1.h>=44&&a1.h<=56&&a1.below&&a1.sw,a1);
  ok('advisor keeps updating while collapsed (300 → 140 yd)',a1.collapsed2&&a1.c1b!==a1.c1,a1);
  // v0.4.1 remaining distance: from the projected landing point along the route (dogleg-aware); straight-line case = simple subtraction
  const rd=await pg.evaluate(()=>{const P=window.__play,hd=P.HD[9],h=hd.hole,YD=0.9144,
      at=y=>{let best=null,bd=1e9;for(let k=Math.max(1,y-30);k<=y+30;k+=0.1){const q=P.course.alongFromGreen(9,k),r=q&&P.course.readout(9,q,'sim',null,null);if(r&&r.onCourse&&Math.abs(r.center-y)<bd){bd=Math.abs(r.center-y);best=q}}return best};
    const one=(club,range,y)=>{const ll=y==='tee'?hd.tees[0].ll:at(y),r=P.course.readout(9,ll,'sim',null,null),me=h.frame.toUV(ll[0],ll[1]);
      const prof={schema:'ai-caddie-platform/golfer-profile@1',clubs:[Object.assign({name:club},range)],preferences:{}};
      const a=PAdvisor.recommend({hole:h,me,targetUV:h.centerUV,targetYd:r.center,targetKind:'centre',centreYd:r.center,par:4,teeUVs:[],cfg:P.advisorConfig(prof),posText:PFly.posText,strategy:null});
      const route=h.route(me);route[route.length-1]=h.centerUV;let m=(Array.isArray(range.full)?(range.full[0]+range.full[1])/2:range.full)*YD,land=route[0];
      for(let i=0;i<route.length-1;i++){const d=Math.hypot(route[i+1][0]-route[i][0],route[i+1][1]-route[i][1]);if(m<=d||i===route.length-2){const f=d?m/d:0;land=[route[i][0]+f*(route[i+1][0]-route[i][0]),route[i][1]+f*(route[i+1][1]-route[i][1])];break}m-=d}
      const indep=Math.round(Math.hypot(land[0]-h.centerUV[0],land[1]-h.centerUV[1])/YD);
      return {D:r.center,rem:a.attack.remaining,lo:a.attack.remLo,hi:a.attack.remHi,past:a.attack.past,over:a.attack.overHi,short:a.attack.shortLo,indep,simple:Math.round(r.center-(Array.isArray(range.full)?(range.full[0]+range.full[1])/2:range.full)),bends:route.length}};
    return {i8:one('8-Iron',{full:130},166),dr:one('Driver',{full:[220,230]},'tee'),over:one('9-Iron',{full:[115,125]},120)}});
  ok('remaining: 166 yd with a 130 yd 8-Iron leaves ≈36 yd (straight final line)',Math.abs(rd.i8.rem-36)<=1&&rd.i8.rem===rd.i8.indep&&!rd.i8.past,rd.i8);
  ok('remaining from the tee follows the dogleg (projected landing point, not simple subtraction)',rd.dr.rem===rd.dr.indep&&rd.dr.bends>2&&rd.dr.rem!==rd.dr.simple,rd.dr);
  ok('remaining range and overshoot: 115–125 yd club from 120 yd spans short to past',rd.over.short&&rd.over.over&&rd.over.lo>0&&rd.over.hi>0,rd.over);
  await pg.click('#advBar');await pg.waitForTimeout(150);
  const exB=await pg.evaluate(()=>{const g=id=>document.getElementById(id),b=g('advBar').getBoundingClientRect(),bd=g('advBody').getBoundingClientRect(),rem=[...document.querySelectorAll('#advBody .rem strong')].map(e=>({t:e.textContent,fs:parseFloat(getComputedStyle(e).fontSize)}));
    return {open:!g('advBody').hidden&&bd.height>40,bodyAbove:bd.bottom<=b.top+1,barOn:b.bottom<=innerHeight+0.5,rem,est:/estimate/.test(g('advBody').innerText)}});
  ok('expanded: opens upward above the anchored bar; prominent remaining yardage (large), marked as estimate',exB.open&&exB.bodyAbove&&exB.barOn&&exB.rem.length>=2&&exB.rem.every(r=>/^≈/.test(r.t)&&r.fs>=24)&&exB.est,exB);
  const exA=await pg.evaluate(()=>{const g=id=>document.getElementById(id);return {open:!g('advBody').hidden,txt:g('advBody').innerText,aria:g('advBar').getAttribute('aria-expanded')}});
  ok('expanded: full club and swing, typical range, target distance, reasons, limits (not carry, hazards unverified)',exA.open&&exA.aria==='true'&&/TO GREEN CENTRE \d+ YD/.test(exA.txt)&&/typical/.test(exA.txt)&&/not confirmed carry/.test(exA.txt)&&/(not verified|incomplete)/.test(exA.txt)&&!/safe(?! —)/i.test(exA.txt.replace('never treat a shot as safe','')),{open:exA.open,aria:exA.aria,t:exA.txt.slice(0,60)});
  await pg.click('#advBar');await pg.waitForTimeout(100);
  const col=await pg.evaluate(()=>document.getElementById('advBody').hidden);ok('tap again collapses',col);
  await pg.click('#advBar');await pg.waitForTimeout(100);
  const xb=await pg.evaluate(()=>{const P=window.__play,x=document.querySelector('#advBody .advx'),r=x.getBoundingClientRect(),bd=document.getElementById('advBody').getBoundingClientRect(),me=P.S.me.slice(),c1=document.getElementById('advC1').textContent;
    x.click();return {vis:r.width>=40&&r.height>=40&&r.right>bd.right-60&&r.top<bd.top+60,closed:document.getElementById('advBody').hidden,same:P.S.me[0]===me[0]&&P.S.me[1]===me[1]&&document.getElementById('advC1').textContent===c1}});
  ok('× close button (upper right, 44 px) collapses without changing position or recommendation',xb.vis&&xb.closed&&xb.same,xb);
  const hc=await pg.evaluate(()=>{const P=window.__play,S=P.S;document.getElementById('advBar').click();const before=!document.getElementById('advBody').hidden;P.goHole(8,true);P.goHole(9,true);S.me=P.course.alongFromGreen(9,140);P.render();return {before,after:document.getElementById('advBody').hidden}});
  ok('changing holes collapses the advisor',hc.before&&hc.after,hc);
  // short game and preference logic through the advisor itself, at exact centre yardages on Hole 9
  const logic=await pg.evaluate(([SYN,OWN])=>{const P=window.__play,hd=P.HD[9];
    const at=y=>{let best=null,bd=1e9;for(let k=Math.max(1,y-15);k<=y+15;k+=0.1){const q=P.course.alongFromGreen(9,k),r=q&&P.course.readout(9,q,'sim',null,null);if(r&&r.onCourse&&Math.abs(r.center-y)<bd){bd=Math.abs(r.center-y);best=q}}return best};
    const run=(prof,y)=>{const ll=at(y),r=P.course.readout(9,ll,'sim',null,null),me=hd.hole.frame.toUV(ll[0],ll[1]);
      const a=PAdvisor.recommend({hole:hd.hole,me,targetUV:hd.hole.centerUV,targetYd:r.center,targetKind:'centre',centreYd:r.center,par:4,teeUVs:hd.tees.map(t=>t.uv),cfg:P.advisorConfig(prof),posText:PFly.posText,strategy:null});
      return a.mode==='short'?{mode:a.mode,t:a.tight.club+' '+a.tight.swing,r:a.rough.club+' '+a.rough.swing}:{mode:a.mode,a:a.attack&&a.attack.club,s:a.smart&&a.smart.club}};
    const o={syn70:run(SYN,70),syn80:run(SYN,80),synTL:[]};for(let y=20;y<90;y+=5)o.synTL.push(run(SYN,y).t);
    if(OWN){o.own70=run(OWN,70);o.own80=run(OWN,80);o.ownTL=[];for(let y=10;y<90;y+=5)o.ownTL.push(run(OWN,y).t);o.own150=run(OWN,150);o.own230=run(OWN,230)}
    return o},[SYN,OWN]);
  ok('logic: ¾ before an equally good full swing (70 yd: X1° ¾ over X3° full)',logic.syn70.t==='X1° three_quarter'&&logic.syn70.r==='X1° three_quarter',logic.syn70);
  ok('logic: controlled swing (80 yd: X2° controlled)',logic.syn80.t==='X2° controlled'&&logic.syn80.r==='X2° controlled',logic.syn80);
  ok('logic: a tight-lie-avoided club is never the tight-lie choice (10–85 yd)',logic.synTL.every(t=>!/^X3°/.test(t)),logic.synTL);
  if(OWN){ok('OWNER: 70 yd → ¾ 48° (not full 56°)',/^48° three_quarter$/.test(logic.own70.t)&&/^48° three_quarter$/.test(logic.own70.r),logic.own70);
    ok('OWNER: 80 yd → controlled 52°',logic.own80.t==='52° controlled'&&logic.own80.r==='52° controlled',logic.own80);
    ok('OWNER: never 56° from a tight lie (10–85 yd)',logic.ownTL.every(t=>!/^56°/.test(t)),logic.ownTL)}
  // ---- v0.4.2 ATTACK vs PLAY SMART: a preferred-club lay-up short of a front hazard (fictional profile; owner checks below)
  const SYN2=Object.assign({},SYN,{clubs:[{name:'Driver',full:[220,230],tee_only:true},{name:'5-Hybrid',full:[190,200]},{name:'7-Hybrid',full:[160,170]},{name:'6-Iron',full:150},{name:'7-Iron',full:140},{name:'8-Iron',full:130},{name:'9-Iron',full:120},{name:'X1°',three_quarter:[65,75],full:100},{name:'X2°',controlled:80,full:90}],
    preferences:{favoured_clubs:['8-Iron'],reliable_swaps:[{instead_of:'Driver',use:'5-Hybrid',when:'off the tee'}],short_game:{below_yd:90,tight_lie_club:'X2°',prefer_partial_over_full:true}}});
  const ps=await pg.evaluate(([SYN2,SYN,OWN])=>{const P=window.__play,hd=P.HD[9],h=hd.hole,at=y=>{let best=null,bd=1e9;for(let k=Math.max(1,y-30);k<=y+30;k+=0.1){const q=P.course.alongFromGreen(9,k),r=q&&P.course.readout(9,q,'sim',null,null);if(r&&r.onCourse&&Math.abs(r.center-y)<bd){bd=Math.abs(r.center-y);best=q}}return best};
    const run=(prof,y)=>{const ll=y==='tee'?hd.tees[0].ll:at(y),r=P.course.readout(9,ll,'sim',null,null),me=h.frame.toUV(ll[0],ll[1]);const a=PAdvisor.recommend({hole:h,me,targetUV:h.centerUV,targetYd:r.center,targetKind:'centre',centreYd:r.center,par:4,teeUVs:hd.tees.map(t=>t.uv),cfg:P.advisorConfig(prof),posText:PFly.posText,strategy:null});
      return a.mode==='short'?{mode:'short'}:{D:r.center,a:a.attack.club,s:a.smart.club,kind:a.kind,rem:a.smart.remaining,note:a.smart.note}};
    const o={s163:run(SYN2,163),s130:run(SYN2,130),s140:run(SYN2,140),tee:run(SYN2,'tee'),s230:run(SYN2,230),noPref163:run(SYN,163)};
    if(OWN){o.o163=run(OWN,163);o.o130=run(OWN,130)}return o},[SYN2,SYN,OWN]);
  ok('163 yd: ATTACK 7-Hybrid, PLAY SMART preferred 8-Iron lay-up leaving ≈33 yd; tight margin, never "safe"',ps.s163.a==='7-Hybrid'&&ps.s163.s==='8-Iron'&&ps.s163.kind==='layup-front'&&Math.abs(ps.s163.rem-33)<=1&&/tight margin/.test(ps.s163.note)&&/not a guarantee/.test(ps.s163.note)&&!/\bsafe\b/i.test(ps.s163.note),ps.s163);
  ok('no forced alternative when the preferred club cannot lay up short (130 and 140 yd: same club)',ps.s130.kind==='same'&&ps.s130.s===ps.s130.a&&ps.s140.kind!=='layup-front',[ps.s130,ps.s140]);
  ok('long tee shot unchanged: Driver vs the preferred 5-Hybrid',ps.tee.a==='Driver'&&ps.tee.s==='5-Hybrid'&&ps.tee.kind==='pref-tee',ps.tee);
  ok('out of reach (230 yd): lay-up leaving a full swing, unchanged',ps.s230.kind==='leave',ps.s230);
  ok('without a preferred club that fits, PLAY SMART is not a front lay-up with an arbitrary club',ps.noPref163.kind!=='layup-front'||['5-Hybrid'].indexOf(ps.noPref163.s)>=0,ps.noPref163);
  if(OWN){ok('OWNER: 163 yd → ATTACK 7-Hybrid | PLAY SMART 8-Iron (≈33 left, tight margin)',ps.o163.a==='7-Hybrid'&&ps.o163.s==='8-Iron'&&Math.abs(ps.o163.rem-33)<=1,ps.o163);
    ok('OWNER: 130 yd → 8-Iron with no forced alternative',ps.o130.a==='8-Iron'&&ps.o130.kind==='same',ps.o130)}
  const ab=await pg.evaluate(()=>{const P=window.__play,S=P.S,g=id=>document.getElementById(id),at=y=>{let best=null,bd=1e9;for(let k=Math.max(1,y-15);k<=y+15;k+=0.1){const q=P.course.alongFromGreen(9,k),r=q&&P.course.readout(9,q,'sim',null,null);if(r&&r.onCourse&&Math.abs(r.center-y)<bd){bd=Math.abs(r.center-y);best=q}}return best};
    S.me=at(80);P.render();return {l1:g('advL1').textContent,l2:g('advL2').textContent,c1:g('advC1').textContent,c2:g('advC2').textContent}});
  ok('short game bar: TIGHT LIE | ROUGH with swing abbreviations (Ctrl)',ab.l1==='TIGHT LIE'&&ab.l2==='ROUGH'&&/ · Ctrl$/.test(ab.c1)&&/ · Ctrl$/.test(ab.c2),ab);
  await pg.click('#menuBtn');await pg.click('#menuList [data-m="adv"]');await pg.waitForTimeout(150);
  const off=await pg.evaluate(()=>document.getElementById('adv').hidden);ok('club advice can be turned off (⋯ menu)',off);
  await pg.click('#menuBtn');await pg.click('#menuList [data-m="adv"]');await pg.waitForTimeout(150);
  const on=await pg.evaluate(()=>!document.getElementById('adv').hidden);ok('…and back on',on);
  await pg.click('#simExit');await pg.waitForTimeout(200);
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
    const sc2=await p2.evaluate(()=>{window.scrollTo(0,4000);const r=document.getElementById('viewBtn').getBoundingClientRect(),y=document.getElementById('yC').getBoundingClientRect();return {scrolled:scrollY,navTop:Math.round(r.top),navBottom:Math.round(r.bottom),yardTop:Math.round(y.top)}});
    await p2.evaluate(()=>window.scrollTo(0,0));
    ok(dn+': navigation row and yardages stay on screen when the page is scrolled',sc2.scrolled>0&&sc2.navTop>=0&&sc2.navBottom<=260&&sc2.yardTop>=0,sc2);
    if(dn==='iPhone SE'||dn==='iPhone 13'||dn==='iPhone 15 Pro Max'){
      await p2.evaluate(p=>localStorage.setItem('aic_profile_v1',p),JSON.stringify(SYN));await p2.reload();await p2.waitForTimeout(700);
      const vis=await p2.evaluate(()=>{const P=window.__play,S=P.S,out=[],at=y=>{let best=null,bd=1e9;for(let k=Math.max(1,y-30);k<=y+30;k+=0.2){const q=P.course.alongFromGreen(9,k),r=q&&P.course.readout(9,q,'sim',null,null);if(r&&r.onCourse&&Math.abs(r.center-y)<bd){bd=Math.abs(r.center-y);best=q}}return best};
        P.enterSim();for(const y of [300,166,100,50]){S.me=at(y);P.render();window.scrollTo(0,0);const a=document.getElementById('adv'),b=document.getElementById('advBar').getBoundingClientRect(),top=document.querySelector('.top').getBoundingClientRect();
          out.push({y,view:S.vstate,shown:!a.hidden,top:Math.round(b.top),bottom:Math.round(b.bottom),vh:innerHeight,ok:!a.hidden&&b.top>=top.bottom&&b.bottom<=innerHeight+0.5})}
        P.cycleView();while(S.vstate!=='green')P.cycleView();P.render();const g=document.getElementById('adv');const onGreen=!g.offsetParent;P.setTab('score');const onScore=!document.getElementById('adv').offsetParent;P.setTab('fly');
        const app=out.filter(o=>o.view==='approach');let cover=true;if(app.length){S.me=at(50);P.render();const hd=P.HD[9],v=hd.views[S.view],st=document.getElementById('stage').getBoundingClientRect(),bx=S.box||{x:0,y:0,w:v.width,h:v.height},
          pr=uv=>{const p=v.V.project(uv[0],uv[1]);return st.top+(p[1]-bx.y)/bx.h*st.height},barTop=document.getElementById('advBar').getBoundingClientRect().top;
          cover=pr(hd.hole.frame.toUV(S.me[0],S.me[1]))<barTop&&pr(hd.hole.centerUV)<barTop}
        return {out,onGreen,onScore,cover}});
      ok(dn+': advisor bar on screen without scrolling at 300, 166, 100 and 50 yd; hidden on Green and Score',vis.out.every(o=>o.ok)&&vis.onGreen&&vis.onScore,vis);
      ok(dn+': at 50 yd the golfer and the green are not under the advisor bar',vis.cover,vis.cover);
      await p2.evaluate(()=>{localStorage.removeItem('aic_profile_v1');window.scrollTo(0,0)});await p2.reload();await p2.waitForTimeout(500)}
    ok(dn+': nav in one row, nav, round, menu and score targets at least 44 px, no sideways scroll',L.oneRow&&L.navH>=44&&L.sw<=L.vw,L);
    await p2.screenshot({path:path.join(SHOTS,'07_'+dn.replace(/ /g,'_')+'.png')});await c2.close()}
  fs.writeFileSync(path.join(SHOTS,'test_result.json'),JSON.stringify(R,null,1));
  console.log(fails?`${fails} FAILED`:'ALL PASS',Object.keys(R.checks).length,'checks');
  await b.close();srv.close();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
