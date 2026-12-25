/*
 * The figure, as an ID map, with cloth that moves.
 * A swordsman, built by the code below; nothing is loaded. The body is made of smooth curves
 * through a few hand placed points, with averaged normals, so the light runs over it without
 * steps. The scarf end, the two skirt layers and the front panel are a small cloth simulation:
 * points with lengths between them, moved by the turning of the figure, kept outside of the
 * body and in their order. It settles before the first picture and sleeps when it is calm.
 * The first pass draws the light and stores for every pixel which part and which piece it
 * belongs to. The second pass gives every part its color, the way an ID map drives a character
 * material, and draws even dark lines where two pieces meet. The canvas has one pixel for
 * every pixel of the screen. Dragging, the arrow keys or a short first turn rotate it. It
 * draws only when something changes. Without WebGL 2 the picture in the page stays.
 */
(function () {
  var stage = document.querySelector("[data-stage]");
  if (!stage) return;
  var PARTS = ["head", "body", "hands", "cloth", "sword", "ground"];
  var root = getComputedStyle(document.documentElement);
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var view = stage.querySelector(".view3"), img = view.querySelector("img"), hint = stage.querySelector(".hint");
  var links = PARTS.map(function (p) { return document.querySelector("a[data-part=" + p + "]"); });
  var lit = PARTS.map(function () { return 1; }), aim = lit.slice();
  var redraw = function () {};

  /* The picked part stays lit, the others go grey. */
  var current = null;
  function focusPart(p) {
    if (p === current) return;
    current = p;
    links.forEach(function (a) {
      if (a.dataset.part === p) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    aim = PARTS.map(function (q) { return !p || p === q ? 1 : 0; });
    redraw();
  }
  /* a part is picked on the figure or in the list, and put back by picking it again */
  links.forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); focusPart(current === a.dataset.part ? null : a.dataset.part); });
  });

  /* ---------- materials: a color and the part of the list it belongs to ---------- */
  function rgb(name) {
    var h = root.getPropertyValue("--id-" + name).trim();
    return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; });
  }
  function mix(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
  var LOOK = [], PART_OF = [];
  function material(part, color) { LOOK.push(color); PART_OF.push(PARTS.indexOf(part)); return LOOK.length - 1; }
  var skinC = rgb("head"), steelC = rgb("sword");
  var SKIN = material("head", skinC),
    WRAP = material("head", mix(skinC, [0.93, 0.87, 0.81], 0.55)),
    BEARD = material("head", mix(skinC, [0.1, 0.105, 0.11], 0.84)),
    LID = material("head", mix(skinC, [0.2, 0.13, 0.05], 0.5)),
    BLUE = material("body", rgb("body")),
    RED = material("hands", rgb("hands")),
    GREEN = material("cloth", rgb("cloth")),
    STEEL = material("sword", steelC),
    HILT = material("sword", steelC.map(function (v) { return v * 0.76; })),
    STONE = material("ground", rgb("ground")),
    ARROW = material("ground", mix(rgb("ground"), [0.93, 0.95, 0.92], 0.72));

  /* ---------- small tools ---------- */
  var PITCH = 0.123, UNIT = 480, LEAN = Math.sin(PITCH), COS = Math.cos(PITCH), TWO = Math.PI * 2;
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  /* Points are written on the front sheet: x and y as they are seen from the front (y down,
     the floor under the figure is 930), z towards the viewer. Inside the model y goes up from
     the floor and x and z start at the turning axis; 480 are one unit of the picture. */
  function at(x, y, z) { return [x - 525, ((930 - y) + z * LEAN) / COS, z]; }
  function sheetY(p) { return 930 - p[1] * COS + p[2] * LEAN; }
  /* a turned space inside the figure: heights are given for its middle */
  function space(cx, cz, yaw, tilt, drop) {
    var c = Math.cos(yaw), s = Math.sin(yaw);
    return function (x, y, z) { return [cx + x * c + z * s - 525, (930 - y - drop - x * tilt + cz * LEAN) / COS, cz - x * s + z * c]; };
  }
  /* A smooth line through points (centripetal Catmull-Rom): it passes through every point and
     does not swing out between them. n steps from one point to the next; ring = closed;
     hard = numbers of points where it may have a corner. All further values of a point follow. */
  function curve(p, n, ring, hard) {
    var m = p.length, out = [], last = ring ? m : m - 1;
    function away(a, b) { return a.map(function (v, i) { return 2 * v - b[i]; }); }
    function gap(a, b) { return Math.max(1e-3, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))); }
    function corner(i) { return hard && hard.indexOf(i) >= 0; }
    for (var i = 0; i < last; i++) {
      var p1 = p[i], p2 = p[(i + 1) % m];
      var p0 = (ring || i) && !corner(i) ? p[(i + m - 1) % m] : away(p1, p2);
      var p3 = (ring || i + 2 < m) && !corner((i + 1) % m) ? p[(i + 2) % m] : away(p2, p1);
      var t1 = gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3);
      for (var k = 0; k < n; k++) {
        var t = lerp(t1, t2, k / n), row = [];
        for (var d = 0; d < p1.length; d++) {
          var a = (p0[d] * (t1 - t) + p1[d] * t) / t1, b = (p1[d] * (t2 - t) + p2[d] * (t - t1)) / (t2 - t1), c = (p2[d] * (t3 - t) + p3[d] * (t - t2)) / (t3 - t2);
          a = (a * (t2 - t) + b * t) / t2;
          b = (b * (t3 - t) + c * (t - t1)) / (t3 - t1);
          row.push((a * (t2 - t) + b * (t - t1)) / (t2 - t1));
        }
        out.push(row);
      }
    }
    if (!ring) out.push(p[m - 1].slice());
    return out;
  }
  function turned(rows) { return rows[0].map(function (_, c) { return rows.map(function (r) { return r[c]; }); }); }
  /* rows of points -> many more rows and columns; closed = every row is a ring, loop = the rows close too */
  function weave(rows, u, v, o) {
    o = o || {};
    return turned(turned(rows.map(function (r) { return curve(r, u, o.closed, o.hc); })).map(function (c) { return curve(c, v, o.loop, o.hr); }));
  }

  /* ---------- building the solid parts ---------- */
  var place3 = [], tags = [], piece = 0, tris = [];
  /* a point: x, y, z, own shade, and the place of a soft line or of the beard (see the shader) */
  function tri(a, b, c, mat, melt) { tris.push([a, b, c, mat, melt || 0]); }
  function flat(p, mat) { for (var i = 1; i < p.length - 1; i++) tri(p[0], p[i], p[i + 1], mat); }
  /* a surface looks away from its own middle */
  function outward(from) {
    var m = [0, 0, 0], n = 0, sum = 0, i, t;
    for (i = from; i < tris.length; i++) for (var k = 0; k < 3; k++) { m = add(m, tris[i][k], 1); n++; }
    m = m.map(function (v) { return v / n; });
    for (i = from; i < tris.length; i++) { t = tris[i]; sum += dot(sub(t[0], m), cross(sub(t[1], t[0]), sub(t[2], t[0]))); }
    if (sum < 0) for (i = from; i < tris.length; i++) { t = tris[i]; var b = t[1]; t[1] = t[2]; t[2] = b; }
  }
  /* o: mat, closed, loop, caps ("a", "b", "ab"), keep(row, column), melt(row) */
  function surface(F, o) {
    var from = tris.length, nr = F.length, nc = F[0].length;
    for (var r = 0; r < (o.loop ? nr : nr - 1); r++) for (var c = 0; c < (o.closed ? nc : nc - 1); c++) {
      if (o.keep && !o.keep(r, c)) continue;
      var q = (r + 1) % nr, d = (c + 1) % nc, m = o.melt ? o.melt(r) : 0, a = F[r][c], b = F[r][d], e = F[q][d], f = F[q][c];
      if (Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]) < Math.hypot(b[0] - f[0], b[1] - f[1], b[2] - f[2])) { tri(a, b, e, o.mat, m); tri(a, e, f, o.mat, m); }
      else { tri(a, b, f, o.mat, m); tri(b, e, f, o.mat, m); }
    }
    if (o.caps && o.caps.indexOf("a") >= 0) flat(F[0], o.mat);
    if (o.caps && o.caps.indexOf("b") >= 0) flat(F[nr - 1].slice().reverse(), o.mat);
    outward(from);
  }
  function key(p) { return Math.round(p[0] * 40 + 32768) + 65536 * (Math.round(p[1] * 40 + 32768) + 65536 * Math.round(p[2] * 40 + 32768)); }
  function facing(t) { return cross(sub(t[1], t[0]), sub(t[2], t[0])); }
  /* Rounds the corners of open borders (arm holes, neck): border points move towards their
     neighbours on the border, the points next to them follow. */
  function soften(rounds) {
    var all = new Map(), edges = new Map(), list = [];
    function one(p) { var k = key(p), v = all.get(k); if (!v) { all.set(k, v = { p: p, near: new Set(), rim: [], deep: 9 }); list.push(v); } return v; }
    var faces = tris.map(function (t) { return [one(t[0]), one(t[1]), one(t[2])]; });
    list.forEach(function (v, i) { v.i = i; });
    faces.forEach(function (f, n) {
      for (var i = 0; i < 3; i++) {
        var a = f[i], b = f[(i + 1) % 3], k = Math.min(a.i, b.i) * 65536 + Math.max(a.i, b.i);
        tris[n][i] = a.p;
        a.near.add(b); b.near.add(a);
        edges.set(k, edges.has(k) ? null : [a, b]);
      }
    });
    edges.forEach(function (e) { if (e) { e[0].rim.push(e[1]); e[1].rim.push(e[0]); e[0].deep = e[1].deep = 0; } });
    for (var d = 0; d < 4; d++) list.forEach(function (v) { if (v.deep === d) v.near.forEach(function (o) { o.deep = Math.min(o.deep, d + 1); }); });
    list = list.filter(function (v) { return v.deep < 5; });
    while (rounds--) {
      list.forEach(function (v) { var m = [0, 0, 0], n = 0; (v.deep ? v.near : v.rim).forEach(function (o) { m[0] += o.p[0]; m[1] += o.p[1]; m[2] += o.p[2]; n++; }); v.to = m.map(function (x, i) { return v.p[i] + (x / n - v.p[i]) * 0.5; }); });
      list.forEach(function (v) { v.p[0] = v.to[0]; v.p[1] = v.to[1]; v.p[2] = v.to[2]; });
    }
  }
  /* a thin shell gets a back side and a rim */
  function shell(thick) {
    var sum = new Map(), edges = new Map(), out = tris.slice();
    out.forEach(function (t) {
      var n = facing(t);
      for (var i = 0; i < 3; i++) {
        var k = key(t[i]), s = sum.get(k) || sum.set(k, [0, 0, 0]).get(k), k2 = key(t[(i + 1) % 3]);
        s[0] += n[0]; s[1] += n[1]; s[2] += n[2];
        edges.set(k + "|" + k2, [t[i], t[(i + 1) % 3], t[3], k2 + "|" + k]);
      }
    });
    function back(p, shade) { var q = add(p, norm(sum.get(key(p))), -thick); q.push(shade); return q; }
    function dim(p, shade) { return [p[0], p[1], p[2], shade]; }
    out.forEach(function (t) { tri(back(t[0], 0.76), back(t[2], 0.76), back(t[1], 0.76), t[3]); });
    edges.forEach(function (e) {
      if (edges.has(e[3])) return;
      var a = dim(e[0], 0.95), b = dim(e[1], 0.95), c = back(e[1], 0.95), d = back(e[0], 0.95);
      tri(b, a, d, e[2]); tri(b, d, c, e[2]);
    });
  }
  /* Everything collected so far becomes one piece: a dark line goes round it. The light of a
     corner is the mean of the faces that meet there, except over an edge sharper than crease.
     shade: darker places, where another part lies close by. */
  function done(crease, body, shade) {
    var near = new Map(), limit = Math.cos((crease || 38) * Math.PI / 180);
    piece++;
    tris.forEach(function (t) {
      var n = facing(t);
      t.area = n; t.dir = norm(n);
      t.keys = [key(t[0]), key(t[1]), key(t[2])];
      t.keys.forEach(function (k) { var l = near.get(k); if (l) l.push(t); else near.set(k, [t]); });
    });
    tris.forEach(function (t) {
      if (!t.area[0] && !t.area[1] && !t.area[2]) return;
      if (body) body.push(t);
      for (var i = 0; i < 3; i++) {
        var p = t[i], n = [0, 0, 0];
        near.get(t.keys[i]).forEach(function (o) { if (dot(o.dir, t.dir) > limit) { n[0] += o.area[0]; n[1] += o.area[1]; n[2] += o.area[2]; } });
        n = norm(n);
        place3.push(p[0] / UNIT, p[1] / UNIT, p[2] / UNIT, n[0], n[1], n[2]);
        tags.push(t[3], piece, (p[3] === undefined ? 1 : p[3]) * (shade ? shade(p) : 1), t[4], p[4] === undefined ? (t[3] === SKIN ? -99 : 99) : p[4], p[5] === undefined ? 99 : p[5]);
      }
    });
    tris = [];
  }
  /* rings along a path of [x, y, z, side radius, front radius]; from/to = angles of an open strip */
  function tube(path, n, steps, from, to, hard) {
    var p = curve(path.map(function (q) { return at(q[0], q[1], q[2]).concat(q[3], q[4] || q[3]); }), steps || 5, false, hard);
    return p.map(function (c, i) {
      var t = norm(sub(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)]));
      var s = norm(cross(t, [0, 0, 1])), u = cross(s, t), row = [];
      var open = from !== undefined;
      for (var k = 0; k < (open ? n + 1 : n); k++) {
        var a = (open ? lerp(from, to, k / n) : 360 * k / n) * Math.PI / 180;
        row.push(add(add(c, s, Math.sin(a) * c[3]), u, Math.cos(a) * c[4]));
      }
      return row;
    });
  }
  /* o: n sides, steps, round = ends that are domes ("a", "b", "ab") */
  function limb(mat, path, o) {
    o = o || {};
    var F = tube(path, o.n || 20, o.steps, undefined, undefined, o.hard), round = o.round || "";
    if (o.shade) F.forEach(function (r) { r.forEach(function (p) { p.push(o.shade(p)); }); });
    function dome(ring, inner) {
      var m = ring.reduce(function (s, p) { return add(s, p, 1 / ring.length); }, [0, 0, 0]), t = norm(sub(m, inner.reduce(function (s, p) { return add(s, p, 1 / inner.length); }, [0, 0, 0])));
      var r = Math.hypot.apply(null, sub(ring[0], m)) * (o.dome || 0.7);
      return [22, 45, 66, 84].map(function (g) { g *= Math.PI / 180; return ring.map(function (p) { return add(add(m, sub(p, m), Math.cos(g)), t, r * Math.sin(g)); }); });
    }
    var a = round.indexOf("a") >= 0 ? dome(F[0], F[1]).reverse() : [], b = round.indexOf("b") >= 0 ? dome(F[F.length - 1], F[F.length - 2]) : [];
    surface(a.concat(F, b), { mat: mat, closed: true, caps: "ab" });
  }
  /* half a row written once, the other half mirrored; loops start and end at the middle */
  function loop(half) { return half.concat(half.slice(1, -1).reverse().map(function (p) { return [-p[0]].concat(p.slice(1)); })); }
  function place(space, row) { return row.map(function (p) { return space(p[0], p[1], p[2]).concat(p.slice(3)); }); }
  function box(p, mat) {
    p = p.map(function (q) { return at(q[0], q[1], q[2]); });
    var m = p.reduce(function (s, q) { return add(s, q, 1 / 8); }, [0, 0, 0]);
    [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach(function (f) {
      f = f.map(function (i) { return p[i]; });
      var n = cross(sub(f[2], f[0]), sub(f[3], f[1]));
      flat(dot(n, sub(f[0], m)) < 0 ? f.reverse() : f, mat);
    });
    done(20);
  }

  var chest = space(526, -35, -0.22, 0.05, 2.5), hips = space(520, -35, -0.22, -0.03, 0), headAt = space(515, -30, 0.17, 0, 3);
  /* the paths of the two legs and of the left arm: the cloth keeps off them too */
  var LEGS = [
    [[495, 462, -36, 25, 27], [489, 505, -29, 31, 34], [482, 560, -20, 31, 34], [468, 650, -8, 24, 27], [457, 690, -20, 22, 25], [437, 730, -42, 25, 26], [432, 770, -52, 23, 24], [431, 800, -58, 16, 16]],
    [[555, 462, -34, 25, 27], [561, 505, -24, 31, 34], [570, 560, -12, 31, 34], [582, 650, 2, 25, 27], [588, 690, -6, 24, 26], [594, 735, -20, 26, 27], [597, 770, -28, 24, 25], [598, 800, -34, 16, 16]]
  ];
  var LEFT = [[588, 238, -24, 20, 20], [602, 246, -24, 28, 27], [619, 266, -27, 27, 26], [638, 293, -33, 22.5, 23], [663, 332, -46, 20, 21], [683, 361, -54, 21, 21], [690, 384, -48, 18, 19], [692, 410, -28, 15, 15]];
  /* the lower half of that arm with bracer and hand, as the cloth meets it */
  var LEFT_LOW = [[676, 354, -52, 24, 25], [689, 380, -46, 31, 32], [692, 425, -20, 28, 29], [695, 470, 4, 21, 22], [697, 500, 18, 20, 22], [704, 550, 26, 15, 24]];
  /* boots: [x, z, turn, length of the foot, lean]; rings spanned by a heel point and an instep point */
  var BOOTS = [[424, -74, -0.86, 0.8, 0.035, 0.16], [600, -38, 0.1, 0.9, -0.02, 0.09]];
  function bootRing(b, q, n) {
    var c = Math.cos(b[2]), s = Math.sin(b[2]), row = [];
    for (var k = 0; k < n; k++) {
      var a = (k + 0.5) / n * TWO, t = Math.cos(a), f = lerp(q[0], q[2], (1 - t) / 2) * (q[3] < 55 ? b[3] : 1), h = Math.max(0, lerp(q[1], q[3], (1 - t) / 2)), w = Math.sin(a) * q[4];
      row.push([b[0] + f * s + w * c + h * b[4] - 525, h, b[1] + f * c - w * s + h * b[5]]);
    }
    return row;
  }

  /* the work is cut into small pieces (yield), so that the page stays smooth while it loads */
  function* build() {
    var torso = [], i, k, r;
    function ringOf(space, n, y, a, b) { var row = []; for (var k = 0; k < n; k++) { var g = k / n * TWO; row.push(space(Math.sin(g) * a, y, Math.cos(g) * b)); } return row; }

    /* --- blue: shirt, sleeves, legs --- */
    surface(weave([[216, 18, 16], [222, 44, 24], [238, 62, 34], [264, 68, 44], [300, 76, 50], [326, 76, 45], [345, 68, 42], [385, 54, 40], [415, 46, 34], [440, 34, 24], [470, 24, 16]].map(function (r) { return ringOf(chest, 36, r[0], r[1], r[2]); }), 1, 4, { closed: true }), { mat: BLUE, closed: true, caps: "ab" });
    done(0, torso); yield;
    limb(BLUE, [[462, 232, -56, 20, 22], [446, 239, -57, 26, 26], [430, 259, -60, 25.5, 25], [414, 289, -67, 21.5, 22], [394, 322, -76, 19.5, 20], [384, 345, -80, 20, 20], [370, 362, -70, 18, 18], [348, 380, -52, 15, 15]], { n: 24, round: "a" });
    done(); yield;
    limb(BLUE, LEFT, { n: 24, round: "a" });
    limb(BLUE, [[594, 256, -32, 16, 22], [598, 288, -32, 15, 21], [592, 322, -32, 10, 16]], { round: "ab" });
    done(); yield;
    for (i = 0; i < 2; i++) { limb(BLUE, LEGS[i], { n: 24, shade: function (p) { return 1 - 0.3 * ease(195, 290, p[1]); } }); done(); yield; }

    /* --- red: cuirass, belt, bracers, gloves, boots --- */
    /* the cuirass, from the middle of the front (0) round the side (4) to the middle of the back (8);
       the points over the arm holes and at the neck only lead the curves, nothing is built there */
    var low = [
      [[0, 360, 49], [36, 364, 46], [54, 370, 37], [64, 380, 12], [66, 382, -10], [60, 376, -30], [44, 368, -42], [28, 366, -46], [0, 364, -48]],
      [[0, 327, 60], [37, 330, 56], [57, 334, 44], [72, 334, 15], [76, 330, -10], [68, 328, -34], [48, 328, -50], [28, 328, -55], [0, 328, -56]],
      [[0, 318, 63], [38, 321, 59], [59, 325, 46], [77, 316, 15], [82, 312, -10], [74, 312, -36], [50, 318, -53], [30, 318, -58], [0, 318, -60]],
      [[0, 291, 65], [38, 290, 61], [58, 288, 48], [69, 290, 22], [80, 290, -9], [69, 288, -40], [50, 288, -54], [32, 288, -59], [0, 288, -61]],
      [[0, 257, 51], [38, 244, 44], [54, 240, 37], [66, 248, 20], [78, 254, -10], [66, 250, -38], [53, 238, -46], [36, 231, -45], [0, 235, -50]],
      [[0, 232, 40], [45, 225, 28], [59, 223, 22], [70, 230, 8], [84, 230, -12], [71, 230, -30], [59, 220, -29], [46, 218, -29], [0, 214, -34]],
      [[30, 209, 4], [49, 209, 2], [63, 210, -2], [79, 214, -10], [95, 220, -16]]
    ];
    var U = 4, V = 5;
    surface(weave(low.slice(0, 6).map(function (h) { return place(chest, loop(h)); }), U, V, { closed: true }), {
      mat: RED, closed: true,
      keep: function (r, c) { c = Math.min(c, 16 * U - 1 - c); return r < 4 * V && (r < 2 * V || c < 3 * U || c >= 5 * U); }
    });
    [1, -1].forEach(function (s) {
      var rows = [[3, 0], [4, 0], [5, 0], [6, 0], [5, 1], [4, 1], [3, 1]].map(function (q) {
        return [0, 1, 2, 3, 4].map(function (c) { var p = low[q[0]][q[1] ? 8 - c : c]; return chest(p[0] * s, p[1], p[2]); });
      });
      surface(weave(rows, U, V), { mat: RED, keep: function (r, c) { return r >= V && r < 5 * V && c >= U && c < 3 * U; } });
    });
    soften(14);
    yield;
    shell(6);
    yield;
    done(34, torso, function (p) { return 0.76 + 0.24 * ease(-4, 26, sheetY(p) - 241 - (p[2] + 36) * 0.16); }); yield;
    surface(weave([
      [[0, 345, 46], [36, 345, 43], [54, 350, 34], [62, 355, 11], [62, 355, -12], [56, 352, -30], [42, 350, -40], [26, 350, -44], [0, 350, -46]],
      [[0, 392, 45], [34, 392, 42], [50, 392, 33], [59, 392, 11], [59, 392, -12], [54, 392, -30], [40, 392, -40], [26, 392, -43], [0, 392, -45]],
      [[0, 424, 49], [35, 422, 46], [52, 420, 36], [63, 416, 12], [63, 414, -12], [57, 414, -32], [42, 416, -44], [26, 416, -48], [0, 416, -50]],
      [[0, 447, 62], [36, 438, 58], [55, 435, 46], [69, 428, 14], [69, 428, -14], [62, 432, -36], [45, 438, -49], [27, 442, -54], [0, 446, -57]]
    ].map(function (h) { return place(chest, loop(h)); }), 5, 6, { closed: true }), { mat: RED, closed: true });
    shell(5);
    done(0, torso, function (p) { return 0.74 + 0.26 * ease(362, 392, sheetY(p)); }); yield;

    /* bracers: sleeve of leather, raised plate on the outer side */
    limb(RED, [[364, 362, -64, 25, 26], [328, 397, -42, 21.5, 22], [297, 428, -22, 15, 15]], { n: 24, steps: 7 }); done(); yield;
    surface(tube([[366, 357, -66, 27, 29], [330, 391, -44, 24.5, 25.5], [300, 420, -25, 19, 19]], 18, 7, 10, 175), { mat: RED }); shell(5); done(); yield;
    limb(RED, [[689, 380, -46, 25, 25], [692, 425, -20, 22, 22], [695, 470, 4, 16, 16]], { n: 24, steps: 7 }); done(); yield;
    surface(tube([[690, 380, -47, 28, 29], [692, 425, -21, 25, 26], [695, 471, 4, 19, 20]], 20, 7, -150, 32), { mat: RED }); shell(5); done(); yield;
    /* the hand on the grip */
    limb(RED, [[308, 420, -26, 15, 14], [296, 430, -18, 19, 17], [281, 437, -10, 21, 23], [266, 437, -8, 19, 22], [259, 438, -8, 11, 13]], { round: "b" });
    limb(RED, [[303, 418, -10, 9, 8], [289, 420, 8, 8, 8], [275, 427, 13, 6, 6]], { n: 14, round: "ab" });
    done(); yield;
    /* the open hand */
    limb(RED, [[696, 464, 0, 13, 12], [697, 482, 10, 11, 17], [700, 504, 18, 9, 18]], { round: "b" });
    [[697, 503, 33, 701, 522, 43, 703, 540, 44], [701, 505, 24, 706, 526, 31, 708, 546, 29], [703, 505, 14, 709, 525, 18, 712, 543, 14], [704, 502, 5, 710, 518, 4, 713, 533, -1]].forEach(function (f) {
      limb(RED, [[f[0], f[1], f[2], 6.2], [f[3], f[4], f[5], 5.6], [f[6], f[7], f[8], 3.6]], { n: 14, steps: 4, round: "ab", dome: 1 });
    });
    limb(RED, [[692, 474, 14, 8], [681, 494, 30, 6.4], [672, 509, 36, 4.4]], { n: 14, steps: 4, round: "ab", dome: 1 });
    done(); yield;
    for (var b of BOOTS) {
      surface(weave([[-31, 166, 31, 166, 30], [-31, 134, 30, 134, 29], [-23, 74, 22, 72, 21], [-23, 60, 23, 62, 21], [-25, 56, 27, 60, 23], [-29, 28, 42, 48, 23], [-31, 0, 66, 38, 24], [4, -8, 88, 31, 26], [60, -8, 106, 25, 26], [98, -5, 118, 21, 22], [111, -2, 124, 15, 15], [118, 0, 127, 11, 9], [122, 3, 127, 8, 3]].map(function (q) { return bootRing(b, q, 28); }), 1, 3, { closed: true }), { mat: RED, closed: true, caps: "ab" });
      done(0, null, function (p) { return 1 - 0.24 * ease(116, 136, p[1]); });
      surface([[-36, 174, 36, 174, 36], [-35, 155, 35, 155, 35], [-34, 136, 34, 136, 34], [-28, 136, 28, 136, 28]].map(function (q) { return bootRing(b, q, 40); }), { mat: RED, closed: true, caps: "ab" });
      done();
      yield;
    }

    /* --- head: neck, face, beard, ears, turban --- */
    limb(SKIN, [[517, 226, -36, 20, 20], [516, 200, -34, 19, 20], [516, 178, -34, 20, 21]]); done(0, torso, function () { return 0.86; }); yield;
    var faceRows = [
      [[0, 118, 36], [7, 118, 36], [14, 118, 34], [25, 119, 28], [34, 120, 14], [38, 120, -4], [32, 120, -30], [0, 120, -42]],
      [[0, 127, 42], [6, 129, 42], [14, 128, 41], [25, 129, 34], [36, 130, 16], [39, 131, -4], [32, 134, -30], [0, 134, -42]],
      [[0, 135, 43], [5, 136, 37], [14, 135, 34], [25, 136, 30], [37, 138, 11], [39, 139, -4], [32, 142, -30], [0, 142, -42]],
      [[0, 146, 49], [5, 146, 41], [14, 146, 39], [25, 148, 33], [38, 151, 6], [39, 146, -4], [32, 152, -30], [0, 152, -42]],
      [[0, 156, 55], [7, 157, 44], [15, 159, 40], [26, 160, 32], [36.5, 162, 9], [38, 159, -5], [31, 161, -30], [0, 161, -40]],
      [[0, 159, 45], [8, 160, 44], [15, 164, 39], [24.5, 167, 32.5], [34.5, 170, 11], [37, 168, -6], [30, 169, -28], [0, 169, -38]],
      [[0, 167, 46], [8, 167, 44], [14, 169, 40], [22.5, 174, 31.5], [32, 177, 12.5], [35, 175, -8], [28, 177, -26], [0, 177, -36]],
      [[0, 178, 43], [8, 183, 41], [14, 181, 38], [20, 183, 30.5], [28.5, 182, 13.5], [32, 182, -8], [24, 184, -24], [0, 184, -34]],
      [[0, 197, 40], [8, 196, 38], [14, 194, 32], [19, 192, 24], [24, 190, 11], [28, 187, -8], [22, 187, -22], [0, 187, -30]],
      [[0, 198, 14], [6, 198, 13], [11, 197, 11], [15, 196, 8], [18, 195, 4], [20, 190, -8], [18, 188, -20], [0, 188, -28]]
    ];
    /* the beard: jaw, moustache and goatee as shapes on the front sheet; the shader draws their
       border as one smooth line. The value is the distance to the border, above 0 is hair. */
    var jaw = curve([[0, 183, 0], [9, 184.5, 0], [15, 183, 0], [21, 179.5, 0], [27, 175, 0], [33, 168, 0], [60, 150, 0]], 8);
    function hair(x, y, z) {
      x = Math.abs(x);
      var i = 1;
      while (i < jaw.length - 1 && jaw[i][0] < x) i++;
      var under = (y - lerp(jaw[i - 1][1], jaw[i][1], clamp((x - jaw[i - 1][0]) / (jaw[i][0] - jaw[i - 1][0] || 1), 0, 1))) * 0.8;
      function egg(cy, rx, ry) { return (1 - Math.pow(Math.pow(x / rx, 2.6) + Math.pow(Math.abs(y - cy) / ry, 2.6), 1 / 2.6)) * Math.min(rx, ry); }
      var mouth = Math.min(egg(178, 16.5, 17), -egg(176, 9.5, 6.6), (y - 162.4 - 0.022 * x * x) * 0.9);
      return clamp(Math.max(under, mouth, 7 + 13 * ease(146, 174, y) - z), -6, 6);
    }
    var skull = weave(faceRows.map(loop), 6, 6, { closed: true }).map(function (row) {
      return row.map(function (p) { return headAt(p[0], p[1], p[2]).concat(1, hair(p[0], p[1], p[2]), 99); });
    });
    yield;
    surface(skull, { mat: SKIN, closed: true, caps: "ab" });
    [1, -1].forEach(function (s) {
      /* eyelid */
      surface(weave([[[6.5, 140.4, 39.8], [14, 136, 38.8], [22.5, 140.6, 35.4]], [[6.5, 141, 39.8], [14, 139.4, 38.4], [22.5, 141.2, 35.4]]].map(function (r) { return place(headAt, r.map(function (p) { return [p[0] * s, p[1] - 5, p[2] - 1]; })); }), 6, 1), { mat: LID });
    });
    done(); yield;
    /* the right ear; the left one is under the cloth */
    surface(weave([[134, 40, 2, 44, -14], [143, 42, 2, 46, -16], [151, 42, 2, 45, -13], [158, 41, 1, 43, -8], [163, 39, 0, 40, -5]].map(function (q) {
      return place(headAt, [[-34, q[0], q[2]], [-q[1], q[0], q[2]], [-q[3], q[0], q[4]], [-34, q[0], q[4]]]);
    }), 4, 4, { closed: true }), { mat: SKIN, closed: true, caps: "ab" });
    done(); yield;
    function wrap(R, y0, slope, over, h, seed) {
      var ring = [[-15, -12], [-4, -12], [2, -5], [2, 5], [-3, 13], [-16, 13]], rows = curve(ring.map(function (q) { return [q[0], q[1], 0]; }), 5, true).map(function (q, i) {
        var row = [];
        for (var k = 0; k < 64; k++) {
          var a = k / 64 * TWO, pull = i > 4 && i < 21 ? 0.9 * Math.sin(i * 1.14 + 1.6 * Math.sin(a + seed)) * Math.sin((i - 4) / 17 * Math.PI) : 0;
          var r = R + q[0] + pull + over * Math.cos(a), x = Math.sin(a) * r;
          row.push(headAt(x, y0 + slope * x + q[1] * h - 9 * Math.cos(a), Math.cos(a) * r * 1.05));
        }
        return row;
      });
      surface(rows, { mat: WRAP, closed: true, loop: true });
      done();
    }
    wrap(53, 110, 0.19, -2, 1.05, 0.4); yield;
    wrap(54, 111, -0.24, 2.5, 1.12, 2.1); yield;
    surface(weave([[102, 46], [91, 41], [81, 32], [74, 18], [71.5, 5]].map(function (q) { return ringOf(headAt, 48, q[0] - 2, q[1], q[1] * 1.05); }), 1, 5, { closed: true }), { mat: WRAP, closed: true, caps: "b" });
    done(); yield;

    /* --- scarf: the ring round the neck and the end from the turban --- */
    var profile = [ /* front, side, back: distance from the neck and height, from the inside out */
      [21, 213, 21, 190, 22, 182], [38, 213, 35, 187, 34, 178], [50, 222, 43, 194, 42, 184], [51, 226, 44, 198, 43, 188], [59, 232, 51, 207, 50, 200], [62, 241, 56, 221, 54, 218], [57, 250, 55, 237, 53, 236], [42, 250, 42, 243, 41, 243], [24, 226, 22, 210, 24, 206]
    ];
    var ringN = 72, collar = profile.map(function (q, n) {
      var row = [];
      for (var k = 0; k < ringN; k++) {
        var a = k / ringN * TWO, c = Math.cos(a), t = Math.pow(Math.abs(c), 1.4), j = c > 0 ? 0 : 4;
        row.push([lerp(q[2], q[j], t) + [0, 0, 0, 5.5, 3, 0, 0, 0, 0][n] * smooth(a), lerp(q[3], q[j + 1], t), a]);
      }
      return row;
    });
    /* on the side where the strip and the scarf end come in, the rolls of the ring are flatter */
    function smooth(a) { return Math.pow(Math.max(0, Math.sin(a + 0.25)), 1.6); }
    collar = turned(turned(collar).map(function (col, k) {
      var a = k / ringN * TWO;
      return curve(col, 6, true).map(function (q, i) {
        /* folds that run round the neck and climb a little */
        var out = ease(3, 12, i) * (1 - ease(36, 46, i)), fold = 2.3 * (1 - smooth(a)) * out * Math.sin(i * 0.62 + 1.3 * Math.sin(a - 0.7) + 0.6 * Math.sin(2 * a + 1));
        var r = q[0] + fold, s = Math.sin(a), c = Math.cos(a);
        return at(515 + s * r, q[1] + 2.5 + c * r * LEAN - 0.5 * fold, -36 + c * r);
      });
    }));
    yield;
    surface(collar, { mat: WRAP, closed: true, loop: true });
    done(60, torso); yield;
    var ringPiece = piece;
    /* from the turban past the ear, into the ring: rows of left edge, right edge, and how far it
       goes back into what lies under it, so that no edge ends in the air */
    var band = [
      [[553, 130, -34], [565, 130, -46], [-6, 0, -4]], [[554, 150, -28], [566, 150, -46], [-8, 0, -6]], [[554, 172, -16], [569, 172, -42], [-10, 2, -12]],
      [[548, 184, -10], [565, 186, -30], [-6, 4, -14]], [[544, 194, -14], [555, 196, -27], [-4, 4, -10]], [[541, 205, -17], [550, 207, -26], [-3, 4, -8]],
      [[539, 218, -19], [547, 220, -26], [-2, 4, -6]]
    ].map(function (q, i, all) {
      var l = q[0], r = q[1], d = q[2], a = at(l[0], l[1] + 2.5, l[2]), b = at(r[0], r[1] + 2.5, r[2]), row = [];
      var up = all[Math.max(0, i - 1)][0], dn = all[Math.min(all.length - 1, i + 1)][0];
      var n = norm(cross(sub(b, a), sub(at(dn[0], dn[1], dn[2]), at(up[0], up[1], up[2]))));
      for (var k = 0; k <= 6; k++) row.push(add([0, 1, 2].map(function (j) { return lerp(a[j], b[j], k / 6); }), n, [0, 3.2, 1.6, 2.4, 1, 3, 0][k] * [1, 1, 0.9, 0.45, 0.1, 0, 0][i]));
      row.push(at(r[0] + d[0], r[1] + 2.5 + d[1], r[2] + d[2]), at(l[0] + d[0], l[1] + 2.5 + d[1], l[2] + d[2]));
      return row;
    });
    surface(weave(band, 4, 6, { closed: true, hc: [0, 6, 7, 8] }), { mat: WRAP, closed: true, caps: "ab"});
    done(); yield;

    /* --- sword --- */
    limb(HILT, [[269, 482, -8, 9, 7], [272, 455, -8, 9, 7], [277, 425, -8, 9, 8], [279, 400, -8, 9, 8], [277, 385, -8, 9.5, 8], [270, 376, -8, 10, 9], [263, 379, -8, 8, 7]], { n: 18, round: "b" });
    limb(HILT, [[230, 455, -8, 4, 4], [228, 461, -8, 5, 5], [237, 465, -8, 5, 5], [252, 468, -8, 6.5, 6], [268, 470, -8, 9, 9], [286, 473, -8, 6.5, 6], [301, 478, -8, 5, 5], [311, 482, -8, 5, 5], [310, 489, -8, 4, 4]], { n: 16, round: "ab" });
    done(); yield;
    surface(weave([[254, 480, 280], [247, 530, 274], [240, 580, 268], [235, 625, 263], [232, 665, 259], [231, 705, 258], [233, 748, 260], [239, 792, 264], [249, 834, 270], [264, 874, 277], [278, 900, 284], [289, 917, 291]].map(function (q) {
      var m = lerp(q[0], q[2], 0.42), t = 5.6 * (q[2] - q[0]) / 26;
      function side(k) { return [at(lerp(m, q[0], 0.55), q[1], -8 + k * t * 0.52), at(m, q[1], -8 + k * t), at(lerp(m, q[2], 0.55), q[1], -8 + k * t * 0.52)]; }
      return [at(q[0], q[1], -8)].concat(side(1), [at(q[2], q[1], -8)], side(-1).reverse());
    }), 3, 5, { closed: true, hc: [0, 2, 4, 6] }), { mat: STEEL, closed: true, caps: "ab" });
    done(12); yield;

    /* --- the base and its broken blocks --- */
    function disc(r, h) { var row = []; for (var k = 0; k < 144; k++) { var a = k / 144 * TWO; row.push([Math.sin(a) * r, h, Math.cos(a) * r]); } return row; }
    surface([disc(293, 0), disc(293, -32)], { mat: STONE, closed: true, caps: "ab" });
    done(); yield;
    var ground = piece;
    box([[690, 861, 20], [792, 874, -20], [784, 927, -20], [680, 932, 20], [672, 848, -110], [774, 860, -150], [766, 911, -150], [658, 916, -110]], STONE);
    box([[715, 929, 114], [753, 918, 90], [755, 941, 90], [716, 944, 114], [690, 921, 65], [726, 910, 41], [728, 935, 41], [688, 938, 65]], STONE);
    box([[456, 852, -155], [492, 860, -220], [490, 903, -220], [447, 911, -155], [389, 847, -220], [432, 842, -262], [428, 898, -262], [385, 903, -220]], STONE);

    /* the turning arrow on the rim: it stays in front while the figure turns */
    var turning = place3.length / 6, last = piece;
    function rim(a, h) { a *= Math.PI / 180; return [Math.sin(a) * 294, h, Math.cos(a) * 294]; }
    piece = ground - 1;
    for (i = -28; i < 28; i += 2) flat([rim(i, -13.5), rim(i, -18.5), rim(i + 2, -18.5), rim(i + 2, -13.5)], ARROW);
    flat([rim(28, -5), rim(28, -27), rim(37, -16)], ARROW);
    flat([rim(-28, -5), rim(-37, -16), rim(-28, -27)], ARROW);
    done(); yield;
    piece = last;
    return { shape: new Float32Array(place3), tags: new Float32Array(tags), figure: turning, count: place3.length / 6, torso: torso, ring: ringPiece };
  }

  /* ---------- the cloth: skirt, front panel and scarf end ----------
   * Each piece is a net of points that keep their distances (position based dynamics, 120 steps
   * a second). The body is still in this space: when the figure turns, the points stay behind and
   * the net pulls them along. They rest on the body, on the legs, and one layer on the other. */
  var STEP = 1 / 120, AXIS = [-3, -35];
  function* makeCloth(torso) {
    var sheets = [], total = 0;
    function sheet(name, rows, o) {
      var s = Object.assign({ name: name, nr: rows.length, nc: rows[0].length, first: total, rows: rows }, o);
      total += s.nr * s.nc;
      sheets.push(s);
      return s;
    }
    /* --- the resting shapes --- */
    function fold(a) { return Math.sin(9 * a + 1.1 * Math.sin(2 * a + 0.5) + 0.7 * Math.sin(3 * a)) + 0.35 * Math.sin(14 * a + 2); }
    function skirt(o) {
      var rows = [];
      for (var r = 0; r < o.nr; r++) {
        var v = r / (o.nr - 1), row = [], edge = o.open * Math.pow(v, o.bend) * Math.PI / 180;
        for (var c = 0; c < o.nc; c++) {
          var s = c / (o.nc - 1), a = edge + s * (TWO - 2 * edge), cs = Math.max(0, Math.cos(a)) / 0.88, front = Math.min(1, cs * cs), rear = Math.max(0, -Math.cos(a));
          var end = o.side + (o.front - o.side) * front + (o.rear - o.side) * rear, g = v + 0.1 * Math.sin(Math.PI * v);
          var f = o.folds * Math.pow(v, 1.2) * (0.6 + 0.4 * ease(0, 0.07, Math.min(s, 1 - s))) * fold(a);
          row.push(hips(Math.sin(a) * (lerp(o.waist, o.a, g) + f) + 7 * (1 - v), lerp(425, end, v), Math.cos(a) * (lerp(o.waist - 15, o.b, g) + f)));
        }
        rows.push(row);
      }
      return rows;
    }
    var panelRows = curve([[425, 0, 0, 10, 425, 30], [500, 0, 0, 17, 502, 50], [590, 0, 0, 22, 596, 74], [648, 0, 0, 23.5, 668, 87]], 3).map(function (q, r) {
      var row = [];
      for (var c = 0; c < 9; c++) { var s = c / 4 - 1, a = q[3] * s * Math.PI / 180; row.push(hips(Math.sin(a) * lerp(52, 108, r / 9), lerp(q[4], q[0], Math.abs(s)), Math.cos(a) * q[5])); }
      return row;
    });
    var panel = sheet("panel", panelRows, { stiff: [15, 6], hem: 0.93, raise: 0, half: 2, held: 2 });
    var inner = sheet("inner", skirt({ nr: 13, nc: 49, open: 25, bend: 0.5, waist: 50, a: 144, b: 112, side: 720, front: 734, rear: 738, folds: 10 }), { stiff: [15, 5.5], hem: 0.94, raise: 2.5, border: 15, half: 2.2, held: 2 });
    var outer = sheet("outer", skirt({ nr: 10, nc: 49, open: 32, bend: 0.85, waist: 58, a: 133, b: 104, side: 641, front: 652, rear: 640, folds: 9 }), { stiff: [16, 6.5], hem: 0.925, raise: 2.5, border: 15, half: 2.2, held: 2 });

    /* --- what the cloth rests on --- */
    /* the trunk with cuirass, belt and scarf ring: for every direction and height the distance of
       the outermost point from the middle */
    var DIRS = 96, LOW = 480, RISE = 5, HIGH = 60, trunk = new Float64Array(DIRS * HIGH);
    torso.forEach(function (t) {
      for (var i = 0; i <= 4; i++) for (var j = 0; j <= 4 - i; j++) {
        var k = 4 - i - j, x = (t[0][0] * i + t[1][0] * j + t[2][0] * k) / 4 - AXIS[0], y = (t[0][1] * i + t[1][1] * j + t[2][1] * k) / 4, z = (t[0][2] * i + t[1][2] * j + t[2][2] * k) / 4 - AXIS[1];
        var h = Math.floor((y - LOW) / RISE), d = Math.floor((Math.atan2(x, z) / TWO + 1) * DIRS) % DIRS;
        if (h >= 0 && h < HIGH) trunk[h * DIRS + d] = Math.max(trunk[h * DIRS + d], Math.hypot(x, z));
      }
    });
    trunk = trunk.map(function (v, i) { var d = i % DIRS, h = i - d; return Math.max(v, trunk[h + (d + 1) % DIRS], trunk[h + (d + DIRS - 1) % DIRS]); });
    function trunkAt(a, y) {
      var h = clamp((y - LOW) / RISE - 0.5, 0, HIGH - 1.001), d = (a / TWO + 1) * DIRS - 0.5, h0 = Math.floor(h), d0 = Math.floor(d);
      h -= h0; d -= d0;
      var e = d0 % DIRS, f = (d0 + 1) % DIRS, g = h0 * DIRS;
      return (trunk[g + e] * (1 - d) + trunk[g + f] * d) * (1 - h) + (trunk[g + DIRS + e] * (1 - d) + trunk[g + DIRS + f] * d) * h;
    }
    yield;
    /* legs with boots and the left arm: for every height a middle and two radii */
    function post(path, boot) {
      var line = curve(path.map(function (q) { return at(q[0], q[1], q[2]).concat(q[3], q[4]); }), 10), top = Math.max(line[0][1], line[line.length - 1][1]), p = { low: boot ? 60 : 380, n: 0, v: [] };
      line.sort(function (a, b) { return a[1] - b[1]; });
      for (var y = p.low; y < top; y += 6) {
        var i = 1;
        while (i < line.length - 1 && line[i][1] < y) i++;
        var a = line[i - 1], b = line[i], t = clamp((y - a[1]) / (b[1] - a[1] || 1), 0, 1), dy = b[1] - a[1] || 1;
        var q = [lerp(a[0], b[0], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t) * Math.hypot(1, (b[0] - a[0]) / dy), lerp(a[4], b[4], t) * Math.hypot(1, (b[2] - a[2]) / dy)];
        if (boot && y < 176) q = [boot[0] - 525 + y * boot[4], boot[1] + y * boot[5], y > 130 ? 37 : 32, y > 130 ? 37 : 32];
        p.v.push(q[0], q[1], q[2], q[3]);
        p.n++;
      }
      return p;
    }
    var legs = LEGS.map(function (l, i) { return post(l, BOOTS[i]); }), arm = post(LEFT.slice(0, 5).concat(LEFT_LOW));

    /* --- the scarf end: out of the ring, over the shoulder, down the back; gathered in long folds --- */
    var TAIL = 11, tail = (function () {
      function gather(c, r) { return (0.5 + 0.5 * Math.sin(c / (TAIL - 1) * TWO * 2.4 + 0.6 * Math.sin(r * 0.3) + 0.9)) * lerp(4.2, 1.8, r / 22) * ease(-1, 3, r); }
      /* where the skirt is, below the belt */
      function skirtAt(a, y) {
        var c = Math.round(a / TWO * (outer.nc - 1)), r = 1;
        while (r < outer.nr - 1 && outer.rows[r][c][1] > y) r++;
        var p = outer.rows[r - 1][c], q = outer.rows[r][c], t = clamp((p[1] - y) / (p[1] - q[1]), -9, 1), x = lerp(p[0], q[0], t) - AXIS[0], z = lerp(p[2], q[2], t) - AXIS[1];
        return y < 492 ? Math.hypot(x, z) + 5 : 0;
      }
      var flat = [], long = 0, rows = [[26, 218, 22, 14], [38, 210, 14, 16], [48, 203, 2, 17.5], [55, 204, -14, 18.5], [59, 214, -30, 19.5], [61, 229, -42, 20]].map(function (q, r) {
        var row = [];
        for (var c = 0; c < TAIL; c++) { var s = 1 - c / (TAIL - 1) * 2; row.push(chest(q[0] + s * q[3] * 0.97, q[1] + s * s * 2 + (s > 0 ? 3 * s : 0) - gather(c, r) * 0.8, q[2] + s * q[3] * 0.14)); }
        return row;
      }), y = rows[5][TAIL >> 1][1], mid = Math.atan2(rows[5][TAIL >> 1][0] - AXIS[0], rows[5][TAIL >> 1][2] - AXIS[1]);
      for (var r = 6; r < 23; r++) {
        y -= 13.5;
        mid = lerp(mid, 2.13, 0.3);
        var row = [], R = Math.max(trunkAt(mid, y), skirtAt(mid, y)) + 3;
        for (var c = 0; c < TAIL; c++) {
          var s = 1 - c / (TAIL - 1) * 2, a = mid - s * 20.5 / R, d = Math.max(trunkAt(a, y), skirtAt(a, y)) + 3.5 + gather(c, r);
          row.push([AXIS[0] + Math.sin(a) * d, y, AXIS[1] + Math.cos(a) * d]);
        }
        rows.push(row);
      }
      /* the same cloth spread out: its true lengths */
      rows.forEach(function (row, r) {
        var m = TAIL >> 1, up = rows[Math.max(0, r - 1)][m], p = row[m];
        long += Math.hypot(p[0] - up[0], p[1] - up[1], p[2] - up[2]);
        for (var c = 0; c < TAIL; c++) flat.push([(c / (TAIL - 1) - 0.5) * lerp(35, 42, clamp(r / 5, 0, 1)), -long, gather(c, r)]);
      });
      return sheet("tail", rows, { held: 6, stiff: [9, 11], weight: 3000, hem: 2, raise: 0, half: 1.6, flat: flat });
    })();

    yield;
    /* --- points and rules --- */
    var SWING = 62, HOLD = 0.5, UP = 26, BORDER = 4, STIFF = 0.4; /* the sewn borders bend less */
    var P = new Float64Array(total * 3), Q = new Float64Array(total * 3), was = new Float64Array(total * 3), N = new Float64Array(total * 3), R = new Float64Array(total * 3), free = new Uint8Array(total), pull = new Float64Array(total), hint = new Int16Array(total), hintR = new Int16Array(total), hint2 = new Int16Array(total), hint2R = new Int16Array(total);
    var far = new Float64Array(total), angle = new Float64Array(total), away = new Float64Array(total), home = new Float64Array(total);
    var anchor = new Int32Array(total), above = new Int32Array(total), reach = new Float64Array(total), part = new Float64Array(total), rules = [];
    sheets.forEach(function (s) {
      function id(r, c) { return s.first + r * s.nc + c; }
      s.rows.forEach(function (row, r) {
        row.forEach(function (p, c) {
          var i = id(r, c), v = r / (s.nr - 1);
          P.set(p, i * 3);
          free[i] = r < s.held ? 0 : 1;
          pull[i] = Math.pow(lerp(s.stiff[0], s.stiff[1], Math.sqrt(v)), 2);
          hint[i] = c;
          far[i] = SWING * (0.12 + 0.88 * v) * (s === outer ? 0.8 : 1);
          hintR[i] = r;
          home[i] = Math.atan2(p[0] - AXIS[0], p[2] - AXIS[1]);
          if (s !== tail && s !== panel) home[i] = s.nc > 9 ? TWO * (c / (s.nc - 1)) : home[i];
        });
      });
      /* neighbours down, across, on both slants, and the next but one against sharp bends; in an
         order in which rules that follow each other do not share a point */
      [[1, 0, 1], [0, 1, 1], [1, 1, 0.35], [1, -1, 0.35], [2, 0, 0.12], [0, 2, s === tail ? 0.3 : 0.12]].forEach(function (d) {
        for (var r = 0; r + d[0] < s.nr; r++) for (var odd = 0; odd < 2; odd++) for (var c = 0; c < s.nc; c++) {
          if ((d[1] === 2 ? c >> 1 & 1 : c & 1) !== odd) continue;
          var c2 = c + d[1], i = id(r, c), j = id(r + d[0], c2);
          if (c2 >= 0 && c2 < s.nc && (free[i] || free[j])) rules.push({ s: s, i: i, j: j, k: d[1] === 2 && s.border && (c < BORDER || c2 >= s.nc - BORDER) ? STIFF : d[2], len: 0 });
        }
      });
    });
    var RI = new Int32Array(rules.length), RJ = RI.slice(), RL = new Float64Array(rules.length), RK = RL.slice(), RC = RL.slice(), RA = RL.slice(), RB = RL.slice();
    function measure(spread) {
      rules.forEach(function (q, n) {
        var a = q.i * 3, b = q.j * 3;
        RI[n] = a; RJ[n] = b; RA[n] = free[q.i] / (free[q.i] + free[q.j]); RB[n] = 1 - RA[n]; RK[n] = q.k; RC[n] = q.k === 1 ? 0.3 : q.k;
        RL[n] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
        if (spread && q.s.flat) { a = q.s.flat[q.i - q.s.first]; b = q.s.flat[q.j - q.s.first]; RL[n] = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
      });
    }

    /* --- one step --- */
    var rounds = 5, spin = 0, calm = 0, moved = 0, still0 = 0;
    function outOfPost(p, i, gap) {
      var y = (N[i + 1] - p.low) / 6, k = Math.floor(y);
      if (k < 0 || k > p.n + 2) return false;
      if (k > p.n - 2) { k = p.n - 2; y = k + 1; }
      y -= k; k *= 4;
      var v = p.v, x = N[i] - lerp(v[k], v[k + 4], y), z = N[i + 2] - lerp(v[k + 1], v[k + 5], y);
      var a = x / (lerp(v[k + 2], v[k + 6], y) + gap), b = z / (lerp(v[k + 3], v[k + 7], y) + gap), q = a * a + b * b;
      if (q >= 1 || q < 1e-6) return false;
      q = 1 / Math.sqrt(q) - 1;
      N[i] += x * q; N[i + 2] += z * q;
      return true;
    }
    function outTo(i, dist, most) {
      var x = N[i] - AXIS[0], z = N[i + 2] - AXIS[1], d = Math.sqrt(x * x + z * z);
      if (d >= dist || d < 1) return false;
      d = (most && dist > d + most ? d + most : dist) / d;
      N[i] = AXIS[0] + x * d; N[i + 2] = AXIS[1] + z * d;
      return true;
    }
    function polar(s) {
      for (var i = s.first, e = i + s.nr * s.nc; i < e; i++) {
        var x = N[i * 3] - AXIS[0], z = N[i * 3 + 2] - AXIS[1], a = Math.atan2(x, z);
        while (a < home[i] - Math.PI) a += TWO;
        while (a > home[i] + Math.PI) a -= TWO;
        angle[i] = a;
        away[i] = Math.sqrt(x * x + z * z);
      }
    }
    /* where layer s is at column c and height y: angle and distance */
    var hitA = 0, hitD = 0, hitR = 0, hitS = 0;
    function column(s, c, y) {
      var r = clamp(hitR, 0, s.nr - 2), i = s.first + c;
      while (r > 0 && N[(i + r * s.nc) * 3 + 1] < y) r--;
      while (r < s.nr - 2 && N[(i + (r + 1) * s.nc) * 3 + 1] > y) r++;
      hitR = r;
      i += r * s.nc;
      var j = i + s.nc, t = (N[i * 3 + 1] - y) / (N[i * 3 + 1] - N[j * 3 + 1] || 1);
      if (t > 1.25) return false;
      if (t < 0) t = 0;
      hitA = lerp(angle[i], angle[j], t);
      hitD = lerp(away[i], away[j], t);
      hitS = (away[j] - away[i]) / (Math.abs(N[i * 3 + 1] - N[j * 3 + 1]) + 1);
      return true;
    }
    /* the place of point i on layer s: column cellC, row hitR, and how far between them. A little
       beyond the open edge the edge still counts, so that two edges do not change places. */
    var cellC = 0, cellU = 0, cellD = 0, cellS = 0, EDGE = 0.3;
    function find(s, i, hint, hintR) {
      var x = N[i * 3] - AXIS[0], z = N[i * 3 + 2] - AXIS[1], y = N[i * 3 + 1], a = Math.atan2(x, z), c = clamp(hint[i], 0, s.nc - 2), n = 0;
      if (s === panel) { if (a > 1 || a < -1) return false; }
      else if (i < panel.first + panel.nr * panel.nc) { if (a < 0) a += TWO; }
      else { /* on the side it comes from, also when an edge swings past the middle */
        var h = home[i] < 0 ? home[i] + TWO : home[i];
        if (a < h - Math.PI) a += TWO; else if (a > h + Math.PI) a -= TWO;
      }
      hitR = hintR[i];
      while (n++ < s.nc) {
        if (!column(s, c, y)) return false;
        var a0 = hitA, d0 = hitD, u = 0, side = 0;
        if (a < a0) { if (c) { c--; continue; } if (s === panel || a < a0 - EDGE) return false; }
        else {
          if (!column(s, c + 1, y)) return false;
          if (a > hitA) { if (c < s.nc - 2) { c++; continue; } if (s === panel || a > hitA + EDGE) return false; u = 1; }
          else { u = (a - a0) / (hitA - a0 || 1); side = (hitD - d0) / ((hitA - a0) * d0 + 1); }
        }
        hint[i] = cellC = c; hintR[i] = hitR; cellU = u;
        cellD = u ? lerp(d0, hitD, u) : d0;
        /* where the cloth is steep the same distance needs more room outwards */
        cellS = clamp(Math.sqrt(1 + hitS * hitS + side * side) - 0.15, 1, 2.6);
        return true;
      }
      return false;
    }
    function overLayer(s, i, gap) { return find(s, i, hint, hintR) && outTo(i * 3, cellD + gap * cellS, 4); }
    /* the same contact from the other side: point i of the layer below lifts the cloth over it */
    function lift(s, i, gap) {
      if (!find(s, i, hint2, hint2R)) return;
      var x = N[i * 3] - AXIS[0], z = N[i * 3 + 2] - AXIS[1], need = Math.sqrt(x * x + z * z) + gap * cellS - cellD;
      if (need <= 0) return;
      var j = s.first + hitR * s.nc + cellC, y0 = N[j * 3 + 1], v = clamp((y0 - N[i * 3 + 1]) / (y0 - N[(j + s.nc) * 3 + 1] || 1), 0, 1);
      var w = [(1 - cellU) * (1 - v), cellU * (1 - v), (1 - cellU) * v, cellU * v], sum = w[0] * w[0] + w[1] * w[1] + w[2] * w[2] + w[3] * w[3];
      need = Math.min(need, 4) / sum;
      for (var n = 0; n < 4; n++) {
        var p = j + (n & 1) + (n > 1 ? s.nc : 0), k = p * 3;
        if (!free[p] || w[n] < 0.01) continue;
        x = N[k] - AXIS[0]; z = N[k + 2] - AXIS[1];
        var d = Math.sqrt(x * x + z * z), m = need * w[n];
        N[k] += x / d * m; N[k + 2] += z / d * m; away[p] = d + m;
      }
    }
    /* friction: what touches the body is slowed down */
    function rub(i, k) { i *= 3; for (var d = 0; d < 3; d++) Q[i + d] += (N[i + d] - P[i + d]) * k; }
    function keepLengths() {
      var p = N, ri = RI, rj = RJ, rl = RL, rk = RK, rc = RC, ra = RA, rb = RB, m = rl.length, weak = 1 - ease(10, 90, calm), give = 1 - 0.9 * ease(130, 200, calm);
      for (var n = 0; n < m; n++) {
        var thin = rk[n] < 0.2 ? weak : 1; if (!thin) continue; /* at the end a fold that has turned over may turn back */
        var a = ri[n], b = rj[n], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + y * y + z * z) + 1e-9, long = rl[n];
        /* cloth resists a pull more than a push */
        l = (l - long) / l * (l < long ? rc[n] * give : rk[n]) * thin;
        x *= l; y *= l; z *= l;
        var u = ra[n], v = rb[n];
        p[a] += x * u; p[a + 1] += y * u; p[a + 2] += z * u;
        p[b] -= x * v; p[b + 1] -= y * v; p[b + 2] -= z * v;
      }
      /* no point gets further from its hem at the top than the cloth between them is long */
      for (var i = 0; i < total; i++) if (free[i]) {
        a = i * 3; b = anchor[i] * 3;
        x = N[a] - N[b]; y = N[a + 1] - N[b + 1]; z = N[a + 2] - N[b + 2];
        l = x * x + y * y + z * z;
        if (l > reach[i] * reach[i]) { l = reach[i] / Math.sqrt(l); N[a] = N[b] + x * l; N[a + 1] = N[b + 1] + y * l; N[a + 2] = N[b + 2] + z * l; }
      }
    }
    /* a skirt is heavy: the further a point swings away from its place, the less it goes on */
    function notTooFar() {
      for (var i = panel.first, e = tail.first; i < e; i++) if (free[i]) {
        var k = i * 3, x = N[k] - R[k], y = N[k + 1] - R[k + 1], z = N[k + 2] - R[k + 2], l = x * x + y * y + z * z, m = far[i];
        if (y > UP * m / SWING) N[k + 1] -= (y - UP * m / SWING) * HOLD;
        if (l > m * m) { l = (1 - m / Math.sqrt(l)) * HOLD; N[k] -= x * l; N[k + 1] -= y * l; N[k + 2] -= z * l; }
      }
    }
    /* the last word on the length: from top to bottom, not more than 3 percent too long */
    function noRubber(most) {
      for (var i = 0; i < total; i++) if (free[i]) {
        var a = i * 3, b = above[i] * 3, x = N[a] - N[b], y = N[a + 1] - N[b + 1], z = N[a + 2] - N[b + 2], l = Math.sqrt(x * x + y * y + z * z), m = part[i] * most;
        if (l > m) { l = m / l; N[a] = N[b] + x * l; N[a + 1] = N[b + 1] + y * l; N[a + 2] = N[b + 2] + z * l; }
      }
    }
    /* legs and arm once more, for what the last word on the length has moved */
    function posts() {
      for (var i = panel.first, e = tail.first; i < e; i++) if (free[i]) {
        if (i < outer.first) { outOfPost(legs[0], i * 3, inner.half + 4.5); outOfPost(legs[1], i * 3, inner.half + 4.5); }
        if (i >= inner.first) outOfPost(arm, i * 3, inner.half + 3);
      }
    }
    /* the cloth on the body and layer on layer, from the inside out */
    function touch(last) {
      layers.forEach(function (s) {
        for (var i = s.first + s.nc * s.held, e = s.first + s.nc * s.nr; i < e; i++) {
          var hit = 0;
          if (s === tail) hit = onBody(i) | overLayer(outer, i, 6) | outOfPost(arm, i * 3, s.half + 5.5);
          else {
            if (s !== outer) hit = outOfPost(legs[0], i * 3, s.half + 5.5) | outOfPost(legs[1], i * 3, s.half + 5.5);
            if (s !== panel) hit |= outOfPost(arm, i * 3, s.half + 4);
            if (s === inner) hit |= overLayer(panel, i, 6);
            if (s === outer) hit |= overLayer(inner, i, 6.5);
          }
          if (last && hit) rub(i, (s === tail ? 0.14 : 0.08) * (calm > 90 ? 0.3 : 1));
        }
        if (s === tail) return;
        polar(s);
        var under = s === inner ? panel : s === outer ? inner : null;
        if (under) for (i = under.first + under.nc * under.held, e = under.first + under.nc * under.nr; i < e; i++) lift(s, i, 6);
      });
    }
    /* want = how far the body turns in this step */
    function step(want) {
      var i, k, n, s, dt2 = STEP * STEP;
      spin += clamp(clamp(want, -0.045, 0.045) - spin, -0.004, 0.004);
      var w = spin * 0.9, cs = Math.cos(w), sn = Math.sin(w), settle = calm > 90 ? Math.min(9, 2.6 + (calm - 90) * 0.06) : 2.6, firm = (1 + 2 * ease(50, 180, calm) + 8 * ease(170, 260, calm)) * dt2;
      calm = Math.abs(spin) > 1e-4 || Math.abs(want) > 1e-5 ? 0 : calm + 1;
      for (n = 0; n < sheets.length; n++) {
        s = sheets[n];
        for (i = s.first; i < s.first + s.nr * s.nc; i++) {
          k = i * 3;
          if (!free[i]) { N[k] = P[k]; N[k + 1] = P[k + 1]; N[k + 2] = P[k + 2]; Q[k] = P[k]; Q[k + 1] = P[k + 1]; Q[k + 2] = P[k + 2]; continue; }
          var x = P[k], y = P[k + 1], z = P[k + 2], air = 1 - 1.1 * STEP, own = 1 - settle * STEP;
          /* where the point and its last place are for the body after its turn */
          var x1 = x * cs - z * sn, z1 = z * cs + x * sn, x0 = Q[k] * cs - Q[k + 2] * sn, z0 = Q[k + 2] * cs + Q[k] * sn;
          var y0 = Q[k + 1];
          Q[k] = x1; Q[k + 1] = y; Q[k + 2] = z1;
          var dx = (x1 - x + (x1 - x0) * air) * own + (R[k] - x) * pull[i] * firm;
          var dy = (y - y0) * air * own + (R[k + 1] - y) * pull[i] * firm - (s.weight || 0) * dt2;
          var dz = (z1 - z + (z1 - z0) * air) * own + (R[k + 2] - z) * pull[i] * firm;
          var far = dx * dx + dy * dy + dz * dz;
          if (far > 144) { far = 12 / Math.sqrt(far); dx *= far; dy *= far; dz *= far; }
          N[k] = x + dx; N[k + 1] = y + dy; N[k + 2] = z + dz;
        }
      }
      notTooFar();
      for (var it = 0; it < rounds; it++) {
        keepLengths();
        if (it === rounds >> 1) touch(0);
      }
      noRubber(1.03);
      touch(1);
      noRubber(1.05);
      posts();
      moved = 0;
      for (i = 0; i < P.length; i++) { moved = Math.max(moved, Math.abs(N[i] - P[i])); was[i] = P[i]; P[i] = N[i]; }
      still0 = calm > 60 && moved < 0.01 ? still0 + 1 : 0;
    }
    function onBody(i) {
      var k = i * 3, hit = false, x = N[k] - AXIS[0], z = N[k + 2] - AXIS[1], y = N[k + 1], a = Math.atan2(x, z), low = home[i] - lerp(0.12, 0.5, (i - tail.first) / (total - tail.first));
      /* the scarf end swings on the back; it does not come round between arm and chest */
      if (a > -1 && a < low) {
        var d = Math.sqrt(x * x + z * z), to = Math.min(low, a + 5 / d);
        N[k] = AXIS[0] + Math.sin(to) * d; N[k + 2] = AXIS[1] + Math.cos(to) * d;
        a = to; hit = true;
      }
      if (y > LOW && y < LOW + RISE * HIGH) hit |= outTo(k, trunkAt(a, y) + tail.half + 1.6);
      return hit;
    }

    yield;
    /* lengths come from the drawn shape; the scarf end is a straight strip; then all of it settles */
    N.set(P); Q.set(P); R.set(P);
    measure(true);
    sheets.forEach(function (s) {
      for (var r = 0; r < s.nr; r++) for (var c = 0; c < s.nc; c++) {
        var i = s.first + r * s.nc + c, up = i - s.nc, a = i * 3, b = up * 3;
        anchor[i] = s.first + (s.held - 1) * s.nc + c;
        above[i] = up;
        if (r >= s.held) reach[i] = reach[up] + (part[i] = s.flat ? Math.abs(s.flat[i - s.first][1] - s.flat[up - s.first][1]) : Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]));
      }
    });
    var layers = [panel, inner, outer, tail];
    [panel, inner, outer].forEach(polar);
    for (var n = 0; n < 80; n++) { step(0); calm = 0; if (n % 4 === 3) yield; }
    /* from here on this is the shape the cloth goes back to: weight and pull are even in it */
    R.set(P); Q.set(P); N.set(P); was.set(P);
    measure();
    tail.weight = 0;
    for (n = tail.first; n < total; n++) home[n] = Math.atan2(P[n * 3] - AXIS[0], P[n * 3 + 2] - AXIS[1]);
    for (n = tail.first; n < total; n++) pull[n] = Math.pow(lerp(8, 4.6, Math.sqrt((n - tail.first) / (total - tail.first))), 2);
    spin = calm = still0 = 0;
    var rest = P.slice();
    return {
      sheets: sheets, step: step, now: P, before: was, rest: rest,
      lighter: function () { rounds = 3; },
      asleep: function () { return still0 > 12; },
      reset: function () { P.set(rest); Q.set(rest); N.set(rest); was.set(rest); spin = calm = still0 = 0; },
      state: function () { return { moved: moved, calm: calm, spin: spin }; }
    };
  }

  /* ---------- the picture of the cloth: a finer, smooth net with a back side and a rim ---------- */
  function makeSkin(sheets, first) {
    var verts = 0, index = [], tag = [];
    function weights(list, n) { /* cubic B-spline; the ends stay where they are */
      return list.map(function (t) {
        var i = Math.min(n - 2, Math.floor(t)), f = t - i, g = 1 - f, w = [g * g * g / 6, (3 * f * f * f - 6 * f * f + 4) / 6, (3 * g * g * g - 6 * g * g + 4) / 6, f * f * f / 6], id = [i - 1, i, i + 1, i + 2];
        if (i === 0) { w[1] += 2 * w[0]; w[2] -= w[0]; w[0] = 0; id[0] = 0; }
        if (i === n - 2) { w[2] += 2 * w[3]; w[1] -= w[3]; w[3] = 0; id[3] = n - 1; }
        return { id: id, w: w };
      });
    }
    var nets = sheets.map(function (s, no) {
      var u = [], v = [], k, hem = s.hem * (s.nr - 1), fu = 3, fv = 3;
      for (k = 0; k <= (s.nc - 1) * fu; k++) u.push(k / fu);
      for (k = 0; k <= (s.nr - 1) * fv; k++) v.push(k / fv);
      if (s.raise) v = v.filter(function (t) { return Math.abs(t - hem) > 0.12; }).concat([hem - 0.035, hem + 0.035]).sort(function (a, b) { return a - b; });
      var n = { s: s, U: weights(u, s.nc), V: weights(v, s.nr), nu: u.length, nv: v.length, start: verts, lift: v.map(function (t) { return t > hem ? s.raise : 0; }) };
      n.mid = new Float64Array(s.nr * n.nu * 3);
      n.pos = new Float64Array(n.nv * n.nu * 3);
      n.nor = new Float64Array(n.nv * n.nu * 3);
      var all = n.nu * n.nv, r, c;
      /* the rim runs once round the net */
      n.rim = [];
      for (c = 0; c < n.nu - 1; c++) n.rim.push([c, c + n.nu]);
      for (r = 0; r < n.nv - 1; r++) n.rim.push([r * n.nu + n.nu - 1, r * n.nu + n.nu - 2]);
      for (c = n.nu - 1; c > 0; c--) n.rim.push([(n.nv - 1) * n.nu + c, (n.nv - 2) * n.nu + c]);
      for (r = n.nv - 1; r > 0; r--) n.rim.push([r * n.nu, r * n.nu + 1]);
      for (r = 0; r < n.nv - 1; r++) for (c = 0; c < n.nu - 1; c++) {
        var a = verts + r * n.nu + c, b = a + 1, d = a + n.nu, e = d + 1;
        index.push(a, d, b, b, d, e, a + all, b + all, d + all, b + all, e + all, d + all);
      }
      for (k = 0; k < n.rim.length; k++) { var o = verts + 2 * all, p = o + k * 2, q = o + (k + 1) % n.rim.length * 2; index.push(p, q, p + 1, q, q + 1, p + 1); }
      n.piece = first + no;
      n.count = all * 2 + n.rim.length * 2;
      verts += n.count;
      return n;
    });
    var out = new Float32Array(verts * 6);
    function draw(P, Q, t) {
      nets.forEach(function (n) {
        var s = n.s, nu = n.nu, nv = n.nv, mid = n.mid, pos = n.pos, nor = n.nor, base = s.first * 3, r, c, d, k, w, i, o;
        for (r = 0; r < s.nr; r++) for (c = 0; c < nu; c++) {
          w = n.U[c].w; i = n.U[c].id; o = (r * nu + c) * 3; k = base + r * s.nc * 3;
          for (d = 0; d < 3; d++) {
            var x = 0;
            for (var j = 0; j < 4; j++) { var g = k + i[j] * 3 + d; x += w[j] * (Q[g] + (P[g] - Q[g]) * t); }
            mid[o + d] = x;
          }
        }
        for (r = 0; r < nv; r++) {
          w = n.V[r].w; i = n.V[r].id;
          var w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3], i0 = i[0] * nu * 3, i1 = i[1] * nu * 3, i2 = i[2] * nu * 3, i3 = i[3] * nu * 3;
          for (c = 0, o = r * nu * 3; c < nu * 3; c++) pos[o + c] = w0 * mid[i0 + c] + w1 * mid[i1 + c] + w2 * mid[i2 + c] + w3 * mid[i3 + c];
        }
        for (r = 0; r < nv; r++) for (c = 0; c < nu; c++) {
          var a = (r * nu + (c ? c - 1 : 0)) * 3, b = (r * nu + (c < nu - 1 ? c + 1 : c)) * 3, e = ((r ? r - 1 : 0) * nu + c) * 3, f = ((r < nv - 1 ? r + 1 : r) * nu + c) * 3;
          var ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[f] - pos[e], vy = pos[f + 1] - pos[e + 1], vz = pos[f + 2] - pos[e + 2];
          var nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          o = (r * nu + c) * 3;
          nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l;
        }
        var all = nu * nv, p = n.start * 6, q = p + all * 6;
        for (r = 0, o = 0; r < nv; r++) {
          var h = s.half, up = h + n.lift[r];
          for (c = 0; c < nu; c++, o += 3, p += 6, q += 6) {
            out[p] = (pos[o] + nor[o] * up) / UNIT; out[p + 1] = (pos[o + 1] + nor[o + 1] * up) / UNIT; out[p + 2] = (pos[o + 2] + nor[o + 2] * up) / UNIT;
            out[p + 3] = nor[o]; out[p + 4] = nor[o + 1]; out[p + 5] = nor[o + 2];
            out[q] = (pos[o] - nor[o] * h) / UNIT; out[q + 1] = (pos[o + 1] - nor[o + 1] * h) / UNIT; out[q + 2] = (pos[o + 2] - nor[o + 2] * h) / UNIT;
            out[q + 3] = -nor[o]; out[q + 4] = -nor[o + 1]; out[q + 5] = -nor[o + 2];
          }
        }
        p = n.start * 6;
        for (k = 0; k < n.rim.length; k++, q += 12) {
          a = n.rim[k][0]; b = n.rim[k][1];
          var rx = pos[a * 3] - pos[b * 3], ry = pos[a * 3 + 1] - pos[b * 3 + 1], rz = pos[a * 3 + 2] - pos[b * 3 + 2], m = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
          for (d = 0; d < 3; d++) { out[q + d] = out[p + a * 6 + d]; out[q + 6 + d] = out[p + (a + all) * 6 + d]; }
          out[q + 3] = out[q + 9] = rx / m; out[q + 4] = out[q + 10] = ry / m; out[q + 5] = out[q + 11] = rz / m;
        }
      });
      return out;
    }
    /* what stays the same for every point: material, piece, shade, where the soft lines run */
    function tagsOf(P) {
      draw(P, P, 1);
      nets.forEach(function (n) {
        var s = n.s, nu = n.nu, nv = n.nv, mat = s.name === "tail" ? WRAP : GREEN, k, r, c, list = [], hem = s.hem * (s.nr - 1);
        function far(a, b) { return Math.hypot(n.pos[a * 3] - n.pos[b * 3], n.pos[a * 3 + 1] - n.pos[b * 3 + 1], n.pos[a * 3 + 2] - n.pos[b * 3 + 2]); }
        for (r = 0; r < nv; r++) for (c = 0; c < nu; c++) {
          var side = 99, up = 99;
          if (s.border) {
            var x = 0, near = Math.min(c, nu - 1 - c);
            for (k = 0; k < near && x < 60; k++) x += c < nu / 2 ? far(r * nu + k, r * nu + k + 1) : far(r * nu + nu - 1 - k, r * nu + nu - 2 - k);
            side = x - s.border;
          }
          if (s.hem < 1) {
            var h = 0;
            while (h < nv - 1 && h / (nv - 1) * (s.nr - 1) < hem) h++;
            if (s.raise) h = n.lift.findIndex(function (l) { return l > 0; });
            var y = 0;
            if (r < h) for (k = r; k < h; k++) y += far(k * nu + c, (k + 1) * nu + c); else for (k = h; k < r; k++) y -= far(k * nu + c, (k + 1) * nu + c);
            up = y;
          }
          var deep = r / (nv - 1), shade = s.name === "outer" ? 0.72 + 0.28 * ease(0.06, 0.24, deep) : s.name === "inner" ? 0.72 + 0.28 * ease(0.66, 0.8, deep) : s.name === "panel" ? 0.74 + 0.26 * ease(0.08, 0.75, deep) : 1;
          list.push([mat, n.piece, shade, 0, side, up]);
        }
        list.forEach(function (l) { tag.push.apply(tag, l); });
        list.forEach(function (l) { tag.push(l[0], l[1], 0.76, 0, 99, 99); });
        n.rim.forEach(function () { tag.push(mat, n.piece, 0.95, 0, 99, 99, mat, n.piece, 0.9, 0, 99, 99); });
      });
      return new Float32Array(tag);
    }
    return { draw: draw, tags: tagsOf, index: new Uint32Array(index), count: verts, nets: nets };
  }

  /* ---------- the graphics card ---------- */
  var SCENE = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec4 tag; layout(location=3) in vec2 line;
