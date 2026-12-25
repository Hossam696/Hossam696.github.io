/* The player's fighter: how it is drawn and how its cloth moves. Loaded after play.js (it uses Pen, Strand, local, fig, Y, mix, cl) and before a fight.
   Only the picture is made here. Sizes, moves, reach and hit areas belong to the rig and the clips, and nothing in this file changes them. */
"use strict";
/* ---------- the figure: the same person as in the 3D view, seen from the side ----------
   Every part keeps the colour it has there: head, body, hands, cloth, sword. Turban and scarf are a light tint of the head. */
var ID = { head: "#c6a562", body: "#7189ba", hands: "#ba725e", cloth: "#7c9c6c", sword: "#bcc2c8", ground: "#508b91" }, OUT = "#11171a", OL = 2.1;
var TONES = {};
function tone(h, k) { var n = h + k; return TONES[n] || (TONES[n] = "#" + [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16); v = k > 1 ? v + (235 - v) * (k - 1) : v * k; return ("0" + Math.round(v).toString(16)).slice(-2); }).join("")); }
var WRAP = tone(ID.head, 1.5), HILT = tone(ID.sword, .74), BEARD = "#3d3224";

/* ---------- soft light ----------
   A part is shaded like a round thing: along one direction it goes from its dark side over the full colour to a slightly weaker edge.
   q: how much the light comes from that direction, -1 to 1. The seven colours for a part and a q are worked out once and kept. */
var RAMP = {}, RU = [0, .1, .26, .46, .68, .88, 1];
function ramp(col, q, k) { q = Math.round(q * 10) / 10; var n = col + q + "/" + k; return RAMP[n] || (RAMP[n] = RU.map(function (u) { var t = 2 * u - 1, v = q * t + .8 * Math.sqrt(1 - t * t); return tone(col, Math.round((1 + (mix(.56, 1.08, ss((v + .45) / 1.6)) - 1) * k) * 100) / 100); })); }
function lit(pen, p, col, k, ax) { var lx = pen.lx, ly = pen.ly, l = Math.hypot(lx, ly) || 1, nx = lx / l, ny = ly / l, q = l, lo = 1e9, hi = -1e9, i, v; if (ax !== undefined) { nx = -Math.sin(ax); ny = Math.cos(ax); q = lx * nx + ly * ny; }
  for (i = 0; i < p.length; i++) { v = p[i][0] * nx + p[i][1] * ny; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo < .5) return col;
  var m = p[0][0] * -ny + p[0][1] * nx, g = pen.c.createLinearGradient(nx * lo - ny * m, ny * lo + nx * m, nx * hi - ny * m, ny * hi + nx * m), C = ramp(col, cl(q, -1, 1), k); for (i = 0; i < 7; i++) g.addColorStop(RU[i], C[i]); return g; }
/* a closed line through all its points. A point with a third value is a corner: armour ends and cut cloth stay crisp there */
function bend(pen, p) { var c = pen.c, n = p.length, T = [], i; for (i = 0; i < n; i++) { if (p[i][2]) { T.push(null); continue; } var a = p[(i + n - 1) % n], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; T.push([dx / l, dy / l]); }
  c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (i = 0; i < n; i++) { var u = p[i], v = p[(i + 1) % n], s = T[i], e = T[(i + 1) % n], L = Math.hypot(v[0] - u[0], v[1] - u[1]) * .35; if (!s && !e) c.lineTo(v[0], v[1]); else c.bezierCurveTo(u[0] + (s ? s[0] * L : 0), u[1] + (s ? s[1] * L : 0), v[0] - (e ? e[0] * L : 0), v[1] - (e ? e[1] * L : 0), v[0], v[1]); } c.closePath(); }
/* one part: even outline, soft shade. k: how strong the shade is. ax: the direction a long part runs in; without it the part is shaded like a ball. The path stays set, for dim() */
function cel(pen, p, col, k, ax) { var c = pen.c; bend(pen, p); c.lineWidth = OL; c.lineJoin = "round"; c.strokeStyle = OUT; c.stroke(); c.fillStyle = k === 0 ? col : lit(pen, p, col, k === undefined ? 1 : k, ax); c.fill(); }
/* a soft shadow over the part drawn last, strongest at a, gone at b */
function dim(pen, a, b, v) { var c = pen.c, g = c.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, "rgba(14,20,22," + v + ")"); g.addColorStop(1, "rgba(14,20,22,0)"); c.fillStyle = g; c.fill(); }
/* a fold: a line that is dark in the middle and fades to both sides */
function fold(pen, p, w, v, col) { var c = pen.c, i, n = p.length, g = c.createLinearGradient(p[0][0], p[0][1], p[n - 1][0], p[n - 1][1]), h = col || "#0e1416"; g.addColorStop(0, h + "00"); g.addColorStop(.22, h); g.addColorStop(.78, h); g.addColorStop(1, h + "00"); c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (i = 1; i < n - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(p[n - 1][0], p[n - 1][1]); c.lineCap = c.lineJoin = "round"; c.strokeStyle = g; c.globalAlpha = v / 4; for (i = 4; i > 0; i--) { c.lineWidth = w * i / 4; c.stroke(); } c.globalAlpha = 1; }
/* a thin smooth line inside a part */
function seam(pen, p, w, col) { var c = pen.c, i, n = p.length; c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (i = 1; i < n - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); c.lineTo(p[n - 1][0], p[n - 1][1]); c.lineWidth = w; c.lineCap = "round"; c.strokeStyle = col; c.stroke(); }
function inside(pen, fn) { var c = pen.c; c.save(); c.clip(); fn(); c.restore(); }
/* a long part from a to b. prof: [along, front, back, corner] */
function pipe(a, b, prof, s) { var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * (s || 1), ny = dx / L * (s || 1), A = [], B = []; prof.forEach(function (q) { var x = a[0] + dx * q[0], y = a[1] + dy * q[0]; A.push([x + nx * q[1], y + ny * q[1], q[3]]); B.unshift([x - nx * q[2], y - ny * q[2], q[3]]); }); return A.concat(B); }
function path2(p, w) { var n = p.length, A = [], B = []; for (var i = 0; i < n; i++) { var a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; A.push([p[i][0] - dy / L * w[i][0], p[i][1] + dx / L * w[i][0], w[i][2]]); B.unshift([p[i][0] + dy / L * w[i][1], p[i][1] - dx / L * w[i][1], w[i][2]]); } return A.concat(B); }
function mix2(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; }
function way(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]); }
/* points of a part around o, turned by g. The corner mark is kept */
function at(o, g, pts, s) { var c = Math.cos(g), q = Math.sin(g); return pts.map(function (p) { return [o[0] + (p[0] * c - p[1] * q) * s, o[1] + (p[0] * q + p[1] * c) * s, p[2]]; }); }
/* trousers, then a tall boot with a folded cuff. g: the ground under the figure */
function legOf(pen, l, s, blue, red, g) { var h = Y(l.h), k = Y(l.k), a = Y(l.a), G = g + 1, up = function (p) { return p.map(function (q) { return [q[0], Math.min(q[1], G), q[2]]; }); }, sh = way(k, a);
  cel(pen, up(path2([mix2(h, k, -.1), mix2(h, k, .4), mix2(h, k, .85), mix2(k, a, .12), mix2(k, a, .5)], [[6 * s, 6 * s], [6.6 * s, 6.4 * s], [5.6 * s, 5.4 * s], [5.1 * s, 5 * s], [4.6 * s, 4.4 * s]])), blue, 1, sh); dim(pen, mix2(h, k, .55), mix2(k, a, .2), .4);
  /* shaft and foot are one outline */
  var sf = pipe(k, a, [[.38, 5.3, 5.1, 1], [.6, 4.8, 4.6], [.84, 4, 4]], s), ft = at(Y(l.b), l.r, [[-8.3, -7], [-8.8, -2.4], [-7.4, .9], [2, .9], [11.4, .9], [12.9, -1.4], [10.4, -4.4], [4.8, -6.8]], s); cel(pen, up(sf.slice(0, 3).concat(ft, sf.slice(4))), red, 1); dim(pen, mix2(k, a, .5), mix2(k, a, .85), .3);
  var f = at(Y(l.b), l.r, [[-6, -8.4], [-2.4, -7.2], [1.8, -8.2]], s); if (f[0][1] < G) fold(pen, f, 2 * s, .5);
  cel(pen, up(pipe(k, a, [[.3, 6.5, 6.2, 1], [.44, 6.3, 6.1], [.56, 5.9, 5.8, 1]], s)), tone(red, 1.06), 1, sh); }
