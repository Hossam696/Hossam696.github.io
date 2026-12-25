/* A small animation kit for the play area on this page. Plain JavaScript and one 2D canvas, no library.
   Figures: poses are keyframed (hips, spine, hands, weapon angle), legs and arms are solved with two bones,
   feet stay where they are planted until they take a real step, and every change of move is blended by letting the
   old pose die out like a damped spring. Capes and hair are points that keep their distance. */
"use strict";
var PI = Math.PI;
function mix(a, b, t) { return a + (b - a) * t; }
function cl(t, a, b) { a = a || 0; b = b === undefined ? 1 : b; return t < a ? a : t > b ? b : t; }
function ss(t) { t = cl(t); return t * t * (3 - 2 * t); }
var EASE = { s: ss, l: function (t) { return t; }, i: function (t) { return t * t * t; }, o: function (t) { t = 1 - t; return 1 - t * t * t; }, q: function (t) { return t * t; }, h: function (t) { t = 1 - t; return 1 - t * t * t * t * t; } };
function rng(s) { s = (s * 2654435761) >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
var CH = ["hx", "hy", "sp", "ch", "nk", "tw", "rx", "ry", "wa", "wl", "ox", "oy", "oa", "two", "br", "ax", "ay", "bx", "by"], NC = CH.length, IX = {}; CH.forEach(function (c, i) { IX[c] = i; });
var ZERO = { hx: 0, hy: 0, sp: 0, ch: 0, nk: 0, tw: 0, rx: 10, ry: -14, wa: 1, wl: 1, ox: 8, oy: -14, oa: 0, two: 0, br: 0, ax: -6, ay: -40, bx: 8, by: -38 };
function P(o, base) { var a = new Float64Array(NC); for (var i = 0; i < NC; i++) { var c = CH[i]; a[i] = o[c] !== undefined ? o[c] : base ? base[i] : ZERO[c]; } return a; }
/* clip: d length, k [[time, pose changes, ease into it]], root [[time, distance]], steps [[time, foot, place, length, height]], hit [[from, to, data]] */
function clip(o, guard) { var last = guard, K = []; (o.k[0][0] > 0 ? [[0, {}]].concat(o.k) : o.k).forEach(function (q) { last = P(q[1], last); K.push({ t: q[0], p: last, e: EASE[q[2] || "s"] }); }); if (K[K.length - 1].t < o.d) K.push({ t: o.d, p: o.hold ? last : guard, e: ss }); o.K = K; o.root = o.root || [[0, 0]]; o.steps = o.steps || []; o.hit = o.hit || []; o.can = o.can === undefined ? o.d : o.can; return o; }
function sample(c, t, out) { var K = c.K, i = 1; while (i < K.length - 1 && t > K[i].t) i++; var a = K[i - 1], b = K[i] || a, u = b.t > a.t ? b.e(cl((t - a.t) / (b.t - a.t))) : 1; for (var n = 0; n < NC; n++) out[n] = a.p[n] + (b.p[n] - a.p[n]) * u; return out; }
function track(R, t) { var i = 1; if (R.length < 2 || t <= R[0][0]) return R[0][1]; while (i < R.length - 1 && t > R[i][0]) i++; var a = R[i - 1], b = R[i]; return a[1] + (b[1] - a[1]) * EASE[b[2] || "s"](cl((t - a[0]) / (b[0] - a[0]))); }
function ik(ax, ay, bx, by, l1, l2, dir) { var dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || .001, m = Math.min(d, l1 + l2 - .02), n = Math.max(m, Math.abs(l1 - l2) + .02), k = Math.acos(cl((l1 * l1 + n * n - l2 * l2) / (2 * l1 * n), -1, 1)), g = Math.atan2(dy, dx) + dir * k; var ux = dx / d, uy = dy / d; return [ax + l1 * Math.cos(g), ay + l1 * Math.sin(g), ax + ux * m, ay + uy * m]; }
/* distance between two segments */
function segd(a, b, c, d) { var ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - c[0], vy = d[1] - c[1], wx = a[0] - c[0], wy = a[1] - c[1], A = ux * ux + uy * uy + 1e-9, E = vx * vx + vy * vy + 1e-9, f = vx * wx + vy * wy, g = ux * wx + uy * wy, b2 = ux * vx + uy * vy, den = A * E - b2 * b2, s, t; s = den > 1e-9 ? cl((b2 * f - g * E) / den) : 0; t = (b2 * s + f) / E; if (t < 0) { t = 0; s = cl(-g / A); } else if (t > 1) { t = 1; s = cl((b2 - g) / A); } return Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t); }

