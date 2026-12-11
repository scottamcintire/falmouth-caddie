/* Pocasset V3 — AI Caddie Shot Advisor engine (no drawing code; hole-independent).
   Input: a PGeo.Hole, the golfer's position (hole frame, metres), the distance to the target (the header's V2.3.1 yardage
   to today's valid pin, else the green centre), and ADVISOR_CONFIG. Output: ATTACK and PLAY SMART, each with club, swing,
   expected distance, distance remaining, and a risk / advantage line, plus which one is starred.
   Honesty rules: hazards are used only as mapped (status shown); distances are estimates, so no "carries the hazard"
   claims; a shorter shot is never called safe; if nothing meaningfully different exists, Play Smart = Attack.
   Works in browsers (window.PAdvisor) and in Node (module.exports) for tests.
   Platform v0.6 (BL-052): every shot is a STRAIGHT line from the golfer. For each club and swing the engine searches the aim
   directions whose flight stays within a corridor of +/-corridor_half_yd around the playing line (doglegs included) and
   picks the one that lands nearest the line (inside the mapped fairway first, when one is mapped). Remaining yardage is
   from that landing point. A shot with no such line is flagged and not offered. No fairway mapped: the corridor rule is
   used alone and the output says so; no geometry is invented. If no meaningfully different alternative exists, the
   result is single (one recommendation). Hazard positions and carries are never claimed as verified. */