/* blue sleeve, a bracer that widens to the elbow, a glove */
function armOf(pen, S, E, H, s, blue, red) { S = Y(S); E = Y(E); H = Y(H); var u = way(S, E), f = way(E, H);
  cel(pen, path2([mix2(S, E, -.26), mix2(S, E, -.08), mix2(S, E, .2), mix2(S, E, .55), mix2(S, E, .92), mix2(E, H, .16), mix2(E, H, .4)], [[2.4 * s, 2.4 * s], [4.7 * s, 4.5 * s], [5.4 * s, 5 * s], [4.5 * s, 4.4 * s], [4 * s, 4 * s], [3.9 * s, 3.9 * s], [3.4 * s, 3.4 * s]]), blue, 1, u); if (Math.cos(u - f) > -.3) fold(pen, [at(E, f, [[-1.4, -3.4]], s)[0], at(E, f, [[-.2, 0]], s)[0], at(E, f, [[-1.4, 3.2]], s)[0]], 2.4 * s, .3);
  cel(pen, at(H, f, [[-3.4, -2.8], [.6, -4], [4.4, -3.4], [5.7, -.4], [4.6, 3], [1, 4.2], [-3, 3]], s), red, 1); fold(pen, at(H, f, [[1.2, -1.6], [3.4, -.2], [2.6, 2]], s), 1.6 * s, .36);
  cel(pen, pipe(E, H, [[.12, 5.7, 5.3, 1], [.2, 5.9, 5.5], [.55, 4.5, 4.4], [.9, 3.5, 3.5, 1]], s), tone(red, 1.04), 1, f); seam(pen, pipe(E, H, [[.23, 5.2, 4.9], [.9, 3.2, 3.2]], s).slice(0, 1).concat([mix2(E, H, .26)], pipe(E, H, [[.23, 5.2, 4.9]], s).slice(1)), 1, tone(red, .52)); }

/* ---------- cloth: the loose end of the scarf, and a long skirt made of panels ----------
   Five hanging lines carry the skirt, each a short chain with weight. They lie against the leg they belong to, so a panel
   opens when that leg steps and falls back when it stands. [where on the belt, length, leg, side of the leg, distance to it at the hip, at the knee, at the shin, angle at rest] */
var RIBS = { A: [-6.8, 35, 0, -1, 6.4, 6.4, 5.6, -.2], C: [5, 35, 0, 1, 6, 2.6, -1, .1], B: [-7.8, 37, 1, -1, 6.6, 6.6, 6, -.26], S: [3.6, 37, 1, 1, 6, 2.6, -1, .06], K: [7.8, 25, 2, 1, 7, 7, 6.6, .16] }, RN = 6, TN = 10, TL = 50;
function dress(G, a) { a.tail = new Strand(TN, TL * a.r.s, {}); a.rib = {}; for (var k in RIBS) a.rib[k] = new Strand(RN, RIBS[k][1] * a.r.s, {}); a.hug = 0; a.edge = 1; a.look = a.face; a.bk = 1; }
/* where the belt is, and which way is forward along it (figure space, y down) */
function belt(J) { return { o: mix2(Y(J.wst), Y(J.hip), .42), e: [Math.cos(J.a1), Math.sin(J.a1)] }; }
function swayOf(G, a, dt, wind) { var J = a.J, w = wind || function (x, y) { return -30 * Math.sin(G.time * .9 + y * .03); };
  if (dt <= 0) return; skirt(a, dt, w); trail(a, dt, w);
  /* the sharp side of the curved blade leads a cut; between cuts it points down */
  var c = a.clip, e = Math.cos(J.wa) < -.15 ? -1 : 1; if (c && c.hit.length) { if (c.es === undefined) { var t = c.hit[0], q0 = sample(c, Math.max(0, t[0] - .03), new Float64Array(NC))[IX.wa], q1 = sample(c, Math.min(c.d, t[1]), new Float64Array(NC))[IX.wa]; c.es = q1 > q0 ? -1 : 1; } e = c.es; } a.edge += cl(e - a.edge, -dt * 14, dt * 14); }