/* ---------- a figure ---------- */
function Actor(rig, clips, guard, x, face) {
  this.r = rig; this.C = clips; this.g = guard; this.x = x; this.face = face; this.alt = 0; this.vx = 0; this.vy = 0; this.clip = null; this.cn = ""; this.t = 0; this.ph = 0; this.free = false; this.time = Math.random() * 0;
  this.p = Float64Array.from(guard); this.raw = Float64Array.from(guard); this.off = new Float64Array(NC); this.ov = new Float64Array(NC); this.prev = Float64Array.from(guard); this.w = 26;
  var h = rig.home, s = rig.s; this.feet = [0, 1].map(function (i) { return { x: x + face * h[i] * s, y: 0, r: 0, st: 0, t: 0, d: .2, x0: 0, y0: 0, h: 0, off: 0, age: 9 }; });
  this.J = {}; this.wp = null; this.jolt = 0; this.jv = 0; this.swing = 0; this.ev = []; this.mv = 0; this.loc = 0; this.solve();
}
Actor.prototype = {
  play: function (name, w) { var c = this.C[name]; this.clip = c; this.cn = name; this.t = 0; this.swing++; this.done = false; this.sn = 0; this.w = w || c.w || 24; var q = sample(c, 0, new Float64Array(NC)); this.kick(q); this.en = 0; if (c.free && !this.free) this.lift(); if (!c.free && this.free && !c.air) this.land(); },
  rest: function (w) { this.clip = null; this.cn = ""; this.done = true; this.w = w || 15; this.kick(this.base(new Float64Array(NC))); if (this.free && this.alt <= 0) this.land(); },
  /* remember how far the shown pose is from the new one, so it can die out */
  kick: function (q) { for (var i = 0; i < NC; i++) { var d = this.p[i] - q[i]; if (i === IX.wa || i === IX.br) d = Math.atan2(Math.sin(d), Math.cos(d)); this.off[i] = d; } this.raw = q; },
  turn: function (f) { if (f === this.face) return; this.face = f; var p = this.p, o = this.off, I = IX; [p, this.prev].forEach(function (a) { [I.hx, I.sp, I.ch, I.rx, I.ox, I.tw].forEach(function (i) { a[i] = -a[i]; }); a[I.wa] = PI - a[I.wa]; a[I.oa] = -a[I.oa]; }); this.kick(this.clip ? sample(this.clip, this.t, new Float64Array(NC)) : this.base(new Float64Array(NC))); var t = this.feet[0]; this.feet[0] = this.feet[1]; this.feet[1] = t; this.ph += .5; this.w = Math.min(this.w, 17); },
  lift: function () { this.free = true; },
  land: function () { this.free = false; var a = this; this.feet.forEach(function (f, i) { a.step(i, a.r.home[i], .07, 0); f.y0 = Math.max(0, f.y); }); },
  step: function (i, off, d, h) { var f = this.feet[i]; f.st = 1; f.t = 0; f.d = d; f.x0 = f.x; f.y0 = f.y; f.r0 = f.r; f.h = h * this.r.s; f.off = off * this.r.s * this.face; f.tx = f.x; f.age = 0; },
  base: function (q) { // standing, walking and running, by speed
    var g = this.g, r = this.r, v = this.vx * this.face / r.s, s = Math.abs(v), run = ss((s - r.v1) / (r.v2 - r.v1)), wk = ss(s / 40), a = this.ph * 2 * PI, rn = r.run || g, i; for (i = 0; i < NC; i++) q[i] = mix(g[i], rn[i], run);
    q[IX.hy] += -wk * mix(1.2, 3.4, run) + wk * mix(1.1, 3.2, run) * Math.cos(2 * a + mix(0, 2.4, run)); q[IX.sp] += wk * (.05 + .05 * run) * Math.sign(v) ; q[IX.tw] += wk * mix(.35, .7, run) * Math.sin(a); q[IX.rx] += wk * mix(1.6, 5, run) * Math.sin(a); q[IX.ox] -= wk * mix(2.4, 9, run) * Math.sin(a); q[IX.oy] += wk * run * 3 * Math.cos(a); q[IX.wa] += wk * .05 * Math.sin(2 * a);
    var b = Math.sin(this.time * r.breath), k = 1 - wk; q[IX.hy] += k * (b * .55 - .3); q[IX.ch] += k * b * .022; q[IX.ry] += k * b * .7; q[IX.oy] += k * b * .6; q[IX.wa] += k * .035 * Math.sin(this.time * r.breath - .7); q[IX.nk] -= k * b * .02; return q; },
  update: function (dt) {
    var r = this.r, s = r.s, c = this.clip, i; this.time += dt;
    if (c) { var t0 = this.t; this.t = Math.min(c.d, this.t + dt * (this.rate || 1)); var dr = track(c.root, this.t) - track(c.root, t0); this.x += dr * s * this.face * (this.rs === undefined ? 1 : this.rs); this.mv = dr * s * this.face / dt; while (this.sn < c.steps.length && c.steps[this.sn][0] <= this.t) { var q = c.steps[this.sn++]; this.step(q[1], q[2], q[3], q[4]); } while (c.ev && this.en < c.ev.length && c.ev[this.en][0] <= this.t) this.ev.push(c.ev[this.en++][1]); sample(c, this.t, this.raw); if (this.t >= c.d) this.done = true; }
    else { this.x += this.vx * dt; this.mv = this.vx; this.gait(dt); this.base(this.raw); }
    if (this.alt > 0 || this.vy > 0) { this.alt += this.vy * dt; this.vy -= (r.grav || 2100) * dt; if (this.alt <= 0) { this.alt = 0; this.fall = this.vy; this.vy = 0; this.ev.push("land"); } }
    // springs: old pose dies out, hits shake the spine
    var w = this.w, o = this.off, ov = this.ov; for (i = 0; i < NC; i++) { ov[i] += (-w * w * o[i] - 2 * w * ov[i]) * dt; o[i] += ov[i] * dt; }
    this.jv += (-420 * this.jolt - 22 * this.jv) * dt; this.jolt += this.jv * dt;
    for (i = 0; i < NC; i++) { this.prev[i] = this.p[i]; this.p[i] = this.raw[i] + o[i]; } this.p[IX.sp] += this.jolt; this.p[IX.nk] -= this.jolt * 1.4;
    for (i = 0; i < 2; i++) { var f = this.feet[i]; f.age += dt; if (this.free) continue; if (f.st) { f.t += dt; var u = cl(f.t / f.d), left = Math.max(0, f.d - f.t); if (u < .9 || f.first) { var lead = c ? (track(c.root, this.t + left) - track(c.root, this.t)) * s * this.face : this.vx * left; f.tx = this.x + lead + f.off; } f.x = mix(f.x0, f.tx, ss(u)); f.y = f.y0 * (1 - ss(u)) + f.h * Math.sin(PI * Math.pow(u, .85)); f.r = f.h > 0 ? mix(.75, -.32, ss(u * 1.25)) * (1 - ss((u - .8) / .2)) * Math.sin(PI * Math.min(1, u + .25)) : 0; if (u >= 1) { f.st = 0; f.y = 0; f.r = 0; f.x = f.tx; if (f.h > 6 * s || s > 1.5) this.ev.push("foot" + i); } } }
    if (c && !this.free && !this.feet[0].st && !this.feet[1].st) for (i = 0; i < 2; i++) { f = this.feet[i]; var far = (f.x - this.x) * this.face / s - this.p[IX.hx]; if (Math.abs(far) > (r.reach || 37)) { this.step(i, this.p[IX.hx] + Math.sign(far) * 24, .13 * r.tempo, 2.5); break; } }
    this.solve();
  },
  gait: function (dt) {
    var r = this.r, v = this.vx, s = Math.abs(v) / r.s, run = ss((s - r.v1) / (r.v2 - r.v1)), T = mix(r.t1, r.t2, run), sf = mix(.44, .6, run), i, f; if (this.free) return;
    if (s > 14) { if (this.loc < 1) { this.loc = 1; var d = this.feet.map(function (f) { return (f.x) * Math.sign(v); }); this.ph = d[0] < d[1] ? 0 : .5; } this.ph += dt / (2 * T);
      for (i = 0; i < 2; i++) { f = this.feet[i]; var p = (this.ph + i * .5) % 1; if (p < sf * .5 && !f.st && f.age > sf * T) { this.step(i, 0, (sf - p) * 2 * T, mix(5, 13, run)); f.off = v * (1 - sf) * T; } }
      // a foot left too far behind steps early instead of being pulled along
      if (!this.feet[0].st && !this.feet[1].st) for (i = 0; i < 2; i++) { f = this.feet[i]; if ((this.x - f.x) * Math.sign(v) > (r.trail || 23) * r.s) { this.ph = Math.ceil(this.ph) + (i ? .5 : 0) + sf * .12; this.step(i, 0, sf * 1.76 * T, mix(5, 13, run)); f.off = v * (1 - sf) * T; break; } } }
    else { this.loc = 0; var a = this, bad = -1, m = 9 * r.s; if (!this.feet[0].st && !this.feet[1].st) { for (i = 0; i < 2; i++) { var e = Math.abs(this.feet[i].x - this.x - this.face * r.home[i] * r.s); if (e > m) { m = e; bad = i; } } if (bad >= 0) this.step(bad, r.home[bad], .24 * r.tempo, 4); } } },
  solve: function () {
    var r = this.r, s = r.s, p = this.p, J = this.J, F = this.face, i, X = function (n) { return p[IX[n]]; };
    var hx = X("hx") * s, hy = (r.hip + X("hy")) * s, sp = X("sp"), a2 = sp + X("ch"), ft = [];
    if (!this.free) { // pelvis comes down if a leg cannot reach
      for (var it = 0; it < 3; it++) for (i = 0; i < 2; i++) { var f = this.feet[i], bx = (f.x - this.x) * F, by = f.y - this.alt, k = f.r, L = (r.th + r.sh) * s * .997, ax, ay, n = 0; do { ax = bx - r.fb * s * Math.cos(k) + r.ank * s * Math.sin(k); ay = by + r.fb * s * Math.sin(k) + r.ank * s * Math.cos(k); if (f.st || Math.hypot(hx - ax, hy - ay) <= L) break; k += .06; } while (n++ < 18); var dx = hx - ax, m = Math.sqrt(Math.max(0, L * L - dx * dx)); if (hy - ay > m) { var lo = (r.hip + X("hy") - (r.sag || 10)) * s, to = Math.max(lo, ay + m); hy = mix(hy, to, f.st ? .3 : 1); if (!f.st && hy - ay > m + .1) { var mx = Math.sqrt(Math.max(1, L * L - (hy - ay) * (hy - ay))), nb = hx - Math.sign(dx) * mx - ax; bx += nb; ax += nb; f.x += nb * F; f.dr = 1; } } ft[i] = [bx, by, k, ax, ay]; } }
    var hip = [hx, hy], wst = [hx + Math.sin(sp) * r.sp * s, hy + Math.cos(sp) * r.sp * s], nek = [wst[0] + Math.sin(a2) * r.ch * s, wst[1] + Math.cos(a2) * r.ch * s], sc = [nek[0] - Math.sin(a2) * r.sd * s, nek[1] - Math.cos(a2) * r.sd * s], hd = a2 * .55 + X("nk") + r.hd0, hed = [nek[0] + Math.sin(hd) * r.nk * s, nek[1] + Math.cos(hd) * r.nk * s];
    if (this.free) for (i = 0; i < 2; i++) { var fx = X(i ? "bx" : "ax") * s, fy = X(i ? "by" : "ay") * s, q = -.5; ft[i] = [hx + fx, hy + fy, .5, hx + fx - r.fb * s * .8, hy + fy + r.ank * s]; }
    var tw = X("tw") * r.shw * s, sN = [sc[0] + tw * Math.cos(a2), sc[1] - tw * Math.sin(a2)], sF = [sc[0] - tw * Math.cos(a2), sc[1] + tw * Math.sin(a2)], wa = X("wa"), wl = X("wl"), dir = [Math.cos(wa), Math.sin(wa)];
    var aN = ik(sN[0], sN[1], sc[0] + X("rx") * s, sc[1] + X("ry") * s, r.ua * s, r.fa * s, -1), grip = [aN[2], aN[3]], two = X("two"), ox = sc[0] + X("ox") * s, oy = sc[1] + X("oy") * s, gg = r.gap * s, aF;
    if (wl > .5 && X("br") === 0) { var Ld = r.wl * s * wl, low = (r.tipy || 1.5) * s - this.alt; if (grip[1] + dir[1] * Ld < low && dir[0] > -.95) { var sn = cl((low - grip[1]) / Ld, -1, 1), cs = Math.sqrt(1 - sn * sn) * (dir[0] < 0 ? -1 : 1); dir = [cs, sn]; wa = Math.atan2(sn, cs); } }
    aF = ik(sF[0], sF[1], mix(ox, grip[0] + dir[0] * gg * wl, two), mix(oy, grip[1] + dir[1] * gg * wl, two), r.ua * s, r.fa * s, -1);
    J.hip = hip; J.wst = wst; J.nek = nek; J.sc = sc; J.hed = hed; J.hd = hd; J.a1 = sp; J.a2 = a2; J.sN = sN; J.sF = sF; J.eN = [aN[0], aN[1]]; J.hN = grip; J.eF = [aF[0], aF[1]]; J.hF = [aF[2], aF[3]]; J.tw = X("tw");
    J.leg = ft.map(function (q, i) { var h = [hip[0] + (i ? 1 : -1) * r.hw * s * .5, hip[1]], k = ik(h[0], h[1], q[3], q[4], r.th * s, r.sh * s, 1); return { h: h, k: [k[0], k[1]], a: [k[2], k[3]], b: [k[2] + q[0] - q[3], k[3] + q[1] - q[4]], r: q[2] }; });
    var bk = r.pom * s; J.pm = [grip[0] - dir[0] * bk * wl, grip[1] - dir[1] * bk * wl]; J.tip = [grip[0] + dir[0] * r.wl * s * wl, grip[1] + dir[1] * r.wl * s * wl - (Math.abs(wl) < 1 && r.dip ? r.dip * s * (1 - wl * wl) : 0)]; J.wa = wa; J.wl = wl; J.oa = X("oa");
    var br = X("br"); if (Math.abs(br) > .001) { var pc = [hx, (r.pc || 35) * s], cb = Math.cos(-br), sb = Math.sin(-br), R = function (v) { var x = v[0] - pc[0], y = v[1] - pc[1]; v[0] = pc[0] + x * cb - y * sb; v[1] = pc[1] + x * sb + y * cb; }; [hip, wst, nek, sc, hed, sN, sF, J.eN, J.hN, J.eF, J.hF, J.pm, J.tip].forEach(R); J.leg.forEach(function (l) { R(l.h); R(l.k); R(l.a); R(l.b); }); J.wa -= br; J.a1 += br; J.a2 += br; J.hd += br; }
    if (this.free) for (i = 0; i < 2; i++) { this.feet[i].x = this.x + F * J.leg[i].b[0]; this.feet[i].y = Math.max(0, J.leg[i].b[1] + this.alt); this.feet[i].st = 0; }
    this.w0 = this.w1; this.w1 = [this.W(J.hN), this.W(J.tip)]; },
  W: function (p) { return [this.x + this.face * p[0], -(this.alt + p[1])]; },
  hitNow: function () { var c = this.clip; if (!c) return null; for (var i = 0; i < c.hit.length; i++) if (this.t >= c.hit[i][0] && this.t <= c.hit[i][1]) return { d: c.hit[i][2], id: this.swing * 10 + i }; return null; },
  hurt: function () { var J = this.J, s = this.r.s, a = this, L = [[this.W(J.hip), this.W(J.nek), this.r.br * s], [this.W(J.nek), this.W([J.hed[0] + Math.sin(J.hd) * this.r.hh * s * .6, J.hed[1] + Math.cos(J.hd) * this.r.hh * s * .6]), this.r.hh * s * .5]]; J.leg.forEach(function (l) { L.push([a.W(l.h), a.W(l.k), a.r.lr * s]); L.push([a.W(l.k), a.W(l.a), a.r.lr * s * .8]); }); return L; }
};
/* does the weapon touch the other figure in this step? the path between two steps is checked too */
function touches(a, b, from, rad) { if (!a.w0) return null; var H = b.hurt(), n = 3; for (var k = 1; k <= n; k++) { var u = k / n, g = [mix(a.w0[0][0], a.w1[0][0], u), mix(a.w0[0][1], a.w1[0][1], u)], t = [mix(a.w0[1][0], a.w1[1][0], u), mix(a.w0[1][1], a.w1[1][1], u)], q = [mix(g[0], t[0], from), mix(g[1], t[1], from)]; for (var i = 0; i < H.length; i++) if (segd(q, t, H[i][0], H[i][1]) < H[i][2] + rad) return [mix(q[0], t[0], .6), Math.min(-2, mix(H[i][0][1], H[i][1][1], .5))]; } return null; }