uniform float turn; uniform vec2 scale;
out vec3 n; out vec2 seam; out float own; flat out ivec3 id;
vec3 view(vec3 p){ float c=cos(turn), s=sin(turn); p=vec3(p.x*c+p.z*s, p.y, p.z*c-p.x*s); return vec3(p.x, p.y*COS-p.z*SIN, p.y*SIN+p.z*COS); }
void main(){
  vec3 p=view(pos); n=view(nor); id=ivec3(tag.xyw+.5); seam=id.x==STONE?pos.xz*480.:line; own=tag.z;
  gl_Position=vec4(p.x*scale.x, (p.y-.82)*scale.y, -p.z/1.2, 1);
}`.replace(/COS/g, COS.toFixed(5)).replace(/SIN/g, LEAN.toFixed(5)).replace("STONE", STONE);
  var LIGHT = `#version 300 es
precision highp float; precision highp int;
in vec3 n; in vec2 seam; in float own; flat in ivec3 id;
uniform vec3 col[LOOKS]; uniform float lit[LOOKS]; uniform float mark, thin;
layout(location=0) out vec4 o; layout(location=1) out vec4 code;
/* soft shade on the base where a boot or a block stands: distance to a line with a width */
float under(vec2 p, vec2 a, vec2 b, float w){ b-=a; float d=max(0.,length(p-a-b*clamp(dot(p-a,b)/dot(b,b),0.,1.))-w)/15.; return 1.-.34*exp(-d*d); }
void main(){
  vec3 N=normalize(gl_FrontFacing?n:-n);
  float d=dot(N,normalize(vec3(-.43,.52,.78)));
  float l=clamp((d+.2)/1.14,0.,1.);
  l=l*l*(1.6-.6*l);
  bool steel=id.x==STEEL||id.x==HILT;
  float t=(steel?mix(.6,1.,l):mix(.5,1.05,l))*own;
  vec3 c=col[id.x];
  float line=0.;
  if(id.x==SKIN) c=mix(c,col[BEARD],clamp(seam.x/max(fwidth(seam.x),1e-5)+.5,0.,1.));
  else if(id.x==STONE){
    if(dot(N,vec3(0,COS,SIN))>.99) t*=under(seam,vec2(-84,-88),vec2(-158,-24),20.)*under(seam,vec2(73,-60),vec2(84,62),20.)*under(seam,vec2(205,-20),vec2(190,-112),46.)*under(seam,vec2(-104,-228),vec2(-70,-200),34.)*under(seam,vec2(184,82),vec2(210,72),26.);
  } else { float s=min(seam.x,seam.y); if(s<50.) line=.36*clamp(thin+.5-abs(s)/max(fwidth(s),1e-5),0.,1.); }
  c=mix(vec3(.25,.285,.295),c,lit[id.x])*t;
  if(id.x==ARROW){ vec3 g=mix(vec3(.25,.285,.295),col[STONE],lit[id.x])*t; c=mix(g,mix(vec3(.5),col[ARROW],lit[id.x]),mark); }
  o=vec4(c*(1.-line),1);
  code=vec4(float(id.x+1+128*id.z)/255.,float(id.y)/255.,N.xy*.5+.5);
}`.replace(/LOOKS/g, LOOK.length).replace(/STEEL/g, STEEL).replace(/HILT/g, HILT).replace(/SKIN/g, SKIN).replace(/BEARD/g, BEARD).replace(/STONE/g, STONE).replace(/ARROW/g, ARROW).replace(/COS/g, COS.toFixed(5)).replace(/SIN/g, LEAN.toFixed(5));
  var QUAD = "#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0,1); }";
  /* The first pass is drawn larger than the picture. This one brings it to size and draws the
     lines: around every point it measures how much of a small circle belongs to another piece.
     That share falls evenly with the distance from the border, so the line is smooth and even. */
  var PAINT = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D color, code; uniform highp sampler2D far; uniform int big; uniform float reach, full, unit; uniform vec2 spots[16]; out vec4 o;
const vec3 LINE=vec3(.047,.058,.064);
/* Is there a border between g and a point beside it? Yes between two pieces, if they do not melt
   together. Inside a piece: where the nearer point stands clear of the plane of the farther one,
   which is a fold in front of a fold and not only a steep place. */
float border(vec4 g, vec4 a, float deep, vec2 s){
  if(a.g!=g.g) return a.r+g.r<.5||a.r*g.r==0.?1.:0.;
  if(abs(deep)<.008||g.r==0.) return 0.;
  vec2 n=(deep>0.?a:g).ba*2.-1.;
  float z=max(.01,1.-dot(n,n)), plane=dot(n,s)*unit/sqrt(z), t=.006+abs(plane)*(.1+.012/z); /* less sure where it is steep */
  return clamp(((deep>0.?deep-plane:plane-deep)-t)/.05,0.,1.);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*big, top=textureSize(code,0)-1;
  vec3 c=vec3(0);
  for(int y=0;y<big;y++) for(int x=0;x<big;x++) c+=texelFetch(color,p+ivec2(x,y),0).rgb;
  c/=float(big*big);
  vec2 m=gl_FragCoord.xy*float(big);
  float other=0.;
  /* four places in the pixel, each with its own part of the circle */
  for(int k=0;k<4;k++){
    vec2 l=m+vec2(k&1,k>>1)*.5*float(big)-.25*float(big);
    ivec2 q=clamp(ivec2(l),ivec2(0),top);
    vec4 g=texelFetch(code,q,0); float d=texelFetch(far,q,0).r*2.4;
    for(int i=k;i<16;i+=4){
      vec2 s=spots[i]*reach*float(big);
      ivec2 a=clamp(ivec2(l+s),ivec2(0),top), b=clamp(ivec2(l-s),ivec2(0),top);
      other+=border(g,texelFetch(code,a,0),texelFetch(far,a,0).r*2.4-d,vec2(a-q))+border(g,texelFetch(code,b,0),texelFetch(far,b,0).r*2.4-d,vec2(b-q));
    }
  }
  float edge=clamp((other/32.-.012)/(full-.012),0.,1.);
  o=vec4(mix(c,LINE,edge),1);
}`;

  var canvas = document.createElement("canvas");
  var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return;
  function program(vert, frag) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].forEach(function (s) {
      var x = gl.createShader(s[0]);
      gl.shaderSource(x, s[1]);
      gl.compileShader(x);
      gl.attachShader(p, x);
    });
    gl.linkProgram(p);
    return p;
  }
  var scene = program(SCENE, LIGHT), paint = program(QUAD, PAINT);
  /* the shaders compile in the background where the browser can do that */
  var wait = gl.getExtension("KHR_parallel_shader_compile");
  (function poll() {
    if (wait && ![scene, paint].every(function (p) { return gl.getProgramParameter(p, wait.COMPLETION_STATUS_KHR); })) setTimeout(poll, 30);
    else if (gl.getProgramParameter(scene, gl.LINK_STATUS) && gl.getProgramParameter(paint, gl.LINK_STATUS)) work(model(), start);
  })();

  /* in the free moments of the page */
  function work(job, then) {
    var later = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 200 }); } : function (f) { setTimeout(f, 1); };
    later(function go(free) {
      var end = performance.now() + (free && free.timeRemaining && !free.didTimeout ? Math.min(12, free.timeRemaining()) : 6), s;
      do s = job.next(); while (!s.done && performance.now() < end);
      if (s.done) then(s.value); else later(go);
    });
  }
  function* model() {
    var m = { solid: yield* build() };
    m.cloth = yield* makeCloth(m.solid.torso);
    m.skin = makeSkin(m.cloth.sheets, piece + 1);
    yield;
    m.tags = m.skin.tags(m.cloth.now);
    yield;
    return m;
  }

  function start(all) {
    var mesh = all.solid, cloth = all.cloth, skin = all.skin;
    function loc(p, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(p, n); }); return o; }
    var F = loc(scene, ["turn", "scale", "col", "lit", "mark", "thin"]), G = loc(paint, ["color", "code", "far", "big", "reach", "full", "unit", "spots"]);
    function net(shape, tags, moving) {
      var v = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, shape, moving ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      [[3, 0], [3, 12]].forEach(function (a, i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, 24, a[1]); });
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, tags, gl.STATIC_DRAW);
      [[4, 0], [2, 16]].forEach(function (a, i) { gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, a[0], gl.FLOAT, false, 24, a[1]); });
      return { v: v, b: b };
    }
    var solid = net(mesh.shape, mesh.tags), soft = net(skin.draw(cloth.now, cloth.now, 1), all.tags, true), empty = gl.createVertexArray();
    gl.bindVertexArray(soft.v);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, skin.index, gl.STATIC_DRAW);
    var color = gl.createTexture(), code = gl.createTexture(), far = gl.createTexture(), fbo = gl.createFramebuffer();
    [color, code, far].forEach(function (t, i) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); });
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE); });
    });
    var spots = [];
    for (var i = 0; i < 16; i++) { var a = i * 2.39996, r = Math.sqrt((i + 0.5) / 16); spots.push(Math.cos(a) * r, Math.sin(a) * r); }

    var FRONT = 0;
    var turn = FRONT, speed = 0, goal = null, intro = null, turned = false, mark = 1;
    var w = 0, h = 0, wide = 0, high = 0, big = 0, drag = null, ticking = false, before = 0, told = true;
    var late = 0, heavy = false; /* a slow graphics card draws smaller while things move */
    var clock = 0, bodyAt = turn; /* time not yet given to the cloth, and the turn it knows of */

    /* exactly the pixels of the screen: nothing is scaled by the browser */
    function size() {
      var r = canvas.getBoundingClientRect(), k = devicePixelRatio || 1;
      /* the browser's own count of pixels, as long as it fits the box (it can be a frame old) */
      var nw = Math.abs(wide - r.width * k) < 1.5 ? wide : Math.round(r.width * k), nh = Math.abs(high - r.height * k) < 1.5 ? high : Math.round(r.height * k);
      nw = clamp(nw, 2, 4096); nh = clamp(nh, 2, 4096);
      var nb = nw * nh < 750000 ? 3 : nw * nh < 2600000 ? 2 : 1;
      if (heavy && ticking) nb = Math.max(1, nb - 1);
      if (nw === w && nh === h && nb === big) return;
      if (nw !== w || nh !== h) { w = canvas.width = nw; h = canvas.height = nh; }
      big = nb;
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w * big, h * big, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w * big, h * big, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w * big, h * big, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, code, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, far, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    function render() {
      size();
      var s = Math.min(h / 1.98, w / 1.36), half = Math.max(0.6, h * 0.00105), reach = half + 0.65;
      gl.bindBuffer(gl.ARRAY_BUFFER, soft.b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, skin.draw(cloth.now, cloth.before, clamp(clock / STEP, 0, 1)));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w * big, h * big);
      gl.enable(gl.DEPTH_TEST);
      gl.clearBufferfv(gl.COLOR, 0, [0.0863, 0.102, 0.1098, 1]);
      gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 1]);
      gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.useProgram(scene);
      gl.uniform2f(F.scale, 2 * s / w, 2 * s / h);
      gl.uniform1f(F.turn, turn);
      gl.uniform3fv(F.col, LOOK.flat());
      gl.uniform1fv(F.lit, PART_OF.map(function (i) { return lit[i]; }));
      gl.uniform1f(F.mark, mark);
      gl.uniform1f(F.thin, big * Math.max(0.45, h * 0.0007));
      gl.bindVertexArray(solid.v);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.figure);
      gl.bindVertexArray(soft.v);
      gl.drawElements(gl.TRIANGLES, skin.index.length, gl.UNSIGNED_INT, 0);
      if (mark) {
        gl.bindVertexArray(solid.v);
        gl.uniform1f(F.turn, 0);
        gl.drawArrays(gl.TRIANGLES, mesh.figure, mesh.count - mesh.figure);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(paint);
      gl.bindVertexArray(empty);
      gl.uniform1i(G.color, 0);
      gl.uniform1i(G.code, 1);
      gl.uniform1i(G.far, 2);
      gl.uniform1i(G.big, big);
      gl.uniform1f(G.reach, reach);
      gl.uniform1f(G.unit, 1 / (s * big));
      /* the share of the circle that lies past a straight border at the distance where the line is still full */
      var x = Math.max(0, half - 0.5) / reach;
      gl.uniform1f(G.full, (Math.acos(x) - x * Math.sqrt(1 - x * x)) / Math.PI);
      gl.uniform2fv(G.spots, spots);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    /* the cloth goes on in even steps, however long a frame took */
    function sway(dt) {
      if (still.matches) { bodyAt = turn; return false; }
      if (Math.abs(turn - bodyAt) < 1e-6 && cloth.asleep()) { clock = STEP; return false; }
      clock = Math.min(clock + dt, 6 * STEP);
      var n = Math.floor(clock / STEP), by = (turn - bodyAt) / (n || 1);
      if (n) { bodyAt = turn; clock -= n * STEP; }
      while (n--) cloth.step(by);
      return true;
    }
    function advance(dt) {
      var busy = false, was = turn;
      if (intro !== null) {
        /* one slow turn and back, to show that it can be turned */
        intro = Math.min(1, intro + dt / 2.8);
        turn = FRONT + 0.7 * Math.pow(Math.sin(Math.PI * intro), 2);
        speed = (turn - was) / dt;
        if (intro === 1) { intro = null; speed = 0; }
        busy = true;
      } else if (goal !== null) {
        var left = goal - turn;
        if (still.matches || Math.abs(left) < 0.004) { turn = goal; goal = null; speed = 0; }
        else { turn += left * Math.min(1, dt * 10); speed = (turn - was) / dt; }
        busy = true;
      } else if (!drag && Math.abs(speed) > 0.02) { turn += speed * dt; speed *= Math.exp(-dt * 3); busy = true; }
      else if (!drag) speed = 0;
      if (sway(dt)) busy = true;
      if (turned && mark) { mark = still.matches ? 0 : Math.max(0, mark - dt * 1.6); busy = true; }
      for (var i = 0; i < 6; i++) {
        var d = aim[i] - lit[i];
        if (Math.abs(d) > 0.01 && !still.matches) { lit[i] += d * Math.min(1, dt * 9); busy = true; }
        else lit[i] = aim[i];
      }
      render();
      return busy;
    }
    function tick(now) {
      var dt = clamp((now - before) / 1000, 0.001, 0.05);
      before = now;
      late = clamp(late + (dt > 0.026 ? 1 : -0.5), 0, 20);
      if (late > 15 && !heavy) { heavy = true; cloth.lighter(); }
      var was = turn, on = advance(dt);
      if (turn !== was) told = false;
      else if (!told && !drag) { told = true; tell(); }
      if (on) requestAnimationFrame(tick);
      else { ticking = false; tell(); if (heavy) render(); }
    }
    redraw = function () {
      if (ticking) return;
      ticking = true;
      before = performance.now();
      requestAnimationFrame(tick);
    };

    /* for screen readers: which way it looks now */
    function tell() {
      var d = Math.round(((goal === null ? turn : goal) - FRONT) * 180 / Math.PI) % 360;
      d = d > 180 ? d - 360 : d < -180 ? d + 360 : d;
      canvas.setAttribute("aria-valuenow", d);
      canvas.setAttribute("aria-valuetext", d ? Math.abs(d) + " degrees to the " + (d > 0 ? "right" : "left") : "front");
    }
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "slider");
    canvas.setAttribute("aria-label", "Turn the figure with the left and right arrow keys, Home for the front. " + img.alt);
    canvas.setAttribute("aria-valuemin", -180);
    canvas.setAttribute("aria-valuemax", 180);
    tell();
    canvas.addEventListener("keydown", function (e) {
      var by = { ArrowLeft: -1, ArrowRight: 1, Home: 0 }[e.key];
      if (by === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      intro = null;
      if (by) { goal = (goal === null ? turn : goal) + by * Math.PI / 12; turned = true; }
      else goal = FRONT + Math.round((turn - FRONT) / TWO) * TWO;
      tell();
      redraw();
    });

    function pick(e) {
      var r = canvas.getBoundingClientRect(), px = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.readBuffer(gl.COLOR_ATTACHMENT1);
      gl.readPixels(Math.floor((e.clientX - r.left) / r.width * w * big), Math.floor((1 - (e.clientY - r.top) / r.height) * h * big), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      var mat = px[0] & 127;
      return mat ? PARTS[PART_OF[mat - 1]] : null;
    }
    canvas.addEventListener("pointerdown", function (e) {
      if (e.button || drag) return;
      drag = { id: e.pointerId, x: e.clientX, from: e.clientX, part: pick(e), time: e.timeStamp };
      speed = 0;
      intro = goal = null;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drag) {
        if (e.pointerType === "mouse") canvas.classList.toggle("over", !!pick(e));
        return;
      }
      if (e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dt = Math.max(1, e.timeStamp - drag.time) / 1000;
      if (Math.abs(e.clientX - drag.from) > 4) { drag.moved = turned = true; canvas.classList.add("turning"); }
      turn += dx * 0.009;
      speed = Math.max(-7, Math.min(7, speed * 0.6 + dx * 0.009 / dt * 0.4));
      drag.x = e.clientX;
      drag.time = e.timeStamp;
      redraw();
    });
    function drop(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var part = !drag.moved && e.type === "pointerup" && drag.part;
      if (still.matches || e.timeStamp - drag.time > 80) speed = 0;
      drag = null;
      canvas.classList.remove("turning");
      redraw();
      if (part) {
        var a = links[PARTS.indexOf(part)];
        a.click();
        if (innerWidth < 900 && current) a.scrollIntoView({ block: "nearest", behavior: still.matches ? "auto" : "smooth" });
      }
    }
    canvas.addEventListener("pointerup", drop);
    canvas.addEventListener("pointercancel", drop);
    canvas.addEventListener("webglcontextlost", function () { canvas.remove(); img.hidden = false; if (hint) hint.hidden = true; redraw = function () {}; });
    /* for making the still picture: a rigid turn, plain without the arrow */
    canvas.turnTo = function (degrees, plain) { if (plain) mark = 0; intro = goal = null; speed = clock = 0; turn = bodyAt = FRONT + degrees * Math.PI / 180; cloth.reset(); render(); };

    img.hidden = true;
    canvas.style.objectFit = "fill";
    view.append(canvas);
    if (hint) hint.hidden = false;
    var eyes = new ResizeObserver(function (list) {
      var b = list[list.length - 1].devicePixelContentBoxSize;
      if (b) { wide = b[0].inlineSize; high = b[0].blockSize; }
      redraw();
    });
    try { eyes.observe(canvas, { box: "device-pixel-content-box" }); } catch (e) { eyes.observe(canvas); }
    /* the first time half of it can be seen, it turns once by itself */
    if (!still.matches && window.IntersectionObserver) {
      var eye = new IntersectionObserver(function (seen) {
        if (!seen[seen.length - 1].isIntersecting) return;
        eye.disconnect();
        if (turned || drag || goal !== null) return;
        intro = 0;
        redraw();
      }, { threshold: 0.5 });
      eye.observe(view);
    }
  }
})();