/* the line the scarf end lies on: from under the ring over the shoulder blades and the small of the back, then down the back of the skirt.
   a.bk: 1 the back is behind, -1 it is in front; in between only while the figure turns round, when the scarf end passes behind the body to the other side */
function backAt(a) { var J = a.J, s = a.r.s, n = Y(J.nek), w = Y(J.wst), b = a.bk, bl = belt(J), e = bl.e, o = bl.o, dx = n[0] - w[0], dy = n[1] - w[1], l = Math.hypot(dx, dy) || 1, X = dy / l * b, Z = -dx / l * b, R = [at(n, J.a2 * .8, [[-7.4 * b, 2.6]], s)[0]];
  [[.84, 9.1], [.6, 10.3], [.32, 10], [.1, 9.2]].forEach(function (q) { R.push([w[0] + dx * q[0] + X * q[1] * s, w[1] + dy * q[0] + Z * q[1] * s]); }); R.push([o[0] - e[0] * 9.6 * s * b, o[1] - e[1] * 9.6 * s * b]);
  var P = {}, k, i; for (k in a.rib) { if (!a.rib[k].pt) return R; P[k] = local({ pt: a.rib[k].out || a.rib[k].pt }, a); } var far = function (A, B, i, d) { return ((A[i][0] - B[i][0]) * e[0] + (A[i][1] - B[i][1]) * e[1]) * d < 0 ? A[i] : B[i]; };
  for (i = 1; i < 5; i++) { var q = mix2(far(P.C, P.S, i, -1), far(P.A, P.B, i, 1), (b + 1) / 2); R.push([q[0] - e[0] * 1.6 * s * b, q[1] - e[1] * 1.6 * s * b]); } return R; }
/* the scarf end: a chain that hangs from under the ring. It is worked out relative to that place, so it can never leave it. Weight, the air it moves
   through and its own inertia move it; the back carries it; near the neck it is held flat, further down it is free, so a movement runs from top to bottom. */