/* ---------- cloth and strands ---------- */
function Cloth(cols, rows, len, w0, w1, o) { this.m = cols; this.n = rows; this.len = len; this.w0 = w0; this.w1 = w1; this.o = o || {}; this.pt = null; this.seg = len / (rows - 1); }
Cloth.prototype = {
  reset: function (a, b) { this.pt = []; for (var j = 0; j < this.n; j++) for (var i = 0; i < this.m; i++) { var u = i / (this.m - 1), x = mix(a[0], b[0], u), y = mix(a[1], b[1], u) + j * this.seg; this.pt.push({ x: x, y: y, px: x, py: y }); } },
  step: function (a, b, dt, wind, body) { if (!this.pt) this.reset(a, b); var P = this.pt, m = this.m, n = this.n, i, j, p, k = Math.pow(this.o.damp || .975, dt * 120), g = (this.o.g || 1500) * dt * dt; var dir = a[0] < b[0] ? 1 : -1;
    if (Math.hypot(P[0].x - a[0], P[0].y - a[1]) > 220) this.reset(a, b); P = this.pt;
    for (i = 0; i < P.length; i++) { p = P[i]; var vx = (p.x - p.px) * k, vy = (p.y - p.py) * k; p.px = p.x; p.py = p.y; if (i >= m) { p.x += vx + wind(p.x, p.y, (i / m | 0) / n) * dt * dt; p.y += vy + g; } }
    for (i = 0; i < m; i++) { p = P[i]; var u = i / (m - 1); p.x = mix(a[0], b[0], u); p.y = mix(a[1], b[1], u); }
    for (var it = 0; it < 6; it++) { for (j = 1; j < n; j++) for (i = 0; i < m; i++) { var q = P[(j - 1) * m + i]; p = P[j * m + i]; this.pull(q, p, this.seg, j === 1 ? 0 : .5); if (i) { var W = mix(this.w0, this.w1, j / (n - 1)) / (m - 1); this.pull(P[j * m + i - 1], p, W, .5, .7); } }
      if (body) for (i = m; i < P.length; i++) for (j = 0; j < body.length; j++) { var c = body[j]; p = P[i]; if (c[4] && (i % m < c[4][0] || i % m > c[4][1])) continue; var ex = c[1][0] - c[0][0], ey = c[1][1] - c[0][1], t = cl(((p.x - c[0][0]) * ex + (p.y - c[0][1]) * ey) / (ex * ex + ey * ey + .01)), dx = p.x - c[0][0] - ex * t, d = c[2]; if (dx * c[3] < d && Math.abs(p.y - c[0][1] - ey * t) < d * 1.4 && (c[4] === undefined || dx * c[3] > -d * 2.2)) p.x += (c[3] * d - dx) * .5; }
      for (i = m; i < P.length; i++) if (P[i].y > -1.5) { P[i].y = -1.5; P[i].px = mix(P[i].px, P[i].x, .5); } } },
  pull: function (a, b, L, k, s) { var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, f = (d - L) / d * (s || 1); a.x += dx * f * k; a.y += dy * f * k; b.x -= dx * f * (1 - k); b.y -= dy * f * (1 - k); }
};
function Strand(n, len, o) { Cloth.call(this, 1, n, len, 0, 0, o); } Strand.prototype = Object.create(Cloth.prototype); Strand.prototype.reset = function (a) { this.pt = []; for (var j = 0; j < this.n; j++) this.pt.push({ x: a[0], y: a[1] + j * this.seg, px: a[0], py: a[1] + j * this.seg }); };
Strand.prototype.step = function (a, dt, wind) { if (!this.pt || Math.hypot(this.pt[0].x - a[0], this.pt[0].y - a[1]) > 220) this.reset(a); var P = this.pt, k = Math.pow(this.o.damp || .97, dt * 120), g = (this.o.g || 1400) * dt * dt, i; for (i = 1; i < P.length; i++) { var p = P[i], vx = (p.x - p.px) * k, vy = (p.y - p.py) * k; p.px = p.x; p.py = p.y; p.x += vx + wind(p.x, p.y, i / P.length) * dt * dt; p.y += vy + g; } P[0].x = a[0]; P[0].y = a[1]; for (var it = 0; it < 4; it++) for (i = 1; i < P.length; i++) { this.pull(P[i - 1], P[i], this.seg, i === 1 ? 0 : .5); if (P[i].y > -1) P[i].y = -1; } };