(function (root) {
  'use strict';
  var YD = 0.9144, SWINGS = ['quarter', 'half', 'three_quarter', 'controlled', 'full'],   // platform: 'controlled' = between ¾ and full
      SWING_TXT = { quarter: '¼ SWING', half: '½ SWING', three_quarter: '¾ SWING', controlled: 'CONTROLLED', full: 'FULL' }, SWING_SHORT = { quarter: '¼', half: '½', three_quarter: '¾', controlled: 'Ctrl', full: 'FULL' };
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function inRing(q, ring) { var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) { var a = ring[i], b = ring[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  // point m metres along polyline L; past the end it continues in the last segment's direction
  function along(L, m) {
    for (var i = 0; i < L.length - 1; i++) { var d = dist(L[i], L[i + 1]); if (m <= d || i === L.length - 2) { var f = d ? m / d : 0; return [L[i][0] + f * (L[i + 1][0] - L[i][0]), L[i][1] + f * (L[i + 1][1] - L[i][1])]; } m -= d; }
    return L[0];
  }
  function segD(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  function polyD(p, L) { var m = Infinity; for (var i = 0; i < L.length - 1; i++) { var d = segD(p, L[i], L[i + 1]); if (d < m) m = d; } return m; }
  // signed offset of p from polyline L: + = golfer's right (hole frame: u = right, v = forward)
  function side(p, L) { var bi = 0, bd = Infinity; for (var i = 0; i < L.length - 1; i++) { var d = segD(p, L[i], L[i + 1]); if (d < bd) { bd = d; bi = i; } }
    var a = L[bi], b = L[bi + 1], cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); return cr < 0 ? bd : -bd; }
  function options(cfg) {
    var out = [];
    cfg.clubs.forEach(function (c) {
      SWINGS.forEach(function (s, si) {
        var d = c[s]; if (d == null) return;
        var lo = Array.isArray(d) ? d[0] : d, hi = Array.isArray(d) ? d[1] : d;
        out.push({ club: c.name, swing: s, swingText: SWING_SHORT[s], full: s === 'full', lo: lo, hi: hi, mid: (lo + hi) / 2, teeOnly: !!c.tee_only, order: si });
      });
    });
    return out;
  }
  function rangeTxt(o) { return o.lo === o.hi ? o.lo + ' yd' : o.lo + '–' + o.hi + ' yd'; }
  function hzName(h, posText) { return (h.cls === 'water' ? 'pond' : 'bunker') + (h.position && h.position !== 'across' ? ' (' + posText(h.position) + ')' : ''); }

  /* args: {hole, me:[u,v], targetUV, targetYd, targetKind:'flag'|'centre', centreYd, par, teeUVs:[[u,v]...], cfg, posText} */
  function recommend(a) {
    var cfg = a.cfg, R = cfg.rules, D = a.targetYd, posText = a.posText || function (p) { return p; };
    var onTee = (a.teeUVs || []).some(function (t) { return dist(t, a.me) / YD <= R.tee_radius_yd; }) ||
                a.hole.feats.some(function (f) { return f.cls === 'tee' && f.type === 'Polygon' && inRing(a.me, f.uv); });
    var verified = true, haz = a.hole.hazards(a.me, { corridor_m: R.corridor_yd * YD, max: Infinity })
      .map(function (h) { if (h.status !== 'verified') verified = false; return { id: h.id, cls: h.cls, position: h.position, status: h.status, reach: h.reach / YD, carry: h.carry / YD }; })
      .filter(function (h) { return h.reach <= D + R.hazard_lookahead_yd; });
    var base = { targetYd: D, targetKind: a.targetKind, onTee: onTee, hazardsVerified: verified && haz.length > 0, hazardCount: haz.length,
                 basis: verified && haz.length ? 'hazard-checked' : 'distance-based' };
    var all = options(cfg), minLo = Math.min.apply(null, all.map(function (o) { return o.lo; }));
    if (inRing(a.me, a.hole.green) || D < minLo) return Object.assign(base, { mode: 'green', message: D < minLo ? 'Inside ' + minLo + ' yd — shorter than any distance in your table.' : 'On the green — putt.' });

    var route = a.hole.route(a.me); route[route.length - 1] = a.targetUV;
    // ---- v0.6 straight-line geometry (BL-052)
    var me = a.me, T = a.targetUV, n = route.length, lastD = dist(route[n - 2], route[n - 1]) || 1;
    var Lx = route.concat([[T[0] + (T[0] - route[n - 2][0]) / lastD * 60, T[1] + (T[1] - route[n - 2][1]) / lastD * 60]]);   // line + 60 m past the target
    // corridor = within corridor_half_yd of the playing line, or within rough_allowance_yd of the mapped fairway or green
    var W = (R.corridor_half_yd != null ? R.corridor_half_yd : 15) * YD, RA = (R.rough_allowance_yd != null ? R.rough_allowance_yd : 10) * YD;
    var fws = a.hole.feats.filter(function (f) { return f.cls === 'fairway' && f.type === 'Polygon'; }), fwMapped = fws.length > 0;
    function inPlay(p) { return inRing(p, a.hole.green) || fws.some(function (f) { return inRing(p, f.uv); }); }
    function fwGap(p) { var m = Infinity; fws.forEach(function (f) { for (var i = 0; i < f.uv.length - 1; i++) m = Math.min(m, segD(p, f.uv[i], f.uv[i + 1])); }); return m; }
    function gGap(p) { var g = a.hole.green, m = Infinity; for (var i = 0; i < g.length - 1; i++) m = Math.min(m, segD(p, g[i], g[i + 1])); return m; }
    var corrMemo = {};
    function inCorr(p) { var k = Math.round(p[0] / 1.5) + ',' + Math.round(p[1] / 1.5); if (corrMemo[k] === undefined) corrMemo[k] = inCorr0(p); return corrMemo[k]; }   // 1.5 m cells
    function inCorr0(p) { return polyD(p, Lx) <= W || inPlay(p) || gGap(p) <= RA || (fwMapped && fwGap(p) <= RA); }
    var baseAng = Math.atan2(T[1] - me[1], T[0] - me[0]);
    function flightOK(ang, m) { var ux = Math.cos(ang), uy = Math.sin(ang); for (var t = 3; t <= m; t += 3) if (!inCorr([me[0] + ux * t, me[1] + uy * t])) return false; return inCorr([me[0] + ux * m, me[1] + uy * m]); }
    var aimCache = {}, hzFeat = {}; a.hole.feats.forEach(function (f) { if (f.cls === 'bunker' || f.cls === 'water') hzFeat[f.id] = f.uv; });
    function aimFor(yd) {   // best straight line of length yd that stays in the corridor; null if none
      if (aimCache[yd] !== undefined) return aimCache[yd];
      var m = yd * YD, best = null, cands = [], onL = null;
      for (var i = 0; i < Lx.length - 1 && !onL; i++) { var sa = Lx[i], sb = Lx[i + 1], sd = dist(sa, sb);   // exact on-line landing first
        for (var t = 0; t <= sd; t += 0.5) { var q = [sa[0] + (sb[0] - sa[0]) * t / sd, sa[1] + (sb[1] - sa[1]) * t / sd]; if (dist(q, me) >= m) { onL = q; break; } } }
      if (onL) cands.push(Math.atan2(onL[1] - me[1], onL[0] - me[0]));
      for (var k = -75; k <= 75; k += 1.5) cands.push(baseAng + k * Math.PI / 180);
      for (var ci = 0; ci < cands.length; ci++) {
        var ang = cands[ci]; if (!flightOK(ang, m)) continue;
        var land = [me[0] + Math.cos(ang) * m, me[1] + Math.sin(ang) * m], off = polyD(land, Lx), ip = fwMapped && inPlay(land);
        var sc = (fwMapped && !ip ? 1000 : 0) + off + dist(land, T) * 0.01;
        if (!best || sc < best.sc) best = { ang: ang, land: land, sc: sc, off: off, inPlay: ip };
      }
      return (aimCache[yd] = best);
    }
    var CUT = (R.dogleg_cut_yd != null ? R.dogleg_cut_yd : 10) * YD;
    // how far a straight flight strays from the playing line (or from the direct line to the green, when that line is itself in the corridor)
    function maxOff(ang, m) { var ux = Math.cos(ang), uy = Math.sin(ang), mo = 0, Dl = [me, landAt(baseAng, 600)];
      for (var t = 3; t <= m; t += 3) { var q = [me[0] + ux * t, me[1] + uy * t], d = polyD(q, Lx); if (directOK) d = Math.min(d, polyD(q, Dl)); mo = Math.max(mo, d); } return mo; }
    function landAt(ang, yd) { return [me[0] + Math.cos(ang) * yd * YD, me[1] + Math.sin(ang) * yd * YD]; }
    var directOK = flightOK(baseAng, Math.min(dist(me, T), 400 * YD));
    function evalShot(o) {
      var aim = aimFor(o.mid), ang = aim ? aim.ang : baseAng, land = aim ? aim.land : landAt(baseAng, o.mid), rem = dist(land, a.targetUV) / YD, risks = [];
      haz.forEach(function (h) {
        // v0.6: a side hazard (not across the line, not in front of the green) is in play only if its mapped outline comes
        // within the lateral tolerance (side_tolerance_pct of the distance, at least side_tolerance_min_yd) of this shot's landing zone
        if (h.position !== 'across' && !/^green-front/.test(h.position || '')) {
          var hf = hzFeat[h.id], tol = Math.max(R.side_tolerance_min_yd != null ? R.side_tolerance_min_yd : 8, o.mid * (R.side_tolerance_pct != null ? R.side_tolerance_pct : 7) / 100) * YD;
          if (hf) { var z0 = landAt(ang, o.lo), z1 = landAt(ang, o.hi), md = Infinity;
            for (var vi = 0; vi < hf.length; vi++) md = Math.min(md, segD(hf[vi], z0, z1));
            if (!inRing(z0, hf) && !inRing(z1, hf) && md > tol) return; }
        }
        var unv = h.status !== 'verified' ? ' (position unverified)' : '';
        var r = Math.round(h.reach), c = Math.round(h.carry), nm = hzName(h, posText);
        var line = h.cls === 'water' || h.position === 'across' || /^green-front/.test(h.position || '');
        if (o.lo <= h.carry && o.hi >= h.reach) risks.push({ id: h.id, cls: h.cls, kind: 'in', line: line, text: (line ? 'In range of mapped ' : 'Side bunker in range: ') + nm + ' ' + r + '–' + c + unv });
        else if (h.cls === 'water' && o.lo > h.carry && o.lo - h.carry < R.water_carry_margin_yd) risks.push({ id: h.id, cls: h.cls, kind: 'fly', line: true, text: 'Must fly pond (far edge ' + c + '); carry unconfirmed' + unv });
        else if (h.cls === 'water' && o.hi < h.reach && h.reach - o.hi < R.water_short_margin_yd) risks.push({ id: h.id, cls: h.cls, kind: 'short', line: true, text: 'Ends ≤' + Math.ceil(h.reach - o.hi) + ' yd short of pond' + unv });
      });
      var cut = aim ? maxOff(ang, Math.min(o.mid * YD, dist(me, T))) : 0;
      if (aim && cut > CUT) risks.push({ id: 'cut', cls: 'corridor', kind: 'cut', line: true, text: 'Straight line cuts the dogleg: passes up to ~' + Math.round(cut / YD) + ' yd off the playing line (trees not mapped)' });
      if (!aim) risks.push({ id: 'corridor', cls: 'corridor', kind: 'corridor', line: true, text: 'No straight line of ~' + Math.round(o.mid) + ' yd stays in the playing corridor (dogleg; trees not mapped)' });
      risks.sort(function (x, y) { return (y.line ? 1 : 0) - (x.line ? 1 : 0); });
      var remAt = function (y) { return Math.round(dist(landAt(ang, y), a.targetUV) / YD); };   // v0.6: along the same straight line as the chosen aim; estimates, not outcomes
      var sd = side(land, Lx) / YD;
      return Object.assign({}, o, { ok: !!aim, cut: aim && cut > CUT, landOff: Math.round(sd), inFairway: fwMapped ? !!(aim && aim.inPlay) : null, fwGap: fwMapped && aim && !aim.inPlay ? Math.round(fwGap(land) / YD) : 0, remaining: Math.round(rem), remLo: remAt(o.lo), remHi: remAt(o.hi), overHi: o.hi > D + 0.5, shortLo: o.lo < D - 0.5, past: o.mid > D + 0.5, risks: risks, lr: risks.filter(function (r) { return r.line; }), range: rangeTxt(o) });
    }
    var ev = all.filter(function (o) { return !o.teeOnly || onTee; }).map(evalShot);
    var SG = cfg.preferences.short_game;
    if (SG && D < SG.below_yd) {   // short game: TIGHT LIE vs ROUGH, no star (the golfer sees the lie; the app can't)
      var gapOf = function (e) { return D < e.lo ? e.lo - D : D > e.hi ? D - e.hi : 0; };
      var part = function (e) { return e.swing === 'three_quarter' || (SG.prefer_partial_over_full && e.swing === 'controlled'); };   // platform: partial (¾ / controlled) before an equally good full swing
      var best = function (list) { return list.slice().sort(function (x, y) {
        return gapOf(x) - gapOf(y) ||
          ((SG.prefer_three_quarter_over_full || SG.prefer_partial_over_full) ? (x.swing === 'full' && part(y) ? 1 : part(x) && y.swing === 'full' ? -1 : 0) : 0) ||
          Math.abs(x.mid - D) - Math.abs(y.mid - D); })[0]; };
      var why34 = function (e, list) { return part(e) && list.some(function (o) { return o.swing === 'full' && gapOf(o) === 0; }) ? ' · ' + SWING_SHORT[e.swing] + ' rather than full' : ''; };
      var hz = function (e) { return e.lr.length ? ' · ' + e.lr[0].text : ''; };
      var avoid = SG.tight_lie_avoid || [], evT = ev.filter(function (e) { return avoid.indexOf(e.club) < 0; });   // platform: clubs never suggested from a tight lie
      var tlName = SG.tight_lie_club, tlOwn = evT.filter(function (e) { return e.club === tlName && gapOf(e) === 0; });
      var tight = tlOwn.length ? best(tlOwn) : best(evT.length ? evT : ev), rough = best(ev);
      var tShort = String(tlName).replace(' Wedge', '');
      var tNote = (tlOwn.length ? 'Your ' + tShort + ' from tight lies' : tight.club === tlName ? 'Your ' + tShort + ', nearest swing (' + (D < tight.lo ? 'a bit softer' : 'a bit firmer') + ')' : 'No ' + tShort + ' swing fits: closest club') + why34(tight, tlOwn.length ? tlOwn : evT) + hz(tight);
      var rNote = (rough === tight ? 'Same as tight lie' : 'Closest club and swing' + why34(rough, ev)) + hz(rough);
      function sc(e, note) { return { club: e.club, swing: e.swing, swingText: e.swingText, range: e.range, lo: e.lo, hi: e.hi, remaining: e.remaining, remLo: e.remLo, remHi: e.remHi, overHi: e.overHi, shortLo: e.shortLo, past: e.past, warn: e.lr.length > 0, risks: e.risks.map(function (r) { return r.text; }), note: note }; }
      return Object.assign(base, { mode: 'short', tight: sc(tight, tNote), rough: sc(rough, rNote) });
    }
    if (!ev.length) return Object.assign(base, { mode: 'green', message: 'No club in your table for this position.' });
    var maxHi = Math.max.apply(null, ev.map(function (e) { return e.hi; })), inRange = D <= maxHi + R.reach_tolerance_yd, reach = inRange && directOK;
    var evOK = ev.filter(function (e) { return e.ok; }); if (!evOK.length) evOK = ev;
    function closest(list, yd) { return list.slice().sort(function (x, y) { return Math.abs(x.mid - yd) - Math.abs(y.mid - yd) || (y.full - x.full) || (y.mid - x.mid); })[0]; }
    function longest(list) { return list.slice().sort(function (x, y) { return y.mid - x.mid || (y.full - x.full); })[0]; }
    function waterIn(e) { return e.risks.some(function (r) { return r.cls === 'water' && r.kind === 'in'; }); }
    var attack;
    if (reach) attack = closest(evOK, D);
    else { var dry = evOK.filter(function (e) { return !waterIn(e); }); attack = longest(dry.length ? dry : evOK); }

    var prefs = cfg.preferences.more_reliable;
    function noNew(e) { return e.lr.every(function (r) { return attack.lr.some(function (x) { return x.id === r.id; }); }); }
    function find(club, swing) { return ev.filter(function (e) { return e.club === club && e.swing === swing; })[0]; }
    function preferSwap(pick, pool) {   // a stated "more reliable" alternative in the same pool replaces the pick
      var p = prefs.filter(function (q) { return q.instead_of === pick.club; })[0], alt = p && find(p.use, p.swing);
      return alt && pool.indexOf(alt) >= 0 ? { e: alt, note: p.note } : { e: pick, note: null };
    }
    var smart = null, why = '', kind = '', stratGo = false, st = a.strategy;
    // 0. the owner's rule for this hole (not off the tee on a par 4/5)
    if (st && !(onTee && a.par > 3)) {
      var cy = a.centreYd != null ? a.centreYd : D;
      if (!st.always_lay_up && st.go_for_green_within_yd != null && cy <= st.go_for_green_within_yd) stratGo = true;
      else {
        var front = haz.filter(function (h) { return h.reach < D && ((h.cls === 'water' && h.position === 'across') || /^green-front/.test(h.position || '')); })
                       .sort(function (x, y) { return x.reach - y.reach; })[0];
        if (front) {
          var ly = ev.filter(function (e) { return e !== attack && e.hi <= front.reach - R.layup_buffer_yd && !e.lr.length; });
          if (ly.length) { var s0 = preferSwap(longest(ly), ly); smart = s0.e; kind = 'strategy';
            why = st.note + ' · ends ' + Math.floor(front.reach - smart.hi) + '+ yd short of ' + (front.cls === 'water' ? 'pond' : 'front bunker'); }
        }
      }
    }
    // 1. stated reliability preference over the Attack club
    var pf = prefs.filter(function (q) { return q.instead_of === attack.club; })[0], sw = pf && find(pf.use, pf.swing);
    var teeNote = null;
    if (!smart && sw && sw !== attack && noNew(sw)) {
      smart = sw; why = pf.note; kind = pf.off_tee_favoured && onTee ? 'pref-tee' : 'pref';
      // Par 4/5 tee: Driver earns the star only if it is what brings the green into range for the next shot
      // (in range = within your longest fairway club, and inside your go-for-it distance if this hole has one).
      if (onTee && a.par > 3 && kind === 'pref-tee') {
        var fw = ev.filter(function (e) { return !e.teeOnly; }), goYd = Math.max.apply(null, fw.map(function (e) { return e.hi; })) + R.reach_tolerance_yd;
        if (st && st.go_for_green_within_yd != null) goYd = Math.min(goYd, st.go_for_green_within_yd);
        if (sw.remaining <= goYd) why = 'Leaves ~' + sw.remaining + ': green in range for shot 2 without driver · ' + pf.note;
        else if (attack.remaining <= goYd) { kind = 'pref'; teeNote = 'Only driver leaves the green in range for shot 2 (~' + attack.remaining + ')'; }
        else why = 'Driver doesn\'t bring the green in range for shot 2 either · ' + pf.note;
      }
    }
    // 2. Attack has a water risk: lay up short of the water's near edge
    var wr = attack.lr.filter(function (r) { return r.cls === 'water'; })[0];
    if (!smart && wr) {
      var W = haz.filter(function (h) { return h.id === wr.id; })[0];
      var lay = ev.filter(function (e) { return e !== attack && e.hi <= W.reach - R.layup_buffer_yd && !e.lr.length; });
      if (lay.length) { var s = preferSwap(longest(lay), lay); smart = s.e; kind = 'layup';
        why = 'Ends ' + Math.floor(W.reach - smart.hi) + '+ yd short of pond' + (s.note ? ' · ' + s.note : ''); }
    }
    // 2b. (v0.6) Attack's straight line cuts a dogleg corner: the longest club that stays near the playing line
    if (!smart && attack.cut) {
      var reachMax = Math.max.apply(null, ev.filter(function (e) { return !e.teeOnly; }).map(function (e) { return e.hi; })) + R.reach_tolerance_yd;
      var nc = ev.filter(function (e) { return e !== attack && e.ok && !e.cut && !e.lr.length && e.remaining <= reachMax; });
      if (nc.length) { var s3 = preferSwap(longest(nc), nc); smart = s3.e; kind = 'corner';
        why = 'Plays to the corner of the dogleg: the straight line stays within ~' + Math.round(CUT / YD) + ' yd of the playing line' + (s3.note ? ' · ' + s3.note : ''); }
    }
    // 3. Attack has a bunker risk on a reachable shot: nearest alternative with no mapped hazard in range
    if (!smart && reach && attack.lr.length) {
      var clean = ev.filter(function (e) { return e !== attack && !e.lr.length && D - e.mid <= R.alt_max_shorter_yd && e.mid <= D + R.reach_tolerance_yd; });
      if (clean.length) { smart = closest(clean, D); kind = 'avoid'; why = 'No mapped hazard in range'; }
    }
    // 3b. (platform v0.4.2) Reachable green guarded on the line by a front hazard (water across, or green-front bunker):
    // offer a genuine lay-up with one of the golfer's PREFERRED clubs (profile: favoured clubs + 'more reliable' swap
    // clubs) that ends short of the hazard's near edge and leaves at most layup_max_leave_yd. Ranking: a buffer of at
    // least layup_buffer_yd first, then the longest. The margin is reported (tight if under the buffer). Never 'safe';
    // no dispersion or carry assumed. No preferred club fits -> no forced alternative.
    if (!smart && reach) {
      var fh = haz.filter(function (h) { return h.reach < D && ((h.cls === 'water' && h.position === 'across') || /^green-front/.test(h.position || '')); })
                  .sort(function (x, y) { return x.reach - y.reach; })[0];
      if (fh) {
        var pref = (cfg.preferences.favoured || []).concat(prefs.map(function (q) { return q.use; })), fr = Math.round(fh.reach);
        var maxLeave = R.layup_max_leave_yd != null ? R.layup_max_leave_yd : 60;
        var lu = ev.filter(function (e) { return e.club !== attack.club && pref.indexOf(e.club) >= 0 && e.hi < fr && !e.lr.length && e.remaining <= maxLeave; });
        if (lu.length) {
          var m = function (e) { return fr - e.hi; };
          smart = lu.slice().sort(function (x, y) { return (m(y) >= R.layup_buffer_yd) - (m(x) >= R.layup_buffer_yd) || y.mid - x.mid; })[0];
          kind = 'layup-front'; var mg = m(smart), nm = fh.cls === 'water' ? 'the pond' : 'the front bunker';
          why = 'Your preferred club, laying up short of ' + nm + ' (starts ' + fr + ', carry ' + Math.round(fh.carry) + '): ends ~' + mg + ' yd short' +
                (mg < R.layup_buffer_yd ? ' — tight margin' : '') + ' · not a guarantee';
          var fc = Math.round(fh.carry); if (!teeNote && !attack.lr.length && attack.lo > fc) teeNote = 'Must fly ' + nm + ' (carry ' + fc + '): short end of range clears it by ~' + (attack.lo - fc) + ' yd · not a guarantee';
        }
      }
    }
    // 4. Attack goes at today's pin: play to the centre of the green instead
    if (!smart && a.targetKind === 'flag' && a.centreYd != null) {
      var cc = closest(ev, a.centreYd);
      if (cc !== attack && noNew(cc)) { smart = cc; kind = 'centre'; why = 'Plays to green centre (' + a.centreYd + ')'; }
    }
    // 5. Green out of reach: leave a full-swing distance from your table
    if (!smart && !reach) {
      var fulls = ev.filter(function (e) { return e.full && e.lo === e.hi && e.lo <= R.full_leave_max_yd; });
      var leave = ev.filter(function (e) { return e !== attack && noNew(e) && fulls.some(function (f) { return Math.abs(f.lo - e.remaining) <= R.full_leave_tolerance_yd; }); });
      if (leave.length) { var s2 = preferSwap(longest(leave), leave); smart = s2.e; kind = 'leave';
        var fm = fulls.filter(function (f) { return Math.abs(f.lo - smart.remaining) <= R.full_leave_tolerance_yd; }).sort(function (x, y) { return Math.abs(x.lo - smart.remaining) - Math.abs(y.lo - smart.remaining); })[0];
        why = 'Leaves ~' + smart.remaining + ': full ' + fm.club + (s2.note ? ' · ' + s2.note : ''); }
    }
    // 6. (platform v0.9, golfer-specific) approach-layup rule from the golfer's PROFILE (preferences.approach_layup): for an
    // approach longer than min_distance_yd, ALWAYS evaluate a distinct PLAY SMART lay-up, reachable green or not, and
    // without needing a mapped hazard. Full swings only. A lay-up must be meaningfully shorter than Attack, stay on the
    // playing line (dogleg-aware), have no mapped hazard in range, and finish on the mapped fairway when one is mapped.
    // Ranking: avoided clubs and avoided leave-distances last; then a desirable remaining distance (a full swing of a
    // highly preferred club, then of a preferred club); then club preference; then the longer lay-up. If nothing
    // viable remains, say why; never invent one. Not a universal rule: with no approach_layup in the profile nothing changes.
    var AL = cfg.preferences.approach_layup, layupRule = null;
    if (AL && AL.enabled !== false && AL.min_distance_yd != null && D > AL.min_distance_yd && !(onTee && a.par > 3)) {
      var gap6 = R.meaningful_gap_yd != null ? R.meaningful_gap_yd : 10, tol6 = R.full_leave_tolerance_yd != null ? R.full_leave_tolerance_yd : 5;
      var hp6 = AL.highly_preferred || [], pf6 = AL.preferred || [], av6 = AL.avoid_unless_necessary || [];
      var fullRng = function (name) { var c = cfg.clubs.filter(function (x) { return x.name === name; })[0], d = c && c.full; return d == null ? null : Array.isArray(d) ? d : [d, d]; };
      var near6 = function (list, rem) { return list.some(function (nm) { var r = fullRng(nm); return r && rem >= r[0] - tol6 && rem <= r[1] + tol6; }); };
      var steps = [], pool = ev.filter(function (e) { return e.full && !(e.club === attack.club && e.swing === attack.swing); });
      var stage = function (label, fn) { if (pool.length) { pool = pool.filter(fn); if (!pool.length) layupRule = layupRule || label; } };
      stage('No full-swing club in your table is meaningfully shorter than the attack shot.', function (e) { return e.remaining >= attack.remaining + gap6 && e.remaining > 0; });
      stage('Every shorter full swing leaves the playing corridor (dogleg; trees not mapped).', function (e) { return e.ok && !e.cut; });
      stage('Every shorter full swing has a mapped hazard in range.', function (e) { return !e.risks.length; });
      stage('Every shorter full swing finishes off the mapped fairway.', function (e) { return e.inFairway !== false; });
      if (pool.length) {
        // Balanced score in yards (lower is better): the yards still left (so no unnecessary extra strokes) plus small penalties:
        // club preference (highly preferred 0, preferred 6, other 12), a remaining distance that is not comfortable
        // (+15), an avoided club (+40) and a leave that matches an avoided club's distance (+25). A comfortable remaining
        // distance is a full swing of a highly preferred or preferred club, or any wedge swing in the table (full <= 110).
        var tier = function (e) { return hp6.indexOf(e.club) >= 0 ? 0 : pf6.indexOf(e.club) >= 0 ? 1 : 2; };
        var wedgeNear = function (rem) { return cfg.clubs.some(function (c) { return c.full != null && (Array.isArray(c.full) ? c.full[1] : c.full) <= 110 && ['quarter', 'half', 'three_quarter', 'controlled', 'full'].some(function (sw) { var d = c[sw]; if (d == null) return false; var lo = Array.isArray(d) ? d[0] : d, hi = Array.isArray(d) ? d[1] : d; return rem >= lo - tol6 && rem <= hi + tol6; }); }); };
        var rtier = function (e) { return near6(hp6, e.remaining) ? 0 : near6(pf6, e.remaining) ? 1 : wedgeNear(e.remaining) ? 3 : 2; };   // 3 = comfortable wedge distance
        var score = function (e) { var t = tier(e), r = rtier(e); return e.remaining + [0, 6, 12][t] + (r === 2 ? 15 : 0) + (av6.indexOf(e.club) >= 0 ? 40 : 0) + (near6(av6, e.remaining) ? 25 : 0); };
        var key = function (e) { return [av6.indexOf(e.club) >= 0 ? 1 : 0, score(e), -e.mid]; };
        pool.sort(function (x, y) { var kx = key(x), ky = key(y); for (var i = 0; i < kx.length; i++) if (kx[i] !== ky[i]) return kx[i] - ky[i]; return 0; });
        var pl = pool[0], kk = key(pl), rt = rtier(pl);
        var viaClub = hp6.indexOf(pl.club) >= 0 ? 'your highly preferred ' + pl.club : pf6.indexOf(pl.club) >= 0 ? 'your preferred ' + pl.club : 'a comfortable full ' + pl.club;
        var nmIn = function (list) { return list.filter(function (nm) { var r = fullRng(nm); return r && pl.remaining >= r[0] - tol6 && pl.remaining <= r[1] + tol6; })[0]; };
        var viaRem = rt === 0 ? ', leaving a full ' + nmIn(hp6) : rt === 1 ? ', leaving a full ' + nmIn(pf6) : rt === 3 ? ', leaving a comfortable wedge distance' : '';
        var prior = smart, priorKind = kind, priorWhy = why;   // a hazard- or dogleg-driven lay-up that is the same shot keeps its more specific reason
        smart = pl; kind = 'layup-pref'; layupRule = null;
        why = 'Your approach lay-up rule (over ' + AL.min_distance_yd + ' yd): ' + viaClub + viaRem + ' · leaves ~' + pl.remaining + ' yd' + (attack.lr.length ? '' : ' · no mapped hazard needed') +
              (kk[0] ? ' · ' + pl.club + ' is a club you avoid; used only because nothing else fits' : near6(av6, pl.remaining) ? ' · leaves a ' + av6.join('/') + ' distance you avoid; nothing better fits' : '') + ' · not a guarantee';
        if (prior && prior.club === pl.club && prior.swing === pl.swing && priorKind !== 'pref' && priorKind !== 'avoid' && priorKind !== 'centre' && priorKind !== 'leave') { kind = priorKind; why = priorWhy + ' · also your approach lay-up rule (over ' + AL.min_distance_yd + ' yd): ' + viaClub + viaRem; }
      } else if (!layupRule) layupRule = 'No full-swing lay-up fits your rules.';
      layupRule = layupRule ? { applies: true, found: false, threshold: AL.min_distance_yd, reason: layupRule } : { applies: true, found: true, threshold: AL.min_distance_yd };
    }
    // v0.6: an alternative must be meaningfully different: another club or swing, and either a different hazard/corridor
    // picture, a stated preference or lay-up reason, or a remaining distance at least meaningful_gap_yd apart.
    if (smart) {
      var gap = R.meaningful_gap_yd != null ? R.meaningful_gap_yd : 10, sameShot = smart.club === attack.club && smart.swing === attack.swing;
      var sameRisk = smart.lr.length === attack.lr.length && smart.lr.every(function (r) { return attack.lr.some(function (x) { return x.id === r.id; }); });
      if (sameShot || (/^(leave|centre)$/.test(kind) && sameRisk && Math.abs(smart.remaining - attack.remaining) < gap)) smart = null;
    }
    var same = !smart;
    if (same) { smart = attack; kind = 'same'; why = 'No meaningfully different option in your table for this shot'; }
    var star = same || stratGo ? 'attack' : (kind === 'pref-tee' || kind === 'strategy' || (attack.lr.length && !smart.lr.length)) ? 'smart' : 'attack';
    function geoNote(e) {
      var t = [];
      if (!e.ok) t.push(e.risks.filter(function (r) { return r.kind === 'corridor'; })[0].text);
      else if (e.cut && !(e.risks[0] && e.risks[0].kind === 'cut')) t.push(e.risks.filter(function (r) { return r.kind === 'cut'; })[0].text);
      else if (Math.abs(e.landOff) >= 6) t.push('Straight line: lands ~' + Math.abs(e.landOff) + ' yd ' + (e.landOff > 0 ? 'right' : 'left') + ' of the playing line');
      if (e.inFairway === false && e.ok && !e.past && e.remaining > 15) t.push('may finish off the mapped fairway (~' + e.fwGap + ' yd)');
      return t.join(' · ');
    }
    var blockNote = inRange && !directOK ? 'Green in range only across the dogleg: the straight line leaves the playing corridor' : '';
    if (teeNote && /Must fly/.test(teeNote) && haz.some(function (h) { return h.status !== 'verified'; })) teeNote += ' · hazard position unverified, carry not confirmed';
    if (why && /bunker|pond/.test(why) && !/unverified/.test(why) && haz.some(function (h) { return h.status !== 'verified'; })) why += ' · hazard position unverified';
    function withGeo(note, e) { var g = geoNote(e); return g ? (note ? note + ' · ' : '') + g : note; }
    function card(e, note) { return { club: e.club, swing: e.swing, swingText: e.swingText, range: e.range, lo: e.lo, hi: e.hi, remaining: e.remaining, remLo: e.remLo, remHi: e.remHi, overHi: e.overHi, shortLo: e.shortLo, past: e.past, warn: e.lr.length > 0, risks: e.risks.map(function (r) { return r.text; }), note: note, landOff: e.landOff, inFairway: e.inFairway, onLine: e.ok }; }
    var attackNote = teeNote || (stratGo ? 'Your rule: go for it from ' + st.go_for_green_within_yd + ' or closer' + (attack.risks.length ? ' · ' : '') : '') + (attack.risks.length ? attack.risks[0].text : stratGo ? '' : 'No mapped hazard in range');
    if (blockNote) attackNote = blockNote + ' · ' + attackNote;
    return Object.assign(base, { mode: reach ? 'reach' : 'advance', same: same, single: same, kind: kind, star: star,
      corridorYd: Math.round(W / YD), roughYd: Math.round(RA / YD), fairwayMapped: fwMapped, straightLine: true, directLineOK: directOK, layupRule: layupRule, strategy: st ? (stratGo ? 'go' : kind === 'strategy' ? 'lay up' : 'n/a') : null,
      attack: card(attack, withGeo(attackNote, attack)),
      smart: card(smart, same ? why : withGeo(why, smart)) });
  }
  var api = { recommend: recommend, options: options, SWING_TXT: SWING_TXT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PAdvisor = api;
})(this);