function trail(a, dt, wind) { var T = a.tail, s = a.r.s, f = a.face, J = a.J, n = TN, seg = T.seg, i, k, it, q, p, z;
  if (a.side !== f) { if (a.side !== undefined) { a.bk = -.4 * Math.max(0, a.bk) - .1; if (T.q) T.q.forEach(function (z) { z.x *= .45; z.u *= .45; }); T.path = null; } a.side = f; } a.bk = Math.min(1, a.bk + dt * mix(5, 13, cl(1.3 - Math.abs(a.bk)))); var away = a.bk < .96, B = backAt(a), o = B[0], root = [a.x + f * o[0], o[1] - a.alt];
  /* the line, relative to the start, in the direction of the world */
  var L = B.map(function (z) { return [(z[0] - o[0]) * f, z[1] - o[1]]; }), M = [0];
  /* the skirt below swings on its own; the scarf end follows it calmly */
  if (T.path && T.path.length === L.length) for (i = 6; i < L.length; i++) L[i] = mix2(T.path[i], L[i], 1 - Math.exp(-dt / (.07 * (1 - a.hug) * (i - 5) / 4 + .001))); T.path = L; for (i = 1; i < L.length; i++) M.push(M[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); var rest = function (d) { for (var j = 1; j < L.length - 1 && d > M[j]; j++); return mix2(L[j - 1], L[j], (d - M[j - 1]) / (M[j] - M[j - 1] || 1)); };
  if (!T.q || Math.hypot(root[0] - T.r[0], root[1] - T.r[1]) > 160) { T.q = []; for (i = 0; i < n; i++) { q = rest(i * seg); T.q.push({ x: q[0], y: q[1], u: 0, v: 0 }); } T.r = root; T.V = [0, 0]; T.t = 0; }
  var Q = T.q, V = T.V, hug = a.hug, vx = (root[0] - T.r[0]) / dt, vy = (root[1] - T.r[1]) / dt, m = Math.hypot(vx, vy), ex = 1 - Math.exp(-dt * 38); if (m > 380) { vx *= 380 / m; vy *= 380 / m; } var ax = (vx - V[0]) * ex, ay = (vy - V[1]) * ex; V[0] += ax; V[1] += ay; T.r = root; var sp = Math.hypot(V[0], V[1]), fly = cl(sp / 260); a.fly = mix(a.fly || 0, fly, 1 - Math.exp(-dt * 5)); T.t += dt * mix(3, 12, a.fly);
  for (i = 1; i < n; i++) { q = Q[i - 1]; z = Q[Math.min(n - 1, i + 1)]; p = Q[i]; k = .5 * (1 - Math.pow(.62, dt * 120)); p.nu = p.u + ((i > 1 ? q.u : p.u) + z.u - 2 * p.u) * k; p.nv = p.v + ((i > 1 ? q.v : p.v) + z.v - 2 * p.v) * k; } for (i = 1; i < n; i++) { Q[i].u = Q[i].nu; Q[i].v = Q[i].nv; }
  var hold = [1, .5, .26, .12, .05, .022, .012, .008, .006, .005], w = wind(root[0], root[1], .5) * .32, sg = f * (a.bk < 0 ? -1 : 1);
  var drag = mix(8, 3.6, a.fly); for (i = 1; i < n; i++) { p = Q[i]; k = i / (n - 1); p.ox = p.x; p.oy = p.y; p.on = null; p.cut = 1;
    p.u -= ax * .7; p.v -= ay * .5; p.u += ((-V[0] - p.u) * drag + w * k + 340 * a.fly * k * Math.sin(T.t - k * 4.4)) * dt; p.v += ((-V[1] * .7 - p.v) * drag + 1500 + 240 * a.fly * k * Math.cos(T.t - k * 4.4)) * dt; p.x += p.u * dt; p.y += p.v * dt;
    /* held to the line on the back: firmly at the top, all along while the body rolls, passes round or lies */
    q = rest(i * seg); var h = 1 - Math.pow(1 - Math.max(hold[i], hug * .3, a.calm * .07, away ? .13 : 0), dt * 120); p.x += (q[0] - p.x) * h; p.y += (q[1] - p.y) * h; }
  for (it = 0; it < 6; it++) for (i = 1; i < n; i++) { p = Q[i]; q = Q[i - 1]; var dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || .01, g = (d - seg) / d, r = i === 1 ? 0 : .42; q.x += dx * g * r; q.y += dy * g * r; p.x -= dx * g * (1 - r); p.y -= dy * g * (1 - r);
    if (i > 1) { z = Q[i - 2]; p.x += (2 * q.x - z.x - p.x) * .035; p.y += (2 * q.y - z.y - p.y) * .035; }
    /* never through the back or the skirt */
    if (!away) { var best = 1e9, bn = null, j; for (j = 1; j < L.length; j++) { var A = L[j - 1], C = L[j], tx = C[0] - A[0], ty = C[1] - A[1], l2 = tx * tx + ty * ty || .01, t = cl(((p.x - A[0]) * tx + (p.y - A[1]) * ty) / l2, 0, j === L.length - 1 ? 9 : 1), cx = p.x - A[0] - tx * t, cy = p.y - A[1] - ty * t, e2 = cx * cx + cy * cy; if (e2 < best) { best = e2; var l = Math.sqrt(l2), nx = -ty / l * sg, ny = tx / l * sg; bn = [nx, ny, cx * nx + cy * ny]; } } if (bn[2] < 0) { p.x -= bn[0] * bn[2]; p.y -= bn[1] * bn[2]; p.on = bn; } }
    if (p.y + root[1] > -1) p.y = -1 - root[1]; }
  /* it does not stretch, does not fold back on itself, and lifts off the back less the nearer it is to the neck */
  var was = 0, turn = function (v) { return Math.atan2(Math.sin(v), Math.cos(v)); };
  for (i = 1; i < n; i++) { p = Q[i]; q = Q[i - 1]; dx = p.x - q.x; dy = p.y - q.y; d = Math.hypot(dx, dy) || .01; var u0 = rest((i - 1) * seg), u1 = rest(i * seg), ra = Math.atan2(u1[1] - u0[1], u1[0] - u0[0]), dev = turn(Math.atan2(dy, dx) - ra), lim = mix(.14, 1, k = i / (n - 1)) * (1 - a.calm * .6) * mix(.45, 1, a.fly); if (away) lim += .3; if (Math.abs(dev) > lim) p.cut = .5; dev = cl(dev, -lim, lim); if (i > 1) dev = was + cl(dev - was, -.3, .3); was = dev; var an = ra + dev; d = Math.min(d, seg * 1.02); p.x = q.x + Math.cos(an) * d; p.y = q.y + Math.sin(an) * d; if (p.y + root[1] > -1) p.y = -1 - root[1]; }
  for (i = 1; i < n; i++) { p = Q[i]; p.u = cl((p.x - p.ox) / dt, -600, 600); p.v = cl((p.y - p.oy) / dt, -600, 600);
    /* cloth does not bounce: what the back or a limit pushed away loses that speed */
    if (p.on) { d = p.u * p.on[0] + p.v * p.on[1]; if (d > 0) { p.u -= p.on[0] * d * .9; p.v -= p.on[1] * d * .9; } } p.u *= p.cut; p.v *= p.cut; }
  T.pt = Q.map(function (z) { return { x: root[0] + z.x, y: root[1] + z.y }; });
  ease(a, T, dt, .02); for (i = 1; i < n; i++) { p = T.out[i]; q = T.out[i - 1]; d = Math.hypot(p.x - q.x, p.y - q.y); if (d > seg * 1.05) { p.x = q.x + (p.x - q.x) * seg * 1.05 / d; p.y = q.y + (p.y - q.y) * seg * 1.05 / d; } } }
function skirt(a, dt, wind) { var J = a.J, f = a.face, s = a.r.s, R = a.rib, L = J.leg, bl = belt(J), o = bl.o, e = bl.e, k, i, it, P, p;
  /* turning round: what was the front of one side is now the back of the other, so no panel jumps */
  if (a.look !== f) { a.look = f; var z = R.B; R.B = R.C; R.C = z; z = R.S; R.S = R.A; R.A = z; if (R.K.pt) R.K.pt.forEach(function (q) { q.x = 2 * a.x - q.x; q.px = 2 * a.x - q.px; }); if (R.K.show) R.K.show.forEach(function (q) { q[0] = -q[0]; }); for (k in R) R[k].seg = RIBS[k][1] * s / (RN - 1); }
  /* the cloth is carried along with a part of the way the body goes; the rest is what makes it trail */
  var mx = (a.x - (a.ox === undefined ? a.x : a.ox)) * mix(.3, .9, a.hug), my = -(a.alt - (a.oalt || 0)) * .85, sl = cl(dt / (a.odt || dt), .2, 4); a.odt = dt; a.ox = a.x; a.oalt = a.alt; if (Math.abs(mx) + Math.abs(my) > 40) mx = my = 0;
  var tilt = Math.atan2(Math.sin(J.a1), Math.cos(J.a1)), lean = Math.abs(tilt), to = cl((lean - .8) / .45); a.hug += cl(to - a.hug, -dt * 11, dt * 14); a.calm = Math.max(a.hug, (a.calm || 0) - dt * 3); var hug = a.hug, damp = Math.pow(mix(.89, .7, a.calm), dt * 120) * sl, G = 1500 * (1 - hug * .8) * dt * dt, pull = 1 - Math.pow(1 - mix(.045, .3, a.calm), dt * 120);
  var legs = L.map(function (l) { return [Y(l.h), Y(l.k), Y(l.a)]; }), ahead = ss((legs[1][1][0] - legs[0][1][0]) / (16 * s) + .5);
  /* where a line wants to be at length D: hanging a little open, or lying along the leg that lifts it and falling from the knee */
  var want = function (m, A, side, r, an, D) { var tx = m[1][0] - m[0][0], ty = m[1][1] - m[0][1], tl = Math.hypot(tx, ty) || 1, sx = m[2][0] - m[1][0], sy = m[2][1] - m[1][1], sl = Math.hypot(sx, sy) || 1, k = [m[1][0] + ty / tl * side * r, m[1][1] - tx / tl * side * r], on = Math.max(hug, ss((side * (Math.atan2(k[0] - A[0], k[1] - A[1]) - an) + .1) / .3)), x = A[0] + Math.sin(an) * D, y = A[1] + Math.cos(an) * D, z = mix(side > 0 ? .15 : .5, 1, hug), gx = sx / sl * z, gy = sy / sl * z + 1 - z, gl = Math.hypot(gx, gy) || 1, W = [A, k, [k[0] + gx / gl * 99, k[1] + gy / gl * 99]], i, d;
    if (side < 0) W.splice(1, 0, [m[0][0] - e[0] * 8.6 * s, m[0][1] - e[1] * 8.6 * s]);
    for (i = 0; i < W.length - 1; i++) { d = Math.hypot(W[i + 1][0] - W[i][0], W[i + 1][1] - W[i][1]) || 1; if (D <= d || i === W.length - 2) break; D -= d; }
    return [mix(x, mix(W[i][0], W[i + 1][0], D / d), on), mix(y, mix(W[i][1], W[i + 1][1], D / d), on)]; };
  /* keep a point on its own side of a thigh or a shin */
  var off = function (p, u, v, side, r0, r1, t0, t1) { var dx = v[0] - u[0], dy = v[1] - u[1], l = Math.hypot(dx, dy) || 1, x = (p.x - a.x) * f - u[0], y = p.y + a.alt - u[1], t = (x * dx + y * dy) / (l * l); if (t < t0 || t > t1) return; var nx = dy / l * side, ny = -dx / l * side, d = mix(r0, r1, cl(t)) * s - x * nx - y * ny; if (d <= 0) return; d = Math.min(d, 4); p.x += nx * d * f; p.y += ny * d; p.px += nx * d * f * .85; p.py += ny * d * .85; };
  for (k in RIBS) { var q = RIBS[k], S = R[k], seg = S.seg, A = [o[0] + e[0] * q[0] * s, o[1] + e[1] * q[0] * s], top = [a.x + f * A[0], A[1] - a.alt], side = q[3], r = q[5] * s, ls = q[2] === 2 ? legs : [legs[q[2]]], an = q[7] + tilt * .25, pl = q[2] === 2 ? Math.max(pull, 1 - Math.pow(.83, dt * 120)) : pull;
    if (!S.pt || Math.hypot(S.pt[0].x - top[0], S.pt[0].y - top[1]) > 200) S.reset(top); P = S.pt;
    for (i = 1; i < RN; i++) { p = P[i]; p.x += mx; p.px += mx; p.y += my; p.py += my; var vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp, h = q[2] === 2 ? mix2(want(legs[0], A, side, r, an, i * seg), want(legs[1], A, side, r, an, i * seg), ahead) : want(ls[0], A, side, r, an, i * seg);
      p.px = p.x; p.py = p.y; p.x += vx + wind(p.x, p.y, i / RN) * 1.6 * dt * dt + (a.x + f * h[0] - p.x) * pl; p.y += vy + G + (h[1] - a.alt - p.y) * pl; }
    P[0].x = P[0].px = top[0]; P[0].y = P[0].py = top[1];
    for (it = 0; it < 3; it++) for (i = 1; i < RN; i++) { p = P[i]; /* cloth cannot stretch, but it may fold */ var u = P[i - 1], far = Math.hypot(p.x - u.x, p.y - u.y); if (far > seg || far < seg * .55) S.pull(u, p, far > seg ? seg : seg * .55, i === 1 ? 0 : .5); for (var n = 0; n < ls.length; n++) { off(p, ls[n][0], ls[n][1], side, q[4], q[5], .05, 1.05); off(p, ls[n][1], ls[n][2], side, q[5], q[6], .02, .9); } if (p.y > -1) p.y = -1; }
    /* the short flap in front bends in one curve and never crumples when the knee comes up fast */
    if (q[2] === 2) { var was = 0; for (i = 1; i < RN; i++) { p = P[i]; u = P[i - 1]; h = mix2(want(legs[0], A, side, r, an, i * seg), want(legs[1], A, side, r, an, i * seg), ahead); var t0 = i > 1 ? was : Math.atan2(h[1] - A[1], f * (h[0] - A[0])), t1 = Math.atan2(p.y - u.y, p.x - u.x), bd = Math.atan2(Math.sin(t1 - t0), Math.cos(t1 - t0)), far = cl(Math.hypot(p.x - u.x, p.y - u.y), seg * .88, seg); was = t0 + cl(bd, -.55, .55); if (hug < .5 && Math.sin(was) < -.1) { was = Math.cos(was) < 0 ? PI + .1 : -.1; } p.x = u.x + Math.cos(was) * far; p.y = Math.min(-1, u.y + Math.sin(was) * far); } } }
  /* a panel is never narrower than a hand at the belt and three hands at the hem */
  [["B", "S", 9.5, 16], ["A", "C", 9, 15]].forEach(function (q) { var U = R[q[0]].pt, V = R[q[1]].pt, dx = (U[RN - 1].x + V[RN - 1].x - U[0].x - V[0].x) * f, dy = U[RN - 1].y + V[RN - 1].y - U[0].y - V[0].y, l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l; for (var i = 1; i < RN; i++) { var u = U[i], v = V[i], d = ((v.x - u.x) * f * nx + (v.y - u.y) * ny), want = mix(q[2], q[3], i / (RN - 1)) * s; if (d < want) { d = (want - d) * .5; u.x -= nx * d * f; u.y -= ny * d; v.x += nx * d * f; v.y += ny * d; if (u.y > -1) u.y = -1; if (v.y > -1) v.y = -1; } } });
  for (k in R) ease(a, R[k], dt, .016); }
/* what is drawn follows what is worked out with a very short delay, none at the belt and most at the hem: contact with a leg never shows as a jerk */
function ease(a, S, dt, tau) { var n = S.pt.length, D = S.show, i, q; if (!D) D = S.show = S.pt.map(function (p) { return [p.x - a.x, p.y + a.alt, 0]; }); for (i = 0; i < n; i++) { q = S.pt[i]; var x = q.x - a.x, y = q.y + a.alt, k = i ? 1 - Math.exp(-dt / (tau * i / (n - 1))) : 1; if (Math.abs(D[i][0] - x) + Math.abs(D[i][1] - y) > 60) k = 1; D[i][0] += (x - D[i][0]) * k; D[i][1] += (y - D[i][1]) * k; } S.out = D.map(function (z) { return { x: z[0] + a.x, y: z[1] - a.alt }; }); }
/* the same line without its small kinks */
function soft(p) { return p.map(function (q, i) { return i && i < p.length - 1 ? [(p[i - 1][0] + p[i + 1][0]) / 4 + q[0] / 2, (p[i - 1][1] + p[i + 1][1]) / 4 + q[1] / 2] : q; }); }
/* the scarf end as a band of cloth: as wide at the neck as the ring lets it out, wider at the end, a slanting cut. In: the side that lies on the body */
function ribbon(pen, p, s, gd, near) { p = soft(p); var n = p.length - 1, E = [], F = [], C = [], i, c = pen.c, W = [2.4, 2.8, 3.1, 3.4, 3.6, 3.8, 4, 4.2, 4.4, 4.6]; near = near || 1;
  for (i = 0; i <= n; i++) { var a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * s, ny = dx / l * s, e = i === n ? 3 : 0, q = p[i]; E.push([q[0] + nx * W[i] + dx / l * e, Math.min(gd, q[1] + ny * W[i] + dy / l * e), i === n || !i]); F.push([q[0] - nx * W[i] - dx / l * e * .4, Math.min(gd, q[1] - ny * W[i] - dy / l * e * .4), i === n || !i]); C.push([q[0], Math.min(gd, q[1])]); }
  var S = E.concat(F.slice().reverse()); cel(pen, S, WRAP, .9, way(p[1], p[n])); dim(pen, p[0], p[3], .42);
  var cr = function (i0, i1, k0, k1) { var o = []; for (var j = i0; j <= i1; j++) o.push(mix2(E[j], F[j], mix(k0, k1, (j - i0) / (i1 - i0)))); return o; };
  inside(pen, function () { fold(pen, cr(1, n - 1, .42, .34), 3.6 * s, .3); fold(pen, cr(2, n, .72, .66), 2.4 * s, .2); });
  seam(pen, [mix2(E[n], E[n - 1], .42), mix2(F[n], F[n - 1], .42)], .9, tone(WRAP, .6)); }
/* a piece of a hanging line, from u0 to u1 of its length */
function part(p, u0, u1) { var n = p.length - 1, o = [], at = function (u) { u = cl(u) * n; var i = Math.min(n - 1, u | 0); return mix2(p[i], p[i + 1], u - i); }; o.push(at(u0)); for (var i = 1; i < n; i++) if (i / n > u0 + .02 && i / n < u1 - .02) o.push(p[i]); o.push(at(u1)); return o; }
function ends(p) { var q = p.slice(); q[0] = [q[0][0], q[0][1], 1]; q[q.length - 1] = [q[q.length - 1][0], q[q.length - 1][1], 1]; return q; }
/* one tier of a panel between two hanging lines: cloth with soft folds, border line, hem band */
function tier(pen, U, V, u1, s, col, wide, band) { var A = part(U, 0, u1), B = part(V, 0, u1), n = A.length - 1, m = B.length - 1;
  if (wide) { A = A.map(function (q, i) { var d = [q[0] - B[Math.min(m, i)][0], q[1] - B[Math.min(m, i)][1]], l = Math.hypot(d[0], d[1]) || 1, k = wide * s * i / n / l; return [q[0] + d[0] * k, q[1] + d[1] * k]; }); }
  var p = ends(A).concat(ends(B).reverse()), ax = way(mix2(A[0], B[0], .5), mix2(A[n], B[m], .5)), IN = function (u) { return A.map(function (q, i) { return mix2(q, B[Math.min(m, i)], u); }); };
  var up = function (P, k) { var q = P[P.length - 1], r = P[P.length - 2], l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1; return mix2(q, r, Math.min(.9, k * s / l)); }, a1 = up(A, 3.2), b1 = up(B, 3.2);
  cel(pen, p, col, 1, ax); dim(pen, mix2(A[0], B[0], .5), mix2(A[2], B[Math.min(m, 2)], .5), .34);
  inside(pen, function () { fold(pen, IN(.3), 5 * s, .34); fold(pen, IN(.62), 3.4 * s, .2);
    if (band) { var P = [a1, b1, B[m], A[n]]; pen.poly(P); pen.c.fillStyle = lit(pen, P, tone(col, 1.1), 1, ax); pen.c.fill(); seam(pen, [a1, b1], .9, tone(col, .5)); } });
  /* the border runs down beside the open edge */
  if (band) seam(pen, B.map(function (q, i) { return i === m ? mix2(b1, a1, .17) : mix2(q, A[Math.min(n, i)], .17); }).slice(0, m + 1), .9, tone(col, .56)); }

function figure(c, pen, a, o) { o = o || {}; var J = a.J, s = a.r.s, L = J.leg, B = ID.body, dk = tone(B, .72), Hd = ID.hands, hdk = tone(Hd, .74), Cl = ID.cloth, cdk = tone(Cl, .76);
  /* head over heels the turban would sink into the ground: the picture is lifted by that much, the rules do not notice */
  var lift = Math.max(0, -(J.hed[1] + Math.cos(J.hd) * 7 * s) + 8.6 * s - a.alt), gd = a.alt + lift;
  fig(c, a, function () { if (lift) c.translate(0, -lift);
    var h = Y(J.hip), w = Y(J.wst), n = Y(J.nek), hd = Y(J.hed), Q = function (p) { return at(hd, J.hd, p, s); }, N = function (p) { return at(n, J.a2 * .8, p, s); }, i, ta = way(w, n);
    var r = {}, k; for (k in a.rib) r[k] = soft(local({ pt: a.rib[k].out || a.rib[k].pt }, a));
    var turning = a.bk !== undefined && a.bk < .96, tail = function () { if (a.tail && a.tail.pt) ribbon(pen, local({ pt: a.tail.out || a.tail.pt }, a), s, gd); };
    armOf(pen, J.sF, J.eF, J.hF, s, dk, hdk); if (o.behind) o.behind(J);
    /* while the figure turns round, the scarf end passes behind it */
    if (turning) tail();
    /* skirt and legs: inside of the cloth, far leg, far panel, near leg, front flap, near panel in two tiers */
    var back = r.A.map(function (q, i) { return q[0] < r.B[i][0] ? q : r.B[i]; }), front = r.C.map(function (q, i) { return q[0] > r.S[i][0] ? q : r.S[i]; }); bend(pen, ends(part(back, 0, .88)).concat(ends(part(front, 0, .88)).reverse())); c.fillStyle = tone(Cl, .46); c.fill();
    legOf(pen, L[0], s, dk, hdk, gd); tier(pen, r.A, r.C, .9, s, cdk, 0, 1);
    legOf(pen, L[1], s, B, Hd, gd);
    var se = [h[0] - 1.4 * s, h[1] - 1 * s], sr = 8.6 * s * cl(a.hug * 4); if (sr > 3) cel(pen, [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return [se[0] + Math.cos(i * PI / 4) * sr, Math.min(gd, se[1] + Math.sin(i * PI / 4) * sr)]; }), tone(Cl, .88));
    var K0 = r.K[0], K1 = mix2(r.K[2], r.K[3], .5), K2 = r.K[RN - 1], C1 = [1.6 * K1[0] - (K0[0] + K2[0]) * .3, 1.6 * K1[1] - (K0[1] + K2[1]) * .3], kf = [], kb = [], ki = [], kl = Math.hypot(K2[0] - K0[0], K2[1] - K0[1]) || 1, kx = -(K2[1] - K0[1]) / kl, ky = (K2[0] - K0[0]) / kl;
    for (i = 0; i <= 4; i++) { var u = i / 4, q0 = mix2(K0, C1, u), q1 = mix2(C1, K2, u), q = mix2(q0, q1, u), dx = q1[0] - q0[0], dy = q1[1] - q0[1], l = Math.hypot(dx, dy) || 1, W = mix(5.5, 9.5, u) * s, ex = -dy / l, ey = dx / l; ex += kx; ey += ky; if (i === 4) { ex -= .5; ey *= .7; } l = Math.hypot(ex, ey) || 1; ex /= l; ey /= l; kf.push([q[0], Math.min(gd, q[1])]); kb.push([q[0] + ex * W, Math.min(gd, q[1] + ey * W)]); if (i < 4) ki.push(mix2(kf[i], kb[i], .26)); }
    cel(pen, ends(kf).concat(ends(kb).reverse()), tone(Cl, .95), 1, way(K0, K2)); dim(pen, K0, K1, .34); ki.push(mix2(mix2(kf[4], kb[4], .26), ki[3], .3), mix2(mix2(kf[4], kb[4], .9), mix2(kf[3], kb[3], .9), .3)); pen.line(ki, .9, tone(Cl, .54));
    tier(pen, r.B, r.S, 1, s, tone(Cl, .94), 0, 1); tier(pen, r.B, r.S, .68, s, Cl, 1.6, 1);
    /* cuirass: the narrow piece at the waist, then the chest plate over it */
    cel(pen, path2([mix2(h, w, .4), mix2(h, w, .8), mix2(w, n, .08), mix2(w, n, .34)], [[8.7 * s, 8.5 * s, 1], [8 * s, 7.9 * s], [7.9 * s, 7.7 * s], [8.8 * s, 8.2 * s]]), tone(Hd, .95), 1, ta); dim(pen, mix2(w, n, .12), mix2(h, w, .6), .4);
    var ch = pipe(w, n, [[.13, 9.4, 8.3, 1], [.36, 10.9, 9.1], [.62, 11.5, 9.3], [.86, 9.4, 8.4], [1.03, 5, 5]], s); cel(pen, ch, Hd, 1, ta); dim(pen, mix2(w, n, 1), mix2(w, n, .66), .34); var rb = pipe(w, n, [[.36, 10.4, 8.7]], s), rm = mix2(w, n, .43); fold(pen, [rb[0], rm, rb[1]], 2.6 * s, .34); seam(pen, [rb[0], rm, rb[1]], .9, tone(Hd, .56));
    /* the loose end of the scarf lies on the back, over cuirass and skirt; the ring lies over its start */
    if (!turning) tail();
    /* neck, scarf falling from the turban to the shoulder, face, beard, turban */
    cel(pen, pipe(n, hd, [[-.2, 4, 4], [1, 3.8, 3.8]], s), tone(ID.head, .74), .6);
    cel(pen, Q([[-1, -5], [-6.8, -6.4], [-8.4, -3]]).concat(N([[-9.4, -2], [-8.6, 3], [-1, 1]])), tone(WRAP, .9), 1, way(hd, n)); dim(pen, hd, n, .3);
    cel(pen, N([[-10.6, 2], [-8.8, -2.6], [-4, -4.8], [2.4, -3.8], [8, -1.6], [10.9, 2.4], [9.4, 7], [4, 9.8], [-3.6, 8.4], [-9.4, 6.4]]), WRAP); inside(pen, function () { fold(pen, N([[-9.6, .4], [-2, 2.4], [5.4, 2], [10.4, -.4]]), 3 * s, .42); fold(pen, N([[-9.8, 4], [-2, 6.2], [5, 6], [10, 3]]), 2.6 * s, .34); }); seam(pen, N([[-9, 1.2], [-1.6, 3.4], [5, 3.2], [9.6, .8]]), .8, tone(WRAP, .56));
    /* face and beard are one outline; the beard is painted into it, so that the cheek stays free */
    var fc = Q([[-4.4, -7], [6.4, -7], [7.6, -4.4], [7.5, -2.4], [8.8, -.2], [10.2, 1.8], [8.9, 2.9], [9.4, 5], [9.6, 8.2], [8, 11.2], [4.4, 10.8], [.4, 7.8], [-3, 3.6]]); cel(pen, fc, ID.head, .9);
    inside(pen, function () { bend(pen, Q([[-3.6, -4], [-1.2, -3.6], [-.1, 1], [1.4, 4], [4.2, 5], [5.8, 3.6], [8.4, 2.7], [10.4, 3.4], [11, 8], [9, 13], [2, 12], [-4, 6]])); c.fillStyle = BEARD; c.fill(); dim(pen, Q([[3, 13]])[0], Q([[6, 3]])[0], .4); fold(pen, Q([[7, 5.6], [8.3, 5.3], [9.6, 5.5]]), 1.5 * s, 1, tone(ID.head, .8)); fold(pen, Q([[-4, -6], [2, -5.4], [8, -6]]), 3.4 * s, .5); });
    seam(pen, Q([[4, -2.9], [5.6, -3.3], [7.2, -2.9]]), 1.1 * s, BEARD); fold(pen, Q([[4.9, -1.5], [6.6, -1.4]]), 1.3 * s, .9); cel(pen, Q([[-3.8, -2.6], [-2, -3.6], [-.6, -2.2], [-1.2, .4], [-2.4, 1.6], [-3.6, .2]]), tone(ID.head, .94), .7);
    /* the turban: one soft volume, wound from bands that cross at the front */
    var tb = Q([[-9.2, -5.2], [-10.8, -8.2], [-9.8, -12], [-7, -14.8], [-3, -17.2], [1.4, -17.9], [5.6, -16.6], [8.4, -13.9], [10.2, -10.8], [10.4, -7.8], [8.6, -5.6], [2.4, -5.2], [-4, -4]]), band = function (p, v, col) { var g = Q(p); bend(pen, g); c.lineWidth = 1.2; c.strokeStyle = tone(WRAP, .4); c.stroke(); c.fillStyle = lit(pen, g, col || WRAP, v); c.fill(); }; cel(pen, tb, tone(WRAP, .97));
    inside(pen, function () { fold(pen, Q([[-7.6, -13.8], [-1, -14.6], [5, -15.6]]), 2.6 * s, .4); band([[-12, -4], [-12, -9.4], [-7, -13], [0, -13.4], [6, -12.2], [12, -9], [12, -4], [4, -7.4], [-4, -7.6]], .8); band([[-12, -3], [-11.4, -7.4], [-5, -7.4], [2, -9.6], [7, -13.4], [10, -15], [12, -10], [8, -7.4], [3, -4], [-4, -2]], .9, tone(WRAP, 1.06)); fold(pen, Q([[-8, -5.4], [-1, -6], [5, -8.6], [9.4, -11.6]]), 1.8 * s, .3); });
    if (o.shield) o.shield(J);
    var gr = Y(J.hN), tp = Y(J.tip); if (tp[1] > gd) { var ln = Math.hypot(tp[0] - gr[0], tp[1] - gr[1]), dn = Math.min(ln, gd - gr[1]); tp = [gr[0] + (tp[0] < gr[0] ? -1 : 1) * Math.sqrt(Math.max(0, ln * ln - dn * dn)), gr[1] + dn]; }
    sword(pen, gr, tp, s, a.edge === undefined ? 1 : a.edge);
    armOf(pen, J.sN, J.eN, J.hN, s, B, Hd); if (o.front) o.front(J);
  }); }