/* ---------- drawing: every part is a shape with a lit edge ---------- */
var BLEND = {};
function blendc(a, b, t) { var n = a + b + t; if (BLEND[n]) return BLEND[n]; var h = function (s) { return s[0] === "#" ? [1, 3, 5].map(function (i) { return parseInt(s.substr(i, 2), 16); }) : s.match(/\d+/g).map(Number); }, A = h(a), B = h(b); if (++BLEND.n > 4000) BLEND = { n: 0 }; return BLEND[n] = "rgb(" + [0, 1, 2].map(function (i) { return Math.round(mix(A[i], B[i], t)); }).join(",") + ")"; }
BLEND.n = 0;
function Pen(c) { this.c = c; this.lx = 1; this.ly = 1; this.rim = .3; }
Pen.prototype = {
  curve: function (p) { var c = this.c, n = p.length, i; c.beginPath(); c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (i = 0; i < n; i++) { var q = p[(i + 1) % n]; c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2); } c.closePath(); },
  poly: function (p) { var c = this.c; c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); },
  /* lit shape first, then the darker body of the shape, a little smaller and moved away from the light, in four steps so that the lit edge fades into it */
  two: function (p, lit, dark, k, hard) { var c = this.c, x = 0, y = 0, n = p.length, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; p.forEach(function (q) { x += q[0] / n; y += q[1] / n; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); var r = Math.min(x1 - x0, y1 - y0) / 2, m = (k === undefined ? this.rim : k) * r, S = hard ? this.poly : this.curve; S.call(this, p); c.fillStyle = lit; c.fill(); if (!dark) return; var fx = (x1 - x0) > 0 ? 1 - m / (x1 - x0) * 1 : 1, fy = 1 - m / (y1 - y0 + .01); fx = cl(fx, .4, 1); fy = cl(fy, .4, 1); if (hard) { c.save(); c.clip(); } var mx = -this.lx * m * .55, my = -this.ly * m * .55; for (var i = 0; i < 4; i++) { var g = [.4, .7, 1, 1.3][i], gx = 1 - (1 - fx) * g, gy = 1 - (1 - fy) * g; S.call(this, p.map(function (q) { return [x + (q[0] - x) * gx + mx * g, y + (q[1] - y) * gy + my * g]; })); c.fillStyle = blendc(lit, dark, [.3, .6, .85, 1][i]); c.fill(); } if (hard) c.restore(); },
  /* a limb from a to b. prof: [along, front, back] */
  limb: function (a, b, prof, lit, dark, k) { var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, A = [], B = []; prof.forEach(function (q) { var x = a[0] + dx * q[0], y = a[1] + dy * q[0]; A.push([x + nx * q[1], y + ny * q[1]]); B.unshift([x - nx * q[2], y - ny * q[2]]); }); this.two(A.concat(B), lit, dark, k); },
  at: function (o, ang, pts, s) { var c = Math.cos(ang), q = Math.sin(ang); return pts.map(function (p) { return [o[0] + (p[0] * c - p[1] * q) * s, o[1] + (p[0] * q + p[1] * c) * s]; }); }
};
/* a tube along several points, with its own width behind and in front at every point */
Pen.prototype.tube = function (p, back, front, lit, dark, k) { var n = p.length, A = [], B = []; for (var i = 0; i < n; i++) { var a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; A.push([p[i][0] + nx * back[i], p[i][1] + ny * back[i]]); B.unshift([p[i][0] - nx * front[i], p[i][1] - ny * front[i]]); } this.two(A.concat(B), lit, dark, k); };
Pen.prototype.line = function (p, w, col) { var c = this.c; c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.lineWidth = w; c.strokeStyle = col; c.lineCap = c.lineJoin = "round"; c.stroke(); };
Pen.prototype.dot = function (p, r, col) { var c = this.c; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fillStyle = col; c.fill(); };
/* figure space: x forward, y down, origin on the ground under the figure */
function fig(c, a, fn) { c.save(); c.translate(a.x, -a.alt); c.scale(a.face, 1); fn(); c.restore(); }
function Y(p) { return [p[0], -p[1]]; }
function sheet(P, cloth, a) { return cloth.pt.map(function (q) { return [(q.x - a.x) * a.face, q.y + a.alt]; }); }
function edge(q, cloth) { var m = cloth.m, n = cloth.n, i, o = []; for (i = 0; i < m; i++) o.push(q[i]); for (i = 1; i < n; i++) o.push(q[i * m + m - 1]); for (i = m - 2; i >= 0; i--) o.push(q[(n - 1) * m + i]); for (i = n - 2; i > 0; i--) o.push(q[i * m]); return o; }
/* the joints of a figure, for the switch under the stage */
function joints(c, a, col, r) { fig(c, a, function () { var J = a.J, L = function (p, w) { c.beginPath(); p.forEach(function (q, i) { c[i ? "lineTo" : "moveTo"](q[0], -q[1]); }); c.lineWidth = w; c.strokeStyle = col; c.stroke(); p.forEach(function (q) { c.beginPath(); c.arc(q[0], -q[1], r, 0, 7); c.fillStyle = "#0b0b0b"; c.fill(); c.lineWidth = r * .55; c.strokeStyle = col; c.stroke(); }); }; c.lineCap = "round"; var w = r * .5; J.leg.forEach(function (l) { L([l.h, l.k, l.a, l.b], w); }); L([J.hip, J.wst, J.nek, J.hed], w); L([J.nek, J.sF, J.eF, J.hF], w); L([J.nek, J.sN, J.eN, J.hN], w); L([J.pm, J.tip], w * .7); }); }
function dots(c, cloth, col, r) { c.strokeStyle = c.fillStyle = col; c.lineWidth = r * .4; cloth.pt.forEach(function (p, i) { if (i >= (cloth.m || 1)) { var q = cloth.pt[i - (cloth.m || 1)]; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(p.x, p.y); c.stroke(); } c.beginPath(); c.arc(p.x, p.y, r * .6, 0, 7); c.fill(); }); }

/* ---------- small effects ---------- */
function Parts() { this.a = []; }
Parts.prototype = { add: function (o) { if (this.a.length < 420) this.a.push(o); }, step: function (dt) { for (var i = this.a.length; i--;) { var p = this.a[i]; p.t += dt; if (p.t > p.l) { this.a.splice(i, 1); continue; } p.vx *= Math.pow(p.k || .98, dt * 60); p.vy = p.vy * Math.pow(p.k || .98, dt * 60) + (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > -1 && p.g > 0) { p.y = -1; p.vy *= -.3; p.vx *= .6; } } } };

/* ---------- the fight as a simulation: 120 fixed steps a second, no drawing needed ---------- */
var DT = 1 / 120;
function Game() {}
Game.prototype = {
  base: function (seed) { this.rand = rng(seed || 7); this.time = 0; this.stop = 0; this.slow = 0; this.shake = 0; this.kx = 0; this.parts = new Parts(); this.waves = []; this.result = null; this.old = {}; this.buf = {}; this.inp = {}; this.over = 0; this.cap = null; this.capT = 0; this.seen = {}; this.flash = 0; this.stat = { hit: 0, taken: 0 }; },
  /* a pressed key is remembered for a moment, so a slightly early press still counts */
  keys: function (dt, I) { for (var i = 0, k; i < 7; i++) { k = "lrajkgh"[i]; if (I[k] && !this.old[k]) this.buf[k] = this.bufT || .2; else if (this.buf[k] > 0) this.buf[k] -= dt; this.old[k] = I[k]; } this.inp = I; },
  hit: function (k) { if (this.buf[k] > 0) { this.buf[k] = 0; return true; } return false; },
  tell: function (key, text) { if (this.seen[key]) return; this.seen[key] = 1; this.cap = text; this.capT = 3.2; },
  dust: function (x, n, v, col, s) { for (var i = 0; i < n; i++) this.parts.add({ k: .93, x: x + (this.rand() - .5) * 14, y: -2 - this.rand() * 4, vx: (this.rand() - .5) * v, vy: -this.rand() * v * .35, g: -20, t: 0, l: .5 + this.rand() * .6, s: (s || 7) * (.6 + this.rand()), c: col, d: 1 }); },
  spark: function (x, y, n, v, col, dir) { for (var i = 0; i < n; i++) { var a = (dir || 0) + (this.rand() - .5) * 2.4, w = v * (.3 + this.rand()); this.parts.add({ x: x, y: y, vx: Math.cos(a) * w, vy: Math.sin(a) * w, g: 900, k: .96, t: 0, l: .18 + this.rand() * .35, s: 1.6, c: col, d: 0 }); } },
  step: function (dt, I) {
    this.keys(dt, I); this.shake = Math.max(0, this.shake - dt * 3.2); this.kx *= Math.pow(.86, dt * 120); this.flash = Math.max(0, this.flash - dt * 4); if (this.capT > 0) this.capT -= dt;
    if (this.stop > 0) { this.stop -= dt; this.parts.step(dt * .25); return; }
    if (this.slow > 0) { this.slow -= dt; dt *= .35; }
    this.time += dt; this.tick(dt, I); this.parts.step(dt); if (this.result) this.over += dt; }
};

