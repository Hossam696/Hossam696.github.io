/* The hung cloth. A small cloth simulation (points joined by distance rules), drawn with WebGL.
   The pattern is drawn below from circles and regular polygons, so its symmetry is exact.
   The cloth is woven for the window it hangs in: its width follows the proportions of the stage, the round piece stays
   whole in the middle, whole stars fill the sides, and the edges of the cloth stay outside the window.
   It hangs in two halves, like the curtain of a theater, and the halves are joined in the middle while it is closed.
   The pointer or a finger pushes through it, and in the middle it gives way for a look behind it. A click or a tap opens it, and it stays open.
   A click or a tap on a boss behind the open curtain starts that fight, one on the gathered cloth closes it again. It goes up when the stage is used.
   With the keyboard, focus it: Enter opens and closes it, the arrow keys move it. */
(function () {
  var cv = document.getElementById("hung"), pic = document.querySelector("#play .still"); if (!cv) return;
  var gl = cv.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var NAVY = "#2b3a49", DEEP = "#222e3a", RED = "#694a49", CREAM = "#bdb8a6", GOLD = "#a98f5c", TEAL = "#4f7f7e";
  var PI = Math.PI, TAU = PI * 2;
  /* all lengths are in heights of the window: the cloth begins TOP above it and ends HEM below it, and is SIDE wider on each side */
  var TOP = .09, HEM = .15, SIDE = .06, LONG = TOP + 1 + HEM;

  /* ---------- pattern ---------- */
  /* how the stars fill the room between the round piece and the edge: whole square repeats, as large as they fit.
     What is left over goes to the calm strips, and to a column of leaves along the edge when it is wide enough for one */
  function plan(R) {
    var S = Math.min(.415, (R - .05) / 2), room = R / 2 - S, fh = 2 * S - .024, best = null;
    for (var n = 3; n < 8; n++) { var s = fh / n, m = Math.floor((room - .105) / s), rest = room - .105 - m * s, col = rest > .1; if (col) rest -= .08; var cost = rest + [0, .045, .14, .2, .3][n - 3]; if (m > 0 && (!best || cost < best.cost)) best = { n: n, m: m, w: m * s, h: fh, rest: Math.max(0, rest), col: col, cost: cost }; }
    return { S: S, room: room, field: best, col: best ? best.col : room > .09 };
  }
  function pattern(R, U, bump) {   // R: width of the window, U: pixels of the pattern for one height
    var c = document.createElement("canvas"), TW = c.width = Math.round((R + 2 * SIDE) * U), TH = c.height = Math.round(LONG * U), x = c.getContext("2d"), k = U / 1000;
    x.lineJoin = "round"; x.fillStyle = bump ? "#000" : NAVY; x.fillRect(0, 0, TW, TH); x.setTransform(k, 0, 0, k, TW / 2, TOP * U); TW = 1000 * (R + 2 * SIDE); TH = 1000;
    // from here on: 0 is the middle, y runs from 0 to 1000 inside the window
    // lay one patch: fill, turned edge, stitches just inside the edge
    function patch(col, path) {
      if (bump) { x.globalCompositeOperation = "lighter"; x.fillStyle = "#2c2c2c"; x.beginPath(); path(); x.fill(); return; }
      x.beginPath(); path(); x.fillStyle = col; x.fill(); x.strokeStyle = "rgba(8,8,24,.42)"; x.lineWidth = 2.2; x.stroke();
      x.save(); x.beginPath(); path(); x.clip(); x.setLineDash([3, 5]); x.strokeStyle = "rgba(20,14,20,.38)"; x.lineWidth = 6.5; x.beginPath(); path(); x.stroke();
      x.setLineDash([]); x.lineWidth = 4.4; x.strokeStyle = col; x.beginPath(); path(); x.stroke(); x.restore();
    }
    function rot(n, off, f) { for (var i = 0; i < n; i++) { x.save(); x.rotate(off + i * TAU / n); f(i); x.restore(); } }
    function circ(r) { return function () { x.arc(0, 0, r, 0, TAU); }; }
    function ring(a, b) { return function () { x.arc(0, 0, b, 0, TAU); x.moveTo(a, 0); x.arc(0, 0, a, 0, TAU, true); }; }
    // {n/k} star outline: inner radius from the crossing of its own lines
    function star(n, k, R) { var r = R * Math.cos(PI * k / n) / Math.cos(PI * (k - 1) / n); return function () { for (var i = 0; i < 2 * n; i++) { var a = i * PI / n - PI / 2, q = i % 2 ? r : R; i ? x.lineTo(q * Math.cos(a), q * Math.sin(a)) : x.moveTo(q * Math.cos(a), q * Math.sin(a)); } x.closePath(); }; }
    // pointed petal along +y from r0 to r1, half width w, with a small waist so it reads as a lotus petal
    function petal(r0, r1, w) { return function () { x.moveTo(0, r1); x.bezierCurveTo(w * .25, r1 - (r1 - r0) * .22, w * 1.25, r1 - (r1 - r0) * .38, w, r0 + (r1 - r0) * .34); x.bezierCurveTo(w * .8, r0 + (r1 - r0) * .1, w * .3, r0, 0, r0); x.bezierCurveTo(-w * .3, r0, -w * .8, r0 + (r1 - r0) * .1, -w, r0 + (r1 - r0) * .34); x.bezierCurveTo(-w * 1.25, r1 - (r1 - r0) * .38, -w * .25, r1 - (r1 - r0) * .22, 0, r1); }; }
    // half leaf that curls away from its stem
    function leaf(L, W) { return function () { x.moveTo(0, 0); x.bezierCurveTo(W * .9, L * .1, W * 1.5, L * .55, W * .55, L * .8); x.bezierCurveTo(W * .2, L * .9, W * .25, L * .98, W * .75, L * 1.02); x.bezierCurveTo(W * .1, L * 1.12, -W * .35, L * .95, -W * .22, L * .7); x.bezierCurveTo(-W * .05, L * .42, -W * .1, L * .2, 0, 0); }; }
    function box(a, b, w, h) { return function () { x.rect(a, b, w, h); }; }

    function medallion(S) {   // half size S
      patch(RED, box(-S, -S, 2 * S, 2 * S));
      patch(DEEP, box(-S * .95, -S * .95, 1.9 * S, 1.9 * S));
      // corners, mirrored on their own diagonal
      rot(4, PI / 4, function () { x.translate(0, S * 1.29);
        for (var s = -1; s < 2; s += 2) { x.save(); x.scale(s, 1); x.save(); x.translate(S * .05, -S * .06); x.rotate(-PI * .715); patch(GOLD, leaf(S * .44, S * .05)); x.restore(); x.save(); x.translate(S * .03, -S * .09); x.rotate(-PI * .79); patch(TEAL, leaf(S * .27, S * .05)); x.restore(); x.restore(); }
        x.save(); x.rotate(PI); patch(CREAM, petal(0, S * .35, S * .07)); patch(RED, petal(S * .06, S * .27, S * .036)); x.restore(); });
      var R = S * .915; patch(CREAM, circ(R)); patch(NAVY, circ(R * .972));
      rot(24, PI / 24, function () { patch(TEAL, petal(R * .66, R * .93, R * .066)); });
      rot(24, 0, function (i) { patch(i % 2 ? CREAM : GOLD, petal(R * .66, R * .955, R * .072)); patch(i % 2 ? RED : NAVY, petal(R * .70, R * .88, R * .036)); });
      patch(CREAM, circ(R * .725)); patch(RED, circ(R * .70));
      // twelve-fold star field: rings of kites between a {12/5} star and the circle
      rot(12, PI / 12, function () { patch(GOLD, function () { x.moveTo(0, R * .685); x.lineTo(R * .062, R * .585); x.lineTo(0, R * .47); x.lineTo(-R * .062, R * .585); x.closePath(); }); });
      patch(CREAM, star(12, 5, R * .69)); patch(NAVY, star(12, 5, R * .645));
      rot(12, 0, function () { patch(TEAL, petal(R * .2, R * .455, R * .046)); });
      patch(CREAM, star(12, 4, R * .335)); patch(RED, star(12, 4, R * .30)); rot(12, PI / 12, function () { patch(GOLD, petal(R * .07, R * .2, R * .027)); }); patch(CREAM, circ(R * .068)); patch(NAVY, circ(R * .04));
    }
    // star pattern on the octagon and square tiling: from the middle of every edge two lines leave at the same angle
    function field(w, h, n, m) {
      var s = h / n, e = s / (1 + Math.SQRT2), ap = s / 2, th = 67.5 * PI / 180;
      function gon(N, a, col, col2, col3) { var t = [], R = a / Math.cos(PI / N), k = a; // points: edge middle, then the meeting point of neighbouring lines
        var half = PI / N, q = a * Math.sin(th) * 0 + 0, len = a * Math.sin(half) / Math.sin(PI - half - (PI / 2 - (PI / 2 - th)) ), dx, dy;
        // line from (a,0) turning th from the edge; it meets the mirror line at angle half
        var ang = PI / 2 + th, m = Math.tan(half), u = (m * a) / (Math.sin(ang) - m * Math.cos(ang)); dx = a + u * Math.cos(ang); dy = u * Math.sin(ang);
        var ri = Math.hypot(dx, dy); return { path: function (z, off) { return function () { for (var i = 0; i < 2 * N; i++) { var g = (off || 0) + i * half, r = (i % 2 ? ri : k) * z; i ? x.lineTo(r * Math.cos(g), r * Math.sin(g)) : x.moveTo(r * Math.cos(g), r * Math.sin(g)); } x.closePath(); }; }, ri: ri }; }
      x.save(); x.beginPath(); x.rect(-w / 2, -h / 2, w, h); x.clip(); patch(RED, box(-w / 2 - 9, -h / 2 - 9, w + 18, h + 18));
      var O = gon(8, ap), Q = gon(4, e / 2), nx = Math.ceil(m / 2) + 1, ny = Math.ceil(n / 2) + 1, i, j;
      for (i = -nx; i <= nx; i++) for (j = -ny; j <= ny; j++) { var cx = (i + (m % 2 ? 0 : .5)) * s, cy = (j + (n % 2 ? 0 : .5)) * s;
        x.save(); x.translate(cx, cy); patch(CREAM, O.path(1)); patch((i + j) & 1 ? NAVY : TEAL, O.path(.9)); patch(CREAM, O.path(.5, PI / 8)); patch(GOLD, O.path(.4, PI / 8)); patch(RED, circ(s * .06)); x.restore();
        x.save(); x.translate(cx + s / 2, cy + s / 2); x.rotate(PI / 4); patch(CREAM, Q.path(1)); patch(GOLD, Q.path(.74)); x.restore(); }
      x.restore();
    }
    var P = plan(R), S = P.S * 1000, M = 60, y0 = 500, half = R * 500, F = P.field;
    if (F) {   // side fields, mirrored
      var fw = F.w * 1000, sx = S + 48 + F.rest * (F.col ? 400 : 500) + fw / 2;
      [-1, 1].forEach(function (s) { x.save(); x.translate(s * sx, y0); x.scale(s, 1); patch(CREAM, box(-fw / 2 - 12, -S, fw + 24, 2 * S)); field(fw, 2 * S - 24, F.n, F.m); x.restore(); });
    }
    x.save(); x.translate(0, y0); medallion(S); x.restore();
    // borders: alternating leaves, whole ones inside the window, the same on both sides of the middle
    function leafAt(i, st) { patch(i % 2 ? GOLD : CREAM, petal(-10, M * .98, st * .33)); patch(i % 2 ? RED : TEAL, petal(-6, M * .62, st * .16)); }
    var nL = 2 * Math.round(R * 10 - .5) + 1, st = R * 1000 / nL, i, more = Math.ceil(nL / 2) + 2;
    for (i = -more; i <= more; i++) [[17, 1], [983, -1]].forEach(function (q) { x.save(); x.translate(i * st, q[0]); x.scale(1, q[1]); leafAt(i, st); x.restore(); });
    if (P.col) { var nS = 2 * Math.round(S / 50) - 1, sv = 2 * S / nS, lx = half - (F ? 34 + F.rest * 200 : P.room * 500 - 24); for (i = -(nS - 1) / 2; i <= (nS - 1) / 2; i++) [-1, 1].forEach(function (s) { x.save(); x.translate(s * lx, y0 + i * sv); x.rotate(s * PI / 2); leafAt(i, sv); x.restore(); }); }
    // the hem, below the window: seen only while the cloth goes up or comes down
    [[1046, 7, CREAM], [1058, 44, RED], [1107, 7, GOLD]].forEach(function (q) { patch(q[2], box(-TW, q[0], 2 * TW, q[1])); });
    x.setTransform(1, 0, 0, 1, 0, 0); TW = c.width; TH = c.height;
    if (bump) { x.globalCompositeOperation = "copy"; x.filter = "blur(" + 2 * k + "px)"; x.drawImage(c, 0, 0); }
    else { x.globalAlpha = .06; for (var y = 0; y < TH; y += 3) { x.fillStyle = y % 2 ? "#fff" : "#000"; x.fillRect(0, y, TW, 1); } for (var z = 0; z < TW; z += 3) { x.fillStyle = z % 2 ? "#fff" : "#000"; x.fillRect(z, 0, 1, TH); } }
    return c;
  }
  if (!gl) {   // no WebGL: the flat picture is the curtain, and a click draws it up
    cv.remove(); var room = pic.closest(".view"), late = false, set = function (on) { pic.style.transform = on ? "translateY(-88%)" : ""; }; pic.style.transition = still ? "none" : "transform .7s ease-in-out"; pic.style.cursor = "pointer"; var scene = room.querySelector(".behind"); if (scene) { scene.style.setProperty("--a", "-9%"); scene.style.setProperty("--b", "109%"); }
    room.addEventListener("click", function (e) { if (e.target.closest(".card") || pic.hidden) return; if (!late || e.target === pic) { late = !late; set(late); return; } var r = room.getBoundingClientRect(), go = document.querySelectorAll("[data-mode-go]")[Math.max(0, Math.min(2, Math.floor((e.clientX - r.left) / r.width * 3)))]; if (go) go.click(); });
    window.CLOTH = { part: function (on) { late = true; pic.style.transform = on ? "translateY(-101%)" : "translateY(-88%)"; }, lift: function () { pic.hidden = true; }, lower: function () { pic.hidden = false; late = false; set(false); } }; return; }

  /* ---------- cloth ---------- */
  var FULL = 1.09, GAP = 7, RISE = 1.75, NEAR = .012, SAG = .036, TAUT = .965;     // a little wider than its hanging points, so it folds; a hook at every seventh column.
  // the woven top sinks by SAG between the hooks and the cloth gets longer by its weight: both are taken off, so the pattern sits right in the window
  function weave(R) {
    var w0 = R + 2 * SIDE, h0 = LONG, spans = Math.max(4, Math.min(60, 2 * Math.round(w0 / .472))), cut = spans / 2 * GAP, NX = spans * GAP + 2, NY = 36, N = NX * NY, I = [], C = [], i, j, k;
    var P = new Float32Array(N * 3), O = new Float32Array(N * 3), pin = new Uint8Array(N), uv = new Float32Array(N * 2);
    function id(i, j) { return j * NX + i; }
    for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { k = id(i, j); var ii = i > cut ? i - 1 : i, u = ii / (NX - 2), v = j / (NY - 1), X = (u - .5) * w0;
      P[k * 3] = X; P[k * 3 + 1] = -v * h0; P[k * 3 + 2] = Math.min(1, Math.min(i, NX - 1 - i) / 8) * (.035 * Math.sin(X * 18.1 + 23.5) * (.4 + v) + .02 * Math.sin(X * 7.3 + 9.5 + v * 3)); uv[k * 2] = u; uv[k * 2 + 1] = v; if (!j && ii % GAP === 0) pin[k] = 1; }
    O.set(P); var lx = w0 / (NX - 2) * FULL, ly = h0 / (NY - 1) * TAUT, ld = Math.hypot(lx, ly);
    function whole(i, n) { return i > cut || i + n <= cut; }   // the middle is cut from top to hem: nothing holds the two halves together there
    function flat(i) { return i < 5 || i > NX - 7 ? 1.03 / FULL : 1; }   // hardly any folds along the two sides, so the border there stays straight
    for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { if (i < NX - 1 && whole(i, 1)) C.push(id(i, j), id(i + 1, j), lx * flat(i), 1); if (j < NY - 1) C.push(id(i, j), id(i, j + 1), ly, 1);
      if (i < NX - 1 && j < NY - 1 && whole(i, 1)) { C.push(id(i, j), id(i + 1, j + 1), ld, .25, id(i + 1, j), id(i, j + 1), ld, .25); var a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1); I.push(a, c, b, b, c, d); } }
    var soft = C.length / 4;   // the rules after this one only stiffen the folds: they are worked out in every other round
    for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { if (i < NX - 3 && whole(i, 3)) C.push(id(i, j), id(i + 3, j), lx * 3 * .985, .13); if (j < NY - 2) C.push(id(i, j), id(i, j + 2), ly * 2, .26); }
    var n = C.length / 4, CA = new Uint16Array(n), CB = new Uint16Array(n), CL = new Float32Array(n), CS = new Float32Array(n), WA = new Float32Array(n), WB = new Float32Array(n);
    for (i = 0; i < n; i++) { CA[i] = C[i * 4]; CB[i] = C[i * 4 + 1]; CL[i] = C[i * 4 + 2]; CS[i] = C[i * 4 + 3]; var pa = pin[CA[i]], pb = pin[CB[i]]; WA[i] = pa ? 0 : pb ? 1 : .5; WB[i] = pb ? 0 : pa ? 1 : .5; }
    return { R: R, w0: w0, cut: cut, NX: NX, NY: NY, N: N, P: P, O: O, pin: pin, uv: uv, nor: new Float32Array(N * 3), I: new Uint16Array(I), soft: soft, CA: CA, CB: CB, CL: CL, CS: CS, WA: WA, WB: WB };
  }
  var K = null, old = null, fade = 1, hand = { x: 9, y: 9, vx: 0, r: .17, on: 0 }, gust = 0, time = 0, air = 0, up = 0, way = 0, shown = true, settle = 0;
  var gap = 0, wide = 0;   // gap: how far the curtain is open now, wide: how far it should be (0 to 1)
  var used = false, busy = false, AJAR = .45, GONE = 1.25;   // used: somebody has opened it already, busy: a boss was chosen. AJAR: how it hangs after the first look, GONE: drawn out of the window
  function hang(K, y) { for (var n = 0; n < K.NX; n++) if (K.pin[n]) K.P[n * 3 + 1] = K.O[n * 3 + 1] = y; }
  /* the row of hooks goes up or comes down */
  function hooks(dt) { if (!way) return; up = Math.max(0, Math.min(1, up + way * dt / (way > 0 ? .95 : 1.25))); hang(K, RISE * up * up * (3 - 2 * up)); if (up === 0 || up === 1) { if (up) { shown = false; cv.hidden = true; } else if (!still) wide = AJAR; way = 0; } }
  /* The curtain. Its hooks slide on the rail: the left half gathers to the left of the opening, the right half to the right,
     and the cloth between two hooks is laid in a fold. The rows below follow the rail loosely, so the hem comes later. */
  var HALF = .445;   // half of the opening, in widths of the window
  function slide(dt) {
    if (!wide && gap < .002) { gap = 0; return; }
    gap += (wide - gap) * (1 - Math.exp(-dt * (busy ? 4.2 : wide > gap ? 2.6 : 3))); if (wide - gap < .002 && wide > gap) gap = wide; if (gap !== wide) settle = Math.max(settle, 90);
  }
  function rail(K, x, i) { var h = K.w0 / 2, g = Math.min(1, gap), out = (gap - g) * .36 * K.R; return i <= K.cut ? -h + (x + h) / h * (h - g * HALF * K.R) - out : h - (h - x) / h * (h - g * HALF * K.R) + out; }
  function drape(K, on) {
    var P = K.P, O = K.O, NX = K.NX, NY = K.NY, cut = K.cut, w0 = K.w0, i, j, q, x, ii, X, ph, lift = RISE * up * up * (3 - 2 * up), base = w0 / (NX - 2);
    if (on > .001) for (i = 0; i < NX; i++) {
      ii = i > cut ? i - 1 : i; x = (ii / (NX - 2) - .5) * w0; X = rail(K, x, i); ph = Math.sin(ii / GAP * TAU);
      var part = i <= cut ? 1 - Math.min(1, gap) * HALF * K.R / (w0 / 2) : 1 - Math.min(1, gap) * HALF * K.R / (w0 / 2), deep = Math.min(.075, Math.sqrt(Math.max(0, 1 - part * part)) * base * GAP * .3), side = Math.min(1, Math.min(ii, NX - 2 - ii) / 6),
        near = Math.max(0, 1 - Math.abs(ii - cut) / (GAP * 2.5)), bow = (i <= cut ? -1 : 1) * gap * near * near * .055 * Math.min(1, K.R);   // the free edge hangs in a soft curve
      for (j = 0; j < NY; j++) { q = (j * NX + i) * 3; var v = j / (NY - 1), k = j ? (j < 3 ? .5 : .075 - .05 * v) * on : 1; if (!j && K.pin[i]) { P[q] = O[q] = X; continue; } if (!j) k = on;
        P[q] += (X + bow * Math.sin(PI * Math.min(1, v * 1.12)) - P[q]) * k; P[q + 2] += (ph * deep * side - P[q + 2]) * k * .8; if (!j) P[q + 1] += (lift - P[q + 1]) * k * .8; } }
    else for (i = 0; i < NX; i++) if (K.pin[i]) { ii = i > cut ? i - 1 : i; P[i * 3] = O[i * 3] = (ii / (NX - 2) - .5) * w0; }
    /* closed: the two edges in the middle lie together again, so the pattern is whole */
    /* while the pointer is in the cloth they are free, so it can push its way through between them */
    var sew = Math.max(0, 1 - gap * 9) * (1 - hand.on * .985); sew *= sew; if (sew > 0) for (j = 0; j < NY; j++) { q = (j * NX + cut) * 3; for (i = 0; i < 3; i++) { var m = (P[q + i] + P[q + 3 + i]) / 2; P[q + i] += (m - P[q + i]) * sew; P[q + 3 + i] += (m - P[q + 3 + i]) * sew; } }
  }
  /* The four edges are kept just outside the window, as they are seen (points further back look closer to the middle):
     the sides run in a guide, the hem is heavy and never flies higher than this. So the cloth always covers all of it. */
  function guide(K) {
    var P = K.P, NX = K.NX, last = K.N - NX, ex = K.R / 2 + NEAR, hi = K.w0 / 2 - .016 + Math.max(0, gap - 1) * .36 * K.R, lift = RISE * up * up * (3 - 2 * up), mid = TOP + SAG + .5, ey = .5 + NEAR, n, q, w, y;
    for (n = 0; n < K.N; n += NX) { q = n * 3; if (P[q + 2] > .05) P[q + 2] = .05; else if (P[q + 2] < -.05) P[q + 2] = -.05; w = ex * (1 - P[q + 2] * .32); if (P[q] > -w) P[q] = -w; else if (P[q] < -hi) P[q] = -hi;
      q += (NX - 1) * 3; if (P[q + 2] > .05) P[q + 2] = .05; else if (P[q + 2] < -.05) P[q + 2] = -.05; w = ex * (1 - P[q + 2] * .32); if (P[q] < w) P[q] = w; else if (P[q] > hi) P[q] = hi; }
    for (n = 0; n < NX; n++) { q = n * 3; y = ey * (1 - P[q + 2] * .32) - mid + lift; if (!K.pin[n] && P[q + 1] < y) P[q + 1] = y; q = (last + n) * 3; y = lift - mid - ey * (1 - P[q + 2] * .32); if (P[q + 1] > y) P[q + 1] = y; }
  }
  function step(K, dt) {
    var P = K.P, O = K.O, N = K.N, pin = K.pin, CA = K.CA, CB = K.CB, CL = K.CL, CS = K.CS, WA = K.WA, WB = K.WB, nc = CA.length, soft = K.soft, g = -2.6 * dt * dt, n, q; time += dt; air += ((settle > 120 ? 1 : 0) - air) * dt * 1.4; gust *= .985;
    for (n = 0; n < N; n++) { if (pin[n]) continue; q = n * 3; var X = P[q], Y = P[q + 1], Z = P[q + 2], wv = Math.sin(X * 2.1 - time * 1.1) * Math.sin(X * 5.3 + Y * 2 + time * .7), wz = ((.16 * wv + .10 * Math.sin(time * .6)) * air + gust * (.5 + .5 * Math.sin(X * 4 - time * 3))) * -Y * dt * dt * 3.2;
      P[q] += (X - O[q]) * .982 + gust * -Y * dt * dt * .8; P[q + 1] += (Y - O[q + 1]) * .982 + g; P[q + 2] += (Z - O[q + 2]) * .982 + wz; O[q] = X; O[q + 1] = Y; O[q + 2] = Z; }
    for (var it = 0, thin = CS[soft]; it < 7; it++) { for (n = 0; n < (it & 1 ? nc : soft); n++) { var a = CA[n] * 3, b = CB[n] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (L > CL[n] && CS[n] === thin) continue; var f = (L - CL[n]) / L * CS[n], fa = f * WA[n], fb = f * WB[n]; P[a] += dx * fa; P[a + 1] += dy * fa; P[a + 2] += dz * fa; P[b] -= dx * fb; P[b + 1] -= dy * fb; P[b + 2] -= dz * fb; }
      if (hand.on > .01) for (n = 0; n < N; n++) { if (pin[n]) continue; q = n * 3; var hx = P[q] - hand.x, hy = P[q + 1] - hand.y, hz = P[q + 2] - .16 + .22 * (1 - hand.on), d2 = hx * hx + hy * hy + hz * hz, r = hand.r; if (d2 < r * r) { var l = Math.sqrt(d2) || 1e-5, m = (r - l) / l * .5; P[q] += hx * m * .5; P[q + 1] += hy * m * .5; P[q + 2] += (hz * m) - (r - l) * .25; } }
      drape(K, Math.min(1, gap * 3)); guide(K); } }
  function normals(K) { var P = K.P, nor = K.nor, I = K.I; nor.fill(0); for (var t = 0; t < I.length; t += 3) { var a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    nor[a] += x; nor[a + 1] += y; nor[a + 2] += z; nor[b] += x; nor[b + 1] += y; nor[b + 2] += z; nor[c] += x; nor[c + 1] += y; nor[c + 2] += z; }
    if (gap < .1) for (var j = 0, q; j < K.NY; j++) { q = (j * K.NX + K.cut) * 3; for (var n = 0; n < 3; n++) { var s = nor[q + n] + nor[q + 3 + n], w = 1 - gap * 10; nor[q + n] += (s - nor[q + n]) * w; nor[q + 3 + n] += (s - nor[q + 3 + n]) * w; } } }

  var VS = "#version 300 es\nin vec3 p,n;in vec2 t;uniform vec4 V;out vec3 N,Q;out vec2 T;void main(){N=normalize(n);T=t;Q=p;float w=1.-p.z*.32;gl_Position=vec4(p.x*V.x/w,(p.y+V.z)*V.y/w,-p.z*.5,1);}";
  var FS = "#version 300 es\nprecision highp float;in vec3 N,Q;in vec2 T;uniform sampler2D A,B;uniform vec4 E;uniform float G;out vec4 o;void main(){vec3 n=normalize(N);if(n.z<0.)n=-n;vec2 e=E.xy;float hx=texture(B,T+vec2(e.x,0)).r-texture(B,T-vec2(e.x,0)).r,hy=texture(B,T+vec2(0,e.y)).r-texture(B,T-vec2(0,e.y)).r;n=normalize(n+vec3(-hx,hy,0)*1.5);vec3 c=texture(A,T).rgb;c*=c;float hem=abs(T.x-.5)*E.z;c=mix(c,vec3(.36,.25,.10),G*(1.-smoothstep(.013,.016,hem)));c*=1.-.45*G*smoothstep(.013,.016,hem)*(1.-smoothstep(.016,.03,hem));vec3 l=normalize(vec3(-.55,.5,.62));float d=max(dot(n,l),0.),back=max(dot(n,normalize(vec3(.8,.1,.4))),0.);float s=pow(max(dot(n,normalize(l+vec3(0,0,1))),0.),22.)*.05;float ao=smoothstep(-.10,.07,Q.z)*.6+.4;c=c*(.07+1.5*d*d*d+.2*back)*ao+s;c*=mix(.55,1.,smoothstep(0.,.12,(.5-abs(T.x-.5))*E.z));o=vec4(sqrt(c),1)*E.w;}";
  function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  var uV = gl.getUniformLocation(pr, "V"), uE = gl.getUniformLocation(pr, "E"), uG = gl.getUniformLocation(pr, "G"), most = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE)), aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  gl.uniform1i(gl.getUniformLocation(pr, "A"), 0); gl.uniform1i(gl.getUniformLocation(pr, "B"), 1);
  function dye(c, n, inner, format) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, format, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; }
  function load(K) {   // the buffers of one cloth
    K.vao = gl.createVertexArray(); gl.bindVertexArray(K.vao);
    function buf(name, n, data, use) { var b = gl.createBuffer(), l = gl.getAttribLocation(pr, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); return b; }
    K.bp = buf("p", 3, K.P, gl.DYNAMIC_DRAW); K.bn = buf("n", 3, K.nor, gl.DYNAMIC_DRAW); K.bt = buf("t", 2, K.uv, gl.STATIC_DRAW); K.bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, K.bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, K.I, gl.STATIC_DRAW); }
  function drop(K) { if (!K) return; [K.A, K.B].forEach(function (t) { gl.deleteTexture(t); }); [K.bp, K.bn, K.bt, K.bi].forEach(function (b) { gl.deleteBuffer(b); }); gl.deleteVertexArray(K.vao); }

  /* ---------- window ---------- */
  var W = 0, H = 0, on = true, raf = 0, last = 0, acc = 0;
  /* pixels for one height, so that the cloth covers the window. The stage may be a little taller during a fight: the hem fills that */
  function scale(K) { return Math.max(W / K.R, H / (way || up ? 1 + HEM * .8 : 1)); }
  function size() { if (!cv.clientWidth) return; var d = Math.min(devicePixelRatio || 1, 1.75), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } draw(); fit(); }
  function paint(K, a) { var sc = scale(K); gl.bindVertexArray(K.vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, K.A); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, K.B); gl.uniform4f(uV, sc * 2 / W, sc * 2 / H, TOP + SAG + H / sc / 2, 0); gl.uniform4f(uE, 1 / K.tw, 1 / K.th, K.w0, a); gl.uniform1f(uG, Math.min(1, gap * 5));
    gl.bindBuffer(gl.ARRAY_BUFFER, K.bp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, K.P); gl.bindBuffer(gl.ARRAY_BUFFER, K.bn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, K.nor); gl.drawElements(gl.TRIANGLES, K.I.length, gl.UNSIGNED_SHORT, 0); }
  /* the shadow of the two halves on what stands behind them */
  var back = document.querySelector("#play .behind"), was = "";
  function shade() { if (!back) return; var q = 50 - gap * HALF * 100 - 7 * Math.max(0, 1 - gap); q -= (q + 7) * Math.min(1, up * 2.5); var now = q.toFixed(1); if (now === was) return; was = now; back.style.setProperty("--a", now + "%"); back.style.setProperty("--b", (100 - now) + "%"); }
  function draw() { if (!K || !W) return; shade(); normals(K); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (old) { paint(old, 1); gl.clear(gl.DEPTH_BUFFER_BIT); } paint(K, old ? fade : 1); }
  function frame(t) { raf = 0; if ((!on || !shown) && !way) { last = 0; if (old) { drop(old); old = null; draw(); } return; } var dt = Math.min(.05, last ? (t - last) / 1000 : .016); acc += dt; last = t; if (old && (fade += dt / .3) >= 1) { drop(old); old = null; } while (acc > 1 / 60) { hand.on *= hand.hold ? 1 : .94; hooks(1 / 60); slide(1 / 60); step(K, 1 / 60); acc -= 1 / 60; } draw(); if (due) take(); if (way || old || --settle > 0 || gap !== wide) raf = requestAnimationFrame(frame); else last = 0; }
  function wake(n) { if (!K) return; settle = Math.max(settle, n || 300); if (!raf) raf = requestAnimationFrame(frame); }

  /* Weave a cloth for this width of the window, in small slices, so the page never stops. What hangs there stays until it is done. */
  var job = 0;
  function make(R, done) {
    var my = ++job, C, U = Math.min(1000, most / (R + 2 * SIDE)), left = 210, todo = [
      function () { C = weave(R); }, function () { var c = pattern(R, U, false); C.tw = c.width; C.th = c.height; C.pA = c; }, function () { C.A = dye(C.pA, 0, gl.RGBA, gl.RGBA); C.pA = null; }, function () { C.pB = pattern(R, U, true); }, function () { C.B = dye(C.pB, 1, gl.R8, gl.RED); C.pB = null; load(C); }];
    (function slice() { if (my !== job) { if (C && C.vao) drop(C); else if (C) [C.A, C.B].forEach(function (t) { if (t) gl.deleteTexture(t); }); return; }
      if (todo.length) todo.shift()(); else { var t = performance.now(), keep = [hand.on, gust, time, air, settle, up, gap]; hand.on = gust = air = settle = up = gap = 0; time = 0; while (left > 0 && performance.now() - t < 9) { step(C, 1 / 60); left--; } hand.on = keep[0]; gust = keep[1]; time = keep[2]; air = keep[3]; settle = keep[4]; up = keep[5]; gap = keep[6]; }
      if (todo.length || left) setTimeout(slice, 6); else done(C); })();
  }
  /* the shape of the window without a fight in it: the fight may use another height */
  function shape() { if (!document.getElementById("play").classList.contains("playing")) return W / H; var v = document.createElement("div"); v.className = "view"; v.style.cssText = "position:absolute;visibility:hidden;width:" + W + "px"; document.body.appendChild(v); var h = v.clientHeight; v.remove(); return h ? W / h : W / H; }
  var wait = 0, due = null;
  function fit() { clearTimeout(wait); if (!K) return; wait = setTimeout(function () { if (!W) return; var R = Math.max(.5, Math.min(9, shape())); if (Math.abs(R / K.R - 1) < .015) { job++; drop(due); due = null; return; } make(R, function (C) { drop(due); due = C; take(); }); }, 160); }
  /* the new cloth takes the place of the old one, never while it moves up or down */
  function take() { var n; if (!due || way || (shown && (up || busy))) return; if (old) drop(old); old = K; K = due; due = null; if (up) { hang(K, RISE); for (n = 0; n < K.N; n++) if (!K.pin[n]) { K.P[n * 3 + 1] += RISE; K.O[n * 3 + 1] = K.P[n * 3 + 1]; } } if (gap && shown) for (n = 0; n < 60; n++) step(K, 1 / 60);   // it hangs as open as the old one did
    fade = 0; if (!shown || !on || still) { drop(old); old = null; if (shown) draw(); } else wake(20); }

  function at(e) { if (!K) return; var r = cv.getBoundingClientRect(), sc = scale(K), x = (e.clientX - r.left - W / 2) / sc, y = -(e.clientY - r.top) / sc - TOP - SAG; gust += Math.max(-.6, Math.min(.6, (x - hand.x) * (hand.on > .2 ? 1.4 : 0))) * .5; hand.x = x; hand.y = y; hand.on = 1; hand.hold = true; if (!still || e.type === "pointerdown") wake(); light(boss(e)); }
  function open(on) { if (way || up || busy) return; used = true; wide = on ? 1 : 0; cv.setAttribute("aria-expanded", !!on); if (!on) light(""); wake(); }
  /* the boss that can be seen under the pointer: nothing while the cloth is in front of it */
  var ALL = ["giant", "mason", "swordsman"], from = null;
  function boss(e) { if (gap < .6 || busy) return ""; var r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / W; return Math.abs(u - .5) > gap * HALF ? "" : ALL[Math.max(0, Math.min(2, Math.floor(u * 3)))]; }
  function light(b) { if (back) [].forEach.call(back.children, function (d, n) { d.classList.toggle("on", ALL[n] === b); }); }
  cv.addEventListener("pointermove", at); cv.addEventListener("pointerdown", function (e) { from = [e.clientX, e.clientY]; at(e); });
  ["pointerleave", "pointercancel"].forEach(function (n) { cv.addEventListener(n, function () { hand.hold = false; light(""); }); });
  /* a click, not the end of a pull through the cloth */
  cv.addEventListener("click", function (e) { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) return; var b = boss(e), go = b && document.querySelector('[data-mode-go="' + b + '"]'); if (go) go.click(); else open(wide !== 1); });
  cv.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) open(wide !== 1); return; } var g = { ArrowLeft: -1.6, ArrowRight: 1.6, ArrowUp: 1.1, ArrowDown: -1.1 }[e.key]; if (!g) return; e.preventDefault(); gust += g; wake(); });
  function first() { W = cv.parentNode.clientWidth; H = cv.parentNode.clientHeight; make(Math.max(.5, Math.min(9, W && H ? shape() : 3)), function (C) { K = C; ready(); }); }
  function ready() {
    cv.hidden = false;
    new IntersectionObserver(function (e) { on = e[e.length - 1].isIntersecting; if (on && (old || gap)) wake(20); }).observe(cv);
    new ResizeObserver(size).observe(cv); addEventListener("resize", size); size();
    /* the first time the stage is in view the curtain opens a little by itself and stays like that, so everybody sees that somebody stands behind it */
    if (!still) { var peek = new IntersectionObserver(function (e) { if (!e[e.length - 1].isIntersecting) return; peek.disconnect(); setTimeout(function () { if (used || way || up) return; wide = AJAR; wake(); }, 700); }, { threshold: .6 }); peek.observe(cv); }
    function away() { pic.style.visibility = "hidden"; }
    if (still || !cv.animate) away(); else cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: "ease-out" }).finished.then(away, away);
    function jump(to) { up = to; way = 0; hang(K, RISE * to); for (var n = 0; n < K.N; n++) if (!K.pin[n]) { K.P[n * 3 + 1] += to ? RISE : -RISE; K.O[n * 3 + 1] = K.P[n * 3 + 1]; } }
    window.CLOTH = { lift: function () { away(); used = true; busy = false; light(""); if (!shown) return; if (still || gap > 1.1) { jump(1); shown = false; cv.hidden = true; return; } way = 1; wake(60); }, lower: function () { if (shown && way <= 0) return; shown = true; cv.hidden = false; gap = wide = 0; busy = false; cv.setAttribute("aria-expanded", false); if (still) { jump(0); size(); take(); return; } size(); for (var n = 0; n < 60; n++) step(K, 1 / 60); way = -1; wake(200); },
      /* a boss was chosen: draw both halves out of the window. false: back to where they were */
      part: function (on) { used = true; if (!shown || up) return; busy = on; wide = on ? GONE : 1; if (still) gap = wide; light(""); wake(); }, get up() { return up; } };
    if (document.getElementById("play").classList.contains("playing")) { away(); jump(1); shown = false; cv.hidden = true; }
  }
  first();
})();