/* a curved shamshir. It starts in the hand and ends exactly where the rules say the point is; the curve lies between them. e: which side is sharp, 1 or -1 */
function sword(pen, g, t, s, e) { var c = pen.c, wa = Math.atan2(t[1] - g[1], t[0] - g[0]), z = Math.hypot(t[0] - g[0], t[1] - g[1]) / s, K = 6.4 * e * cl(z / 58), tilt = K * .042, ew = (e < 0 ? -1 : 1) * Math.max(.5, Math.abs(e)), H = function (p) { return at(g, wa + tilt, p, s); }, i;
  if (z > 8) { var up = [], lo = [], md = [], m = 10; for (i = 0; i <= m; i++) { var u = i / m, x = mix(3, z, u), y = K * Math.sin(PI * Math.pow(u, 1.12)), b = (u < .6 ? mix(2.3, 2.9, u / .6) : 2.9 * Math.sqrt(1 - Math.pow((u - .6) / .4, 1.7))) + (i === m ? 0 : .1), k = i === m || !i ? 1 : 0; up.push([x, y - b * ew, k]); lo.push([x, y + b * ew, k]); md.push([x, y + b * ew * .05, k]); }
    /* silver: the ground side in full light, the back of the blade softly darker towards the hand, a crisp ridge between them */
    var P = function (q) { return at(g, wa, q, s); }; cel(pen, P(up.concat(lo.reverse())), ID.sword, 0); dim(pen, g, mix2(g, t, .5), .24); bend(pen, P(up.concat(md.reverse()))); var q = c.createLinearGradient(g[0], g[1], t[0], t[1]); q.addColorStop(0, tone(ID.sword, .64)); q.addColorStop(.55, tone(ID.sword, .76)); q.addColorStop(1, tone(ID.sword, .92)); c.fillStyle = q; c.fill(); }
  var gr = H([[-8, 0], [4, 0]]), gd = H([[7.6, -8.4 * e], [5.2, -7 * e], [4.4, 0], [4.4, 6.4 * e], [2.4, 8.4 * e]]), pm = H([[-8, 0], [-11.4, .4 * e], [-12.6, 3.4 * e]]), ln = function (p, w, col) { seam(pen, p, w, col); }; c.lineJoin = "round"; ln(gr, 5.2, OUT); ln(pm, 5.6, OUT); ln(gd, 4.9, OUT); ln(gr, 3.1, tone(ID.sword, .6)); ln(pm, 3.5, tone(ID.sword, .7)); ln(gd, 2.8, HILT); var up1 = function (p) { return p.map(function (q) { return [q[0] + pen.lx * .7, q[1] + pen.ly * .9]; }); }; ln(up1(gd), 1, tone(ID.sword, .86)); ln(up1(pm), 1.2, tone(ID.sword, .82)); }
/* the hanging lines, for the switch under the stage */
function lines(c, a, col, r) { dots(c, a.tail, col, r); for (var k in a.rib) dots(c, a.rib[k], col, r * .8); }