/* ---------- body parts with volume: calf, knee, heel, elbow ---------- */
function leg(p, l, s, o) { var m = function (a) { return a.map(function (q) { return [q[0], q[1] * s * (o.w || 1), q[2] * s * (o.w || 1)]; }); };
  p.limb(Y(l.h), Y(l.k), m([[-.12, 5, 5], [.05, 7.4, 6.6], [.4, 6.6, 6.4], [.8, 4.4, 5], [1.05, 3.6, 5], [1.12, 2, 3]]), o.lit, o.dark, o.k);
  p.limb(Y(l.k), Y(l.a), m([[-.1, 3, 4.4], [.06, 4.6, 5], [.3, 5.8, 4], [.62, 4, 3.2], [.95, 3, 3], [1.1, 2.4, 2.6]]), o.lit2 || o.lit, o.dark2 || o.dark, o.k);
  var G = o.g === undefined ? 1e9 : o.g + 1; p.two(p.at(Y(l.b), l.r, [[-9.5, .6], [-10.5, -3], [-8.6, -7.5], [-7.6, -11], [-2, -11], [0, -7], [5, -4.6], [10, -3], [11, -.4], [8, .8], [-2, .8]], s * (o.f || 1)).map(function (q) { return [q[0], Math.min(q[1], G)]; }), o.flit || o.lit, o.fdark || o.dark, .25); }
function arm(p, S, E, H, s, o) { var m = function (a) { return a.map(function (q) { return [q[0], q[1] * s * (o.w || 1), q[2] * s * (o.w || 1)]; }); };
  p.limb(Y(S), Y(E), m([[-.22, 3, 3], [0, 5.2, 5], [.35, 4.8, 4.8], [.8, 3.6, 3.8], [1.06, 3.2, 3.2], [1.16, 1.6, 1.6]]), o.lit, o.dark, o.k);
  p.limb(Y(E), Y(H), m([[-.1, 2.6, 2.8], [.1, 4, 3.8], [.4, 3.8, 3.6], [.85, 2.5, 2.5], [1.02, 2.3, 2.3]]), o.lit2 || o.lit, o.dark2 || o.dark, o.k);
  var a = Math.atan2(-(H[1] - E[1]), H[0] - E[0]); p.two(p.at(Y(H), a, [[-3, -2.6], [1, -3.2], [4, -2.4], [4.6, .6], [3, 3], [-1, 3.2], [-3, 2]], s * (o.h || 1)), o.hlit || o.lit, o.hdark || o.dark, .3); }
/* a smear behind a fast weapon, made from where the weapon really was */
function Smear(n) { this.q = []; this.n = n || 9; }
Smear.prototype = { step: function (a, on, from) { if (on && a.w1) { var g = a.w1[0], t = a.w1[1]; this.q.unshift([[mix(g[0], t[0], from), mix(g[1], t[1], from)], t.slice()]); if (this.q.length > this.n) this.q.pop(); } else this.q.splice(-2, 2); },
  /* the path of the blade, rounded between the samples, thinner and lighter with age */
  draw: function (c, col, al) { var q = this.q, n = q.length, i, k, S = 8; if (n < 3) return; var at = function (e, i, u) { var a = q[Math.max(0, i - 1)][e], b = q[i][e], d = q[Math.min(n - 1, i + 1)][e], f = q[Math.min(n - 1, i + 2)][e], g = function (k) { return .5 * (2 * b[k] + (d[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * d[k] - f[k]) * u * u + (3 * b[k] - a[k] - 3 * d[k] + f[k]) * u * u * u); }; return [g(0), g(1)]; }, P = []; for (i = 0; i < n - 1; i++) for (k = 0; k < S; k++) { var u = k / S, z = (i + u) / (n - 1), T = at(1, i, u), I = at(0, i, u), w = .35 + .65 * z; P.push([[mix(I[0], T[0], w * .9), mix(I[1], T[1], w * .9)], T, z]); }
    var m = P.length, K = Math.min(m - 1, 64), sum = 0, wt = []; for (k = 1; k <= K; k++) { wt[k] = Math.pow(1 - k / (K + 1), .6); sum += wt[k]; } c.fillStyle = col; for (k = 1; k <= K; k++) { var e = Math.round(k / K * (m - 1)); c.globalAlpha = al * wt[k] / sum; c.beginPath(); c.moveTo(P[0][0][0], P[0][0][1]); for (i = 0; i <= e; i++) c.lineTo(P[i][1][0], P[i][1][1]); for (i = e; i >= 0; i--) c.lineTo(P[i][0][0], P[i][0][1]); c.fill(); } c.globalAlpha = 1; } };
function drawParts(c, parts, pal, soft) { parts.a.forEach(function (p) { var u = p.t / p.l, k = pal[p.c] || pal.g; if (p.d) { c.globalAlpha = soft * (1 - u) * Math.min(1, u * 6); c.fillStyle = k; c.beginPath(); c.arc(p.x, p.y, p.s * (.5 + u * 1.3), 0, 7); c.fill(); } else { c.globalAlpha = 1 - u * u; c.strokeStyle = k; c.lineWidth = p.s; c.lineCap = "round"; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .02, p.y - p.vy * .02); c.stroke(); } }); c.globalAlpha = 1; }
/* a wide painted picture that repeats sideways and moves slower than the ground */
function strip(c, img, W, par, x) { var w = img.w, o = -((x * par) % w); o -= w; while (o + w < 0) o += w; for (; o < W; o += w) c.drawImage(img, o, 0, w, img.h); }
/* health and balance bars: plain, with a word */
function bar(c, x, y, w, h, v, g, col, gc, back) { c.fillStyle = back; c.fillRect(x, y, w, h); c.fillStyle = gc; c.fillRect(x, y, w * cl(g), h); c.fillStyle = col; c.fillRect(x, y, w * cl(v), h); }
function layer(w, h, D, fn) { var k = document.createElement("canvas"); k.width = Math.max(1, Math.round(w * D)); k.height = Math.max(1, Math.round(h * D)); var c = k.getContext("2d"); c.scale(D, D); fn(c, w, h); k.w = w; k.h = h; return k; }
/* a cape as one hanging line with a width: always a clean silhouette. The hem swings a little later than the middle. */
function capeShape(pt, wb, wf, t) { var n = pt.length, A = [], B = []; for (var i = 0; i < n; i++) { var a = pt[Math.max(0, i - 1)], b = pt[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, u = i / (n - 1), w = Math.sin(t * 3.1 - u * 4) * u * u; A.push([pt[i][0] + nx * (mix(wb[0], wb[1], u) + w * wb[1] * .16), pt[i][1] + ny * (mix(wb[0], wb[1], u) + w * wb[1] * .16)]); B.push([pt[i][0] - nx * (mix(wf[0], wf[1], u) - w * wf[1] * .2), pt[i][1] - ny * (mix(wf[0], wf[1], u) - w * wf[1] * .2)]); } return [A, B]; }
function local(strand, a) { return strand.pt.map(function (q) { return [(q.x - a.x) * a.face, q.y + a.alt]; }); }
/* ---------- the fighter's light set of moves: the fight with the giant uses it as it is ---------- */
var HR = { s: 1, hip: 51, th: 25, sh: 25, ank: 5.5, fb: 5, sp: 14, ch: 19, sd: 3.5, shw: 8, nk: 8, hd0: .04, hh: 14, hw: 5, ua: 17, fa: 16, gap: -7, pom: 8, wl: 60, br: 8, lr: 4.5, home: [14, -15], v1: 130, v2: 260, t1: .4, t2: .27, breath: 2.3, tempo: 1, dip: 10 };
HR.run = P({ hx: 4, hy: -4, sp: .3, ch: .1, nk: -.22, rx: -8, ry: -25, wa: -2.75, ox: 12, oy: -20 });
var HG = P({ hy: -3, sp: .06, ch: .04, tw: .15, rx: 13, ry: -23, wa: -.55, ox: 5, oy: -27 });
function tuck(o) { return Object.assign({ hy: -20, sp: .95, ch: .95, nk: .5, rx: 10, ry: -20, wa: -2.6, ox: 14, oy: -20, ax: 10, ay: -13, bx: 4, by: -17 }, o); }
var HC = {
  a1: clip({ d: .46, can: .3, w: 40, k: [[.1, { hx: -4, hy: -2, sp: -.1, ch: -.06, tw: -.9, rx: -7, ry: 7, wa: 2.55, ox: 14, oy: -12 }, "o"], [.19, { hx: 7, hy: -8, sp: .24, ch: .14, tw: .8, rx: 28, ry: -7, wa: -.05, ox: -8, oy: -20 }, "q"], [.27, { hx: 6, hy: -8, sp: .28, ch: .18, tw: .9, rx: 14, ry: -26, wa: -.95, ox: -10, oy: -22 }, "o"]], root: [[.06, 0], [.2, 26, "s"], [.46, 30]], steps: [[.07, 0, 21, .13, 6], [.24, 1, -14, .16, 3]], hit: [[.13, .22, { d: 7, s: 1 }]] }, HG),
  a2: clip({ d: .46, can: .3, w: 40, k: [[.09, { hx: 2, hy: -9, sp: .2, ch: .14, tw: -.7, rx: -4, ry: -27, wa: -2.35, ox: 12, oy: -18 }, "o"], [.18, { hx: 6, hy: -4, sp: .06, tw: .7, rx: 29, ry: -5, wa: .25, ox: -8, oy: -18 }, "q"], [.27, { hx: 5, hy: 0, sp: -.06, ch: -.08, tw: .9, rx: 12, ry: 17, wa: 1.95, ox: -10, oy: -16 }, "o"]], root: [[.05, 0], [.19, 24, "s"], [.46, 26]], steps: [[.06, 1, 10, .14, 6], [.28, 0, 15, .15, 3]], hit: [[.12, .21, { d: 7, s: 1 }]] }, HG),
  a3: clip({ d: .66, can: .5, w: 40, k: [[.14, { hx: -5, hy: 1, sp: -.16, ch: -.12, tw: -.9, rx: -5, ry: 16, wa: 2.75, two: 1 }, "o"], [.24, { hx: 12, hy: -13, sp: .4, ch: .22, tw: .7, rx: 27, ry: -12, wa: -.3, two: 1 }, "q"], [.36, { hx: 11, hy: -14, sp: .46, ch: .24, tw: .8, rx: 17, ry: -26, wa: -.95, two: 1 }, "o"]], root: [[.09, 0], [.25, 30, "s"], [.66, 36]], steps: [[.1, 0, 24, .14, 9], [.21, 1, -19, .17, 3]], hit: [[.17, .27, { d: 10, s: 2 }]] }, HG),
  charge: clip({ d: 2, hold: 1, can: 0, w: 18, k: [[.2, { hx: -9, hy: -13, sp: .16, ch: .1, nk: -.12, tw: -1, rx: -14, ry: -18, wa: -2.95, two: 1 }], [2, { hx: -10, hy: -15, sp: .2 }]], steps: [[.02, 1, -24, .15, 4]] }, HG),
  heavy: clip({ d: .84, can: .66, w: 45, k: [[0, { hx: -9, hy: -13, sp: .16, ch: .1, nk: -.12, tw: -1, rx: -14, ry: -18, wa: 3.33, two: 1 }], [.09, { hx: 0, hy: 2, sp: -.12, ch: -.1, tw: -.6, rx: 0, ry: 20, wa: 2.1, two: 1 }], [.17, { hx: 13, hy: -14, sp: .44, ch: .26, tw: .7, rx: 28, ry: -10, wa: -.25, two: 1 }, "l"], [.26, { hx: 13, hy: -18, sp: .55, ch: .3, tw: .8, rx: 20, ry: -27, wa: -.72, two: 1 }, "o"], [.56, { hx: 12, hy: -17, sp: .52, ch: .28, tw: .8, rx: 20, ry: -27, wa: -.7, two: 1 }]], root: [[.02, 0], [.19, 44, "s"], [.84, 50]], steps: [[.02, 0, 25, .15, 12], [.08, 1, -20, .16, 6]], hit: [[.09, .22, { d: 26, s: 36, big: 1 }]] }, HG),
  fall: clip({ d: .5, hold: 1, can: 0, free: 1, air: 1, w: 18, k: [[0, { hy: 0, sp: .12, ch: .06, rx: -10, ry: -8, wa: 2.9, ox: 16, oy: -6, ax: 10, ay: -38, bx: -10, by: -30 }], [.5, { ax: 8, ay: -44, bx: -6, by: -42, sp: .06, ox: 18, oy: 2 }]] }, HG),
  air: clip({ d: .8, can: 9, free: 1, air: 1, w: 40, hold: 1, k: [[.1, { hy: 2, sp: -.2, ch: -.2, tw: -.8, rx: -4, ry: 22, wa: 2.75, two: 1, ax: 12, ay: -32, bx: -12, by: -34 }, "o"], [.2, { rx: 0, ry: 22, wa: 2.6, sp: -.16 }], [.3, { sp: .42, ch: .3, tw: .7, rx: 27, ry: -12, wa: -.45, two: 1, ax: 14, ay: -36, bx: -14, by: -38 }, "q"], [.8, { rx: 22, ry: -22, wa: -.65 }]], hit: [[.2, .8, { d: 12, s: 16, big: 1 }]] }, HG),
  airland: clip({ d: .62, can: .5, w: 40, k: [[0, { hx: 9, hy: -21, sp: .62, ch: .34, tw: .8, rx: 21, ry: -27, wa: -.7, two: 1 }], [.2, { hx: 9, hy: -22, sp: .6 }]], steps: [[0, 0, 24, .06, 0], [0, 1, -20, .06, 0]] }, HG),
  land: clip({ d: .2, can: .03, w: 34, k: [[0, { hx: 2, hy: -15, sp: .32, ch: .14, rx: 10, ry: -22, wa: -.9, ox: 8, oy: -22 }]], steps: [[0, 0, 13, .05, 0], [0, 1, -13, .05, 0]] }, HG),
  roll: clip({ d: .54, can: .46, free: 1, w: 34, inv: [.02, .4], k: [[0, Object.assign(tuck(), { hy: -16, sp: .6, ch: .5 })], [.1, tuck({ br: 1, hy: -15 }), "s"], [.24, tuck({ br: 3.3, hy: -12 }), "l"], [.38, tuck({ br: 5.6, hy: -30 }), "l"], [.48, { hy: -19, sp: .45, ch: .25, nk: 0, br: 2 * PI, rx: 8, ry: -24, wa: -2.2, ox: 10, oy: -24, ax: 14, ay: -30, bx: -12, by: -29 }, "o"], [.54, { hy: -10, sp: .25, ax: 14, ay: -40, bx: -13, by: -40, br: 2 * PI, wa: -1.6 }]], root: [[0, 0], [.42, 172, "s"], [.54, 184]] }, HG),
  hurt: clip({ d: .5, can: .38, w: 40, k: [[0, { hx: -8, hy: -7, sp: -.34, ch: -.24, nk: .3, tw: -.5, rx: 6, ry: -14, wa: -1.2, ox: 14, oy: -8 }], [.16, { hx: -6, hy: -9, sp: -.2, ch: -.1 }]], root: [[0, 0], [.26, -46, "o"]], steps: [[0, 1, -22, .14, 5], [.12, 0, 9, .16, 4]] }, HG),
  dead: clip({ d: 1.2, hold: 1, can: 99, w: 22, k: [[.16, { hx: -4, hy: -12, sp: -.3, ch: -.2, nk: -.2, rx: 8, ry: -20, wa: -1.3, ox: 10, oy: -22 }], [.5, { hx: -2, hy: -29, sp: .5, ch: .3, nk: .5, rx: 12, ry: -26, wa: -.7, ox: 8, oy: -28 }], [.72, { hy: -30, sp: .55, ch: .34 }], [1.05, { hx: 14, hy: -37, sp: 1.32, ch: .12, nk: -.1, rx: 18, ry: -9, wa: -.05, ox: 22, oy: -9 }, "q"], [1.2, { hx: 14, hy: -39, sp: 1.42, ch: .08 }]], steps: [[.05, 1, -16, .2, 3], [.3, 0, 4, .16, 2], [.6, 1, -34, .4, 1], [.7, 0, -26, .35, 1]] }, HG)
};
/* how those moves follow each other. A fight that uses this brings its own aim() and near(). */
var STEPS = {
  hero: function (dt, I) {
    var h = this.h, a = h.a, c = a.clip, dir = (I.r ? 1 : 0) - (I.l ? 1 : 0); h.inv -= dt; if (h.st === "dead") return; if (h.st === "dead0") return;
    if (h.st === "free") { a.vx += cl(dir * 285 - a.vx, -2300 * dt, 2300 * dt); if (dir && dir !== a.face) a.turn(dir); if (!dir && Math.abs(a.vx) < 8) a.vx = 0; this.choose(dir, I); }
    else if (h.st === "air") { a.vx += cl(dir * 285 - a.vx, -900 * dt, 900 * dt); a.x += a.vx * dt; if (a.cn === "fall") { if (dir && dir !== a.face) a.turn(dir); if (this.hit("a")) { this.aim(); a.play("air"); } } }
    else if (h.st === "charge") { h.ch += dt; if (!I.a || h.ch > .8) { this.aim(); a.play("heavy"); h.st = "act"; h.full = h.ch > .42; } else if (this.hit("k")) this.roll(dir); }
    else if (h.st === "act") { a.vx = 0; if (a.t >= c.can) this.choose(dir, I); if (h.st === "act" && a.done) { h.st = "free"; a.rest(); } }
    if (h.st === "free" && h.press !== undefined && I.a) { h.press += dt; } },
  roll: function (dir) { var h = this.h, a = h.a; if (dir && dir !== a.face) a.turn(dir); a.play("roll"); a.rs = 1; h.st = "act"; h.combo = 0; },
  choose: function (dir, I) {
    var h = this.h, a = h.a;
    if (this.hit("k")) return this.roll(dir);
    if (this.hit("j")) { a.play("fall"); a.vy = 660; a.lift(); a.vx = dir * 285; h.st = "air"; this.dust(a.x, 5, 90, "g", 5); return; }
    // a short press is a quick cut, holding the key winds up the heavy strike
    if (h.wait > 0) { h.wait += DT; if (!I.a) { h.wait = 0; this.cut(); } else if (h.wait > .17) { h.wait = 0; this.aim(); a.vx = 0; a.play("charge"); h.st = "charge"; h.ch = .1; } return; }
    if (this.hit("a")) { if (I.a) h.wait = .001; else this.cut(); return; } },
  cut: function () { var h = this.h, a = h.a, n = a.cn; this.aim(); a.vx = 0; h.combo = h.st === "act" && (n === "a1" || n === "a2") ? (n === "a1" ? 2 : 3) : 1; a.play("a" + h.combo); a.rs = this.near() ? .25 : 1; h.st = "act"; }
};
/* ---------- a picture between two steps ----------
   The rules run at 120 steps a second, a screen at 60, 75, 144. So the state before the last step is kept, and the picture shows a mix of the two:
   nothing stutters, whatever the screen does. The rules never see it: every value is put back after the drawing. */
function movers(G) { var L = [G.cam].concat(G.waves, G.falls || [], G.parts.a), k; if (G.hat) L.push(G.hat); for (k in G) if (G[k] instanceof Cloth && G[k].pt) L.push.apply(L, G[k].pt); return L; }
/* the fighter's own cloth: the scarf end and the lines of the skirt */
function hung(a) { var S = a.tail ? [a.tail] : [], k; for (k in a.rib) S.push(a.rib[k]); return S; }
function keep(G) { var L = movers(G); L.forEach(function (q) { q.x0 = q.x; q.y0 = q.y; }); G.cam.w0 = G.cam.w; hung(G.h.a).forEach(function (s) { s.old = s.out; }); G.kept = { A: [G.h.a, G.f.a].map(function (a) { return { x: a.x, alt: a.alt, face: a.face, J: Object.assign({}, a.J) }; }) }; }
function between(G, u, draw) { var K = G.kept; if (!K || u >= 1) return draw(); var back = [], A = [G.h.a, G.f.a], turned = A[0].face !== K.A[0].face, set = function (o, k, v) { back.push([o, k, o[k]]); o[k] = v; }, m2 = function (a, b) { return [mix(a[0], b[0], u), mix(a[1], b[1], u)]; }, ang = function (a, b) { var d = b - a; return a + Math.atan2(Math.sin(d), Math.cos(d)) * u; };
  /* the cloth of the fighter makes new points in every step, so the old ones are found by their place in the line */
  hung(G.h.a).forEach(function (s) { if (s.out && s.old && s.old.length === s.out.length) set(s, "out", turned ? s.out : s.out.map(function (q, i) { return { x: mix(s.old[i].x, q.x, u), y: mix(s.old[i].y, q.y, u) }; })); });
  movers(G).forEach(function (q) { if (q.x0 === undefined) return; var x = q.x, y = q.y; if (Math.abs(x - q.x0) + Math.abs(y - q.y0 || 0) > 60) return; set(q, "x", mix(q.x0, x, u)); if (y !== undefined && q.y0 !== undefined) set(q, "y", mix(q.y0, y, u)); }); if (G.cam.w0) set(G.cam, "w", mix(G.cam.w0, G.cam.w, u));
  A.forEach(function (a, i) { var o = K.A[i], P = o.J, J = a.J, N = {}, k; if (o.face !== a.face || Math.abs(o.x - a.x) > 60) return; set(a, "x", mix(o.x, a.x, u)); set(a, "alt", mix(o.alt, a.alt, u)); for (k in J) { if (k === "leg") N.leg = J.leg.map(function (l, n) { var p = P.leg[n]; return { h: m2(p.h, l.h), k: m2(p.k, l.k), a: m2(p.a, l.a), b: m2(p.b, l.b), r: ang(p.r, l.r) }; }); else if (typeof J[k] === "number") N[k] = k === "wl" || k === "oa" || k === "tw" ? mix(P[k], J[k], u) : ang(P[k], J[k]); else N[k] = m2(P[k], J[k]); } if (Math.abs(P.wl - J.wl) > .5) { N.tip = J.tip; N.pm = J.pm; N.wl = J.wl; N.wa = J.wa; } set(a, "J", N); });
  try { draw(); } finally { for (var i = back.length; i--;) back[i][0][back[i][1]] = back[i][2]; } }
/* ---------- the stage on the page: one canvas, one set of listeners, three fights that take turns ---------- */
var MODES = {}, WARN = "#e2a876", UI = "'Mona Sans', 'Segoe UI', sans-serif", INKC = "#e3e5de", SOFTC = "#aab4b3", ACC = "#9dc3ba";
function caption(c, t, W, H) { var m = W < 700; c.font = "500 " + (m ? 17 : 20) + "px " + UI; c.textAlign = "center"; c.textBaseline = "alphabetic"; var mw = W - (m ? 44 : 80), L = [], l = ""; t.split(" ").forEach(function (w) { var q = l ? l + " " + w : w; if (c.measureText(q).width > mw - 24) { L.push(l); l = w; } else l = q; }); L.push(l); var lh = m ? 23 : 28, bw = 0; L.forEach(function (q) { bw = Math.max(bw, c.measureText(q).width); }); var y = H - 18 - L.length * lh - 6; c.fillStyle = "rgba(16,21,23,.84)"; c.fillRect(W / 2 - bw / 2 - 14, y - 4, bw + 28, L.length * lh + 14); c.fillStyle = INKC; L.forEach(function (q, i) { c.fillText(q, W / 2, y + lh * (i + .8)); }); }
/* two quiet columns: you on the left, the other one on the right. bars: [value, old value, height, colour, word] */
function hud(c, W, L, R) { var m = W < 700, p = m ? 14 : 28, w = m ? (W - 44) / 2 : Math.min(360, W * .34), g = c.createLinearGradient(0, 0, 0, 104); g.addColorStop(0, "rgba(15,20,22,.8)"); g.addColorStop(1, "rgba(15,20,22,0)"); c.fillStyle = g; c.fillRect(0, 0, W, 104); c.textBaseline = "alphabetic";
  [L, R].forEach(function (S, k) { var x = k ? W - p - w : p, y = m ? 26 : 32; c.font = "600 " + (m ? 16 : 18) + "px " + UI; c.fillStyle = INKC; c.textAlign = k ? "right" : "left"; c.fillText(m && S.short || S.n, k ? W - p : p, y); y += 9; S.bars.forEach(function (b) { c.save(); if (k) { c.translate(2 * x + w, 0); c.scale(-1, 1); } bar(c, x, y, w, b[2], b[0], b[1], b[3], "#6d797b", "rgba(12,16,18,.75)"); c.restore(); y += b[2] + 4; }); if (S.note) { c.font = "400 16px " + UI; c.fillStyle = SOFTC; c.fillText(S.note, k ? W - p : p, y + 14); } }); }
function Stage(root) {
  var $ = function (q) { return root.querySelector(q); }, cv = $("canvas.game"), cx = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)"), o = null, G = null, tries = {}, playing = false, paused = false, seen = true, raf = 0, last = 0, acc = 0, W = 0, H = 0, D = 1, down = {}, touch = {}, mouse = {}, tap = {}, frames = [], bones = false;
  var leave = $(".leave"), say = $(".say"), card = $(".card"), sw = $(".bones"), pads = [].slice.call(root.querySelectorAll("[data-k]"));
  function fresh(seed) { G = o.make(seed || (Date.now() % 99991), tries[o.name] || 0); G.still = still.matches; G.playing = true; for (var n = 0; n < 90; n++) G.look(DT); api.state = G; }
  function size() { if (!playing) return; var b = cv.getBoundingClientRect(); if (!b.width) return; W = b.width; H = b.height; D = Math.min(window.devicePixelRatio || 1, W > 900 ? 1.5 : 2); cv.width = Math.round(W * D); cv.height = Math.round(H * D); paint(); }
  function paint(u) { if (!G) return; cx.setTransform(D, 0, 0, D, 0, 0); between(G, u >= 0 ? u : 1, function () { o.draw(cx, G, W, H, { playing: true, paused: paused, bones: bones, calm: still.matches }); }); }
  function input() { var I = {}; for (var k in o.keys) I[k] = false; [down, touch, mouse].forEach(function (m) { for (var n in m) if (m[n]) I[m[n]] = true; }); for (var n in tap) I[n] = true; return I; }
  function loop(t) { raf = 0; if (!playing || !seen || document.hidden || paused) return; var d = Math.min(.05, (t - last) / 1000 || 0); last = t; acc += d; var t0 = performance.now(); while (acc >= DT) { acc -= DT; if (acc < DT) keep(G); G.step(DT, input()); tap = {}; } paint(acc / DT); frames.push([d * 1000, performance.now() - t0]); if (frames.length > 1200) frames.shift(); if (G.result && G.over > (G.result === "win" ? 2.6 : 1.5) && card.hidden) end(); raf = requestAnimationFrame(loop); }
  function run() { if (!raf && playing && seen && !document.hidden && !paused) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function clear() { tap = {}; down = {}; touch = {}; mouse = {}; pads.forEach(function (b) { b.classList.remove("on"); }); }
  function show(h, p, b) { $(".ct").textContent = h; $(".cp").textContent = p; $(".again").textContent = b; card.hidden = false; }
  function focus() { cv.focus({ preventScroll: true }); }
  /* start a mode. The one before is dropped completely: its state, its painted backdrop, its keys. */
  function start(name) { if (o && o.name !== name) { if (o.drop) o.drop(); } o = MODES[name]; o.name = name; root.dataset.mode = name; fresh(); playing = true; paused = false; acc = 0; frames.length = 0; clear(); card.hidden = true; cv.hidden = false; root.classList.add("playing"); leave.hidden = sw.hidden = false; say.textContent = o.text.start; cv.setAttribute("aria-label", o.text.label); size(); focus(); see(); run(); if (api.began) api.began(name); }
  /* bring the stage and its touch buttons into view, only when a part of them is outside */
  function see() { var b = $(".play").getBoundingClientRect(), hh = innerHeight, top = parseFloat(getComputedStyle(root).scrollMarginTop) || 0; if (b.top < top || b.bottom > hh) window.scrollTo({ top: Math.max(0, scrollY + b.top - Math.max(4 + top, (hh - b.height) / 2)), behavior: "instant" }); }
  /* leave the fight. Safe at any time. The instructions go with it (data-mode), so the page gets shorter: the stage stays where it was on the screen, if it was on it */
  function quit() { if (!playing) return; var box = $(".play"), b = box.getBoundingClientRect(), on = b.bottom > 0 && b.top < innerHeight; playing = false; paused = false; clear(); if (raf) cancelAnimationFrame(raf); raf = 0; if (o.drop) o.drop(); G = api.state = null; card.hidden = true; root.classList.remove("playing"); root.removeAttribute("data-mode"); leave.hidden = sw.hidden = true; say.textContent = ""; var was = o.name; o = null; if (api.left) api.left(was); if (on) { var d = box.getBoundingClientRect().top - b.top; if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: "instant" }); } }
  function end() { var w = G.result === "win"; if (!w) tries[o.name] = Math.min(4, (tries[o.name] || 0) + 1); show(w ? o.text.win : "You fell.", w ? "You won." : "The next try starts with a little more health.", w ? "Fight again" : "Try again"); say.textContent = w ? o.text.win : "You fell."; }
  function pause() { if (!playing || paused || G.result) { if (playing && G.result) clear(); return; } paused = true; clear(); show("Paused", "Nothing moves until you go on.", "Continue"); say.textContent = "Paused"; paint(); }
  function resume() { paused = false; acc = 0; card.hidden = true; say.textContent = o.text.start; focus(); run(); if (api.began) api.began(o.name); }
  function again() { if (paused) resume(); else start(o.name); }
  leave.addEventListener("click", quit); $(".again").addEventListener("click", again); $(".out").addEventListener("click", quit);
  sw.addEventListener("click", function () { bones = !bones; sw.setAttribute("aria-pressed", bones); paint(); if (playing && card.hidden) focus(); });
  function which(e) { for (var k in o.keys) if (o.keys[k].indexOf(e.code) >= 0) return k; return null; }
  /* keys are taken only while a mode runs and nothing else on the page has focus */
  addEventListener("keydown", function (e) { if (!playing || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === "Escape") { e.preventDefault(); quit(); return; } var f = document.activeElement; if (f && f !== document.body && f !== cv) return; if (!card.hidden) { if (e.code === "Enter" && !e.repeat) { e.preventDefault(); again(); } else if (which(e)) e.preventDefault(); return; } var k = which(e); if (k) { e.preventDefault(); if (!e.repeat) tap[k] = 1; down[e.code] = k; } });
  addEventListener("keyup", function (e) { if (down[e.code]) down[e.code] = null; });
  cv.addEventListener("pointerdown", function (e) { if (!playing || e.pointerType !== "mouse" || !card.hidden) return; var k = o.mouse[e.button]; if (k) { mouse[e.button] = k; tap[k] = 1; e.preventDefault(); focus(); } });
  addEventListener("pointerup", function () { mouse = {}; }); cv.addEventListener("contextmenu", function (e) { if (playing) e.preventDefault(); });
  pads.forEach(function (b) { var k = b.getAttribute("data-k"); b.addEventListener("pointerdown", function (e) { if (!playing) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} touch[e.pointerId] = k; tap[k] = 1; b.classList.add("on"); }); ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { b.addEventListener(n, function (e) { touch[e.pointerId] = null; b.classList.remove("on"); }); }); b.addEventListener("contextmenu", function (e) { e.preventDefault(); }); });
  addEventListener("resize", function () { if (playing) see(); });
  addEventListener("blur", function () { clear(); pause(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) pause(); else run(); });
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (!seen) pause(); else run(); }, { threshold: .12 }).observe($(".view"));
  if ("ResizeObserver" in window) new ResizeObserver(size).observe($(".view")); else addEventListener("resize", size);
  if (still.addEventListener) still.addEventListener("change", function () { if (G) G.still = still.matches; });
  if (document.fonts) document.fonts.ready.then(function () { paint(); });
  /* for the page: pause() may be called at any time; left(mode) and began(mode) are called when a fight is left, and when one starts or goes on */
  var api = { state: null, frames: frames, start: start, quit: quit, pause: pause, began: null, left: null, draw: paint, step: function (s, I) { for (var n = Math.round(s / DT); n-- > 0;) G.step(DT, Object.assign(input(), I || {})); paint(); return G; }, get mode() { return o && o.name; }, get playing() { return playing; }, get paused() { return paused; }, hold: function (v) { paused = v; if (!v) run(); } };
  return api;
}
window.PLAY = Stage(document.getElementById("play"));
