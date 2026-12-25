/*
 * Skinned name.
 * The headline is drawn on a mesh. A chain of joints runs under it, every vertex is
 * weighted to the two nearest bones. Dragging a joint deforms the letters (linear blend skinning).
 * While a joint is held, the letters show its weights.
 * Nobody is told in words that the joints can be moved. A drawn hand takes a joint, pulls it once and lets go: after
 * every load, and each time the visitor comes back to the name or to the window. The name ends straight every time.
 * The real <h1> stays in the page for screen readers, and for browsers without WebGL 2.
 */
(function () {
  var rig = document.querySelector("[data-rig]");
  if (!rig || !document.fonts) return;
  var title = rig.querySelector("h1"), words = Array.from(title.querySelectorAll("span"));
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  var gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
  if (!gl) return;

  var VS = "#version 300 es\nin vec2 rest;in float bone;in float blend;in float along;in float chain;" +
    "uniform vec2 size;uniform vec4 xf[24];uniform vec2 root[24];uniform float held;uniform float heldChain;" +
    "out vec2 uv;out float w;" +
    "vec2 pose(int i){vec4 m=xf[i];vec2 p=rest-root[i];return vec2(m.x*p.x-m.y*p.y,m.y*p.x+m.x*p.y)+m.zw;}" +
    "void main(){int b=int(bone+.5);vec2 p=mix(pose(b),pose(b+1),blend);uv=rest/size;" +
    "w=abs(chain-heldChain)<.5?max(0.,1.-abs(along-held)/1.6):0.;w=w*w*(3.-2.*w);" +
    "gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0,1);}";
  var FS = "#version 300 es\nprecision highp float;in vec2 uv;in float w;uniform sampler2D tex;uniform float show;uniform float only;out vec4 o;" +
    "vec3 ramp(float t){vec3 a=vec3(.40,.48,.66),b=vec3(.45,.62,.52),c=vec3(.80,.70,.48),d=vec3(.78,.50,.41);" +
    "return t<.33?mix(a,b,t/.33):t<.66?mix(b,c,(t-.33)/.33):mix(c,d,(t-.66)/.34);}" +
    "void main(){float a=texture(tex,uv).a;vec3 ink=mix(vec3(.875,.882,.855),ramp(w),show*mix(1.,smoothstep(0.,.3,w),only));o=vec4(ink*a,a);}";
  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }
  var prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  var U = {};
  ["size", "xf", "root", "held", "heldChain", "show", "only"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
  var vbo = gl.createBuffer(), ibo = gl.createBuffer(), tex = gl.createTexture();

  var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  var group = document.createElement("div");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Joints under the headline. Move one with the arrow keys, change joint with Page Up and Page Down.");

  var chains = [], box = {}, count = 0, W, H, held = null, show = 0, running = false, last = 0, quiet = 0;

  function build() {
    chains = [];
    svg.textContent = "";
    group.textContent = "";
    var host = rig.getBoundingClientRect(), cs = getComputedStyle(title), size = parseFloat(cs.fontSize);
    var bleed = size * 0.75;
    box = { x: 0, y: -Math.min(bleed, host.top + scrollY), w: host.width };
    W = host.width;
    H = host.height - box.y + bleed * 0.6;
    var dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    [canvas, svg].forEach(function (el) {
      el.style.left = "0px";
      el.style.top = box.y + "px";
      el.style.width = W + "px";
      el.style.height = H + "px";
    });
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);

    /* draw the headline once, at rest, into a texture */
    var page = document.createElement("canvas"), c = page.getContext("2d");
    page.width = canvas.width;
    page.height = canvas.height;
    c.scale(dpr, dpr);
    c.font = "600 " + size + "px " + cs.fontFamily;
    if ("letterSpacing" in c) c.letterSpacing = cs.letterSpacing;
    c.textBaseline = "alphabetic";
    c.fillStyle = "#fff";
    var up = c.measureText("H").fontBoundingBoxAscent, lines = [];
    words.forEach(function (w) {
      var text = document.createRange();
      text.selectNodeContents(w);
      var r = text.getBoundingClientRect();
      var x = r.left - host.left, y = r.top - host.top - box.y, base = y + (r.height - (up + c.measureText("H").fontBoundingBoxDescent)) / 2 + up;
      c.fillText(w.textContent, x, base);
      var l = lines.find(function (q) { return Math.abs(q.base - base) < size * 0.4; });
      if (l) l.right = x + r.width;
      else lines.push({ left: x, right: x + r.width, base: base });
    });
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    /* one chain and one mesh per line of text */
    var verts = [], index = [], bones = 0;
    lines.forEach(function (l, ci) {
      var wide = l.right - l.left, n = Math.max(3, Math.min(9, Math.round(wide / (size * 0.62)) + 1));
      if (lines.length > 1) n = Math.max(3, Math.min(5, n, Math.floor(wide / 46) + 1));
      var y = l.base + size * (lines.length > 1 ? 0.085 : 0.13), step = wide / (n - 1), chain = { size: size, step: step, first: bones, pts: [], shapes: [] };
      for (var i = 0; i < n; i++) {
        var px = l.left + step * i;
        chain.pts.push({ x: px, y: y, px: px, py: y, hx: px, hy: y, ox: 0, oy: 0 });
      }
      for (i = 0; i < n - 1; i++) {
        var s = document.createElementNS("http://www.w3.org/2000/svg", "path");
        s.setAttribute("class", "bone");
        svg.appendChild(s);
        chain.shapes.push(s);
      }
      var cols = (n - 1) * 14, rows = 8, top = l.base - size * 0.86, bottom = l.base + size * 0.28, start = verts.length / 6;
      for (var r = 0; r <= rows; r++) {
        for (var k = 0; k <= cols; k++) {
          var vx = l.left - size * 0.05 + (wide + size * 0.1) * k / cols, vy = top + (bottom - top) * r / rows;
          var u = (vx - l.left) / step, t = Math.max(0, Math.min(n - 2, u - 0.5)), b = Math.min(n - 3, Math.floor(t));
          if (n < 3) b = 0;
          var f = t - b;
          verts.push(vx, vy, bones + b, f * f * (3 - 2 * f), u, ci);
        }
      }
      for (r = 0; r < rows; r++) for (k = 0; k < cols; k++) {
        var q = start + r * (cols + 1) + k;
        index.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1);
      }
      bones += n - 1;
      chain.pts.forEach(function (p, j) { p.el = button(chain, j, ci); });
      chains.push(chain);
    });
    count = index.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    [["rest", 2, 0], ["bone", 1, 8], ["blend", 1, 12], ["along", 1, 16], ["chain", 1, 20]].forEach(function (d) {
      var at = gl.getAttribLocation(prog, d[0]);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, d[1], gl.FLOAT, false, 24, d[2]);
    });
    var all = group.querySelectorAll("button");
    all.forEach(function (b, i) {
      b.tabIndex = i ? -1 : 0;
      b.setAttribute("aria-label", "Joint " + (i + 1) + " of " + all.length);
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    hand.style.setProperty("--size", Math.max(46, Math.min(74, size * 0.5)) + "px");
    if (tour.loose) loosen();
    draw();
  }

  function button(chain, j, ci) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "joint";
    /* A mouse takes the joint at once. A finger takes it when it rests on it for a moment or starts sideways,
       so a quick vertical swipe that happens to start on a joint still scrolls the page. */
    var touch = null;
    function take(x, y) {
      byKeys = false;
      taking = true;
      b.focus({ preventScroll: true });
      taking = false;
      hold(chain, j, ci, b);
      held.sx = x;
      held.sy = y;
      held.dx = chain.pts[j].x - x;
      held.dy = chain.pts[j].y - y;
    }
    function drop() {
      if (touch) clearTimeout(touch.timer);
      touch = null;
      free();
    }
    b.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      halt();
      tour.due = false;
      if (e.pointerType !== "touch") {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        take(e.clientX, e.clientY);
      } else if (e.isPrimary) {
        touch = { x: e.clientX, y: e.clientY, timer: setTimeout(function () { take(touch.x, touch.y); }, 140) };
      }
    });
    b.addEventListener("touchmove", function (e) {
      if (!touch) return;
      var t = e.touches[0];
      if (!held && Math.abs(t.clientX - touch.x) > Math.abs(t.clientY - touch.y)) take(touch.x, touch.y);
      if (held && held.el === b) { if (e.cancelable) e.preventDefault(); clearTimeout(touch.timer); }
      else drop();
    }, { passive: false });
    b.addEventListener("pointermove", function (e) {
      if (!held || held.el !== b || held.sx === undefined) return;
      if (Math.hypot(e.clientX - held.sx, e.clientY - held.sy) > 4) learned();
      aim(e.clientX + held.dx, e.clientY + held.dy);
    });
    b.addEventListener("pointerup", drop);
    b.addEventListener("pointercancel", drop);
    b.addEventListener("contextmenu", function (e) { if (touch) e.preventDefault(); });
    b.addEventListener("blur", free);
    b.addEventListener("keydown", function (e) {
      var d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (d) {
        e.preventDefault();
        if (!held || held.el !== b) hold(chain, j, ci, b);
        learned();
        aim(held.x + d[0] * chain.size * 0.12, held.y + d[1] * chain.size * 0.12);
      } else if (e.key === "Escape") free();
      else if (e.key === "PageDown" || e.key === "PageUp") {
        e.preventDefault();
        var all = Array.from(group.querySelectorAll("button"));
        var next = all[(all.indexOf(b) + (e.key === "PageDown" ? 1 : all.length - 1)) % all.length];
        all.forEach(function (x) { x.tabIndex = x === next ? 0 : -1; });
        next.focus();
      }
    });
    group.appendChild(b);
    return b;
  }

  function hold(chain, j, ci, el) {
    free();
    var p = chain.pts[j];
    held = { chain: chain, j: j, ci: ci, el: el, x: p.x, y: p.y };
    el.classList.add("held");
    wake();
  }
  function aim(x, y) {
    /* keep the joint inside the drawing */
    var p = held.chain.pts[held.j], s = held.chain.size, reach = s * 0.75;
    var dx = x - p.hx, dy = y - p.hy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, reach / d);
    held.x = p.hx + dx * k;
    held.y = p.hy + Math.min(dy * k, s * 0.3);
    wake();
  }
  function free() {
    if (!held) return;
    held.el.classList.remove("held");
    held = null;
    wake();
  }
  function each(f) { chains.forEach(function (c) { c.pts.forEach(function (p, i) { f(p, i, c); }); }); }

  function step(dt) {
    var moving = 0;
    chains.forEach(function (c) {
      var pull = held && held.chain === c ? 14 : 120, drag = Math.exp(-dt * (held ? 9 : 4.2));
      c.pts.forEach(function (p, i) {
        if (held && held.chain === c && held.j === i) { p.px = p.x; p.py = p.y; p.x = held.x; p.y = held.y; return; }
        var vx = (p.x - p.px) * drag, vy = (p.y - p.py) * drag;
        p.px = p.x;
        p.py = p.y;
        p.x += vx + (p.hx + p.ox - p.x) * pull * dt * dt;
        p.y += vy + (p.hy + p.oy - p.y) * pull * dt * dt;
      });
      for (var n = 0; n < 14; n++) {
        for (var i = 0; i < c.pts.length - 1; i++) {
          var a = c.pts[i], b = c.pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, e = (d - c.step) / d;
          var fa = held && held.chain === c && held.j === i, fb = held && held.chain === c && held.j === i + 1;
          var ka = fa ? 0 : fb ? 1 : 0.5;
          a.x += dx * e * ka;
          a.y += dy * e * ka;
          b.x -= dx * e * (1 - ka);
          b.y -= dy * e * (1 - ka);
        }
      }
      c.pts.forEach(function (p) { moving = Math.max(moving, Math.hypot(p.x - p.px, p.y - p.py)); });
    });
    return moving;
  }
  /* straight to the resting pose, without showing the way there */
  function settle() {
    each(function (p) { p.x = p.px = p.hx; p.y = p.py = p.hy; });
  }

  /* ---------- how people find out: a hand shows it, once for every load and once for every return ---------- */
  /* due: a pull is owed and waits until the name is in view. gone: the name was scrolled out of view. off: the visitor
     went to another window or tab. knows: a joint was moved, so the hints rest until the next return. */
  var tour = { due: true, gone: false, off: false, knows: false, loose: false, turn: 0, t: -1, timer: 0, pick: null, near: false };
  var taking = false, byKeys = false, backAt = 0, lastJoint = null;
  var coarse = matchMedia("(pointer: coarse)");
  var hand = document.createElement("div");
  hand.className = "hand";
  hand.setAttribute("aria-hidden", "true");
  (function () {
    function fingers(list) { return list.map(function (f) { return "M" + f[0] + " " + f[1] + "L" + f[2] + " " + f[3]; }).join(""); }
    var palm = "M10.6 16.5L22.8 16.5L23.6 21.5Q22.6 28 17.2 28Q12.4 28 9.6 22.5Z";
    var open = fingers([[11.2, 17, 9.4, 7.6], [15, 16, 14.6, 5], [19, 16, 20, 6], [22.5, 18, 24.8, 9.8], [10.4, 22, 5, 16]]);
    var shut = fingers([[11, 16, 10.9, 13.6], [15, 15, 15, 12.4], [19, 15, 19.1, 12.6], [22.6, 16.5, 23, 14.2], [10, 21, 8, 18.4]]);
    var point = fingers([[11.6, 17, 11.2, 5.4], [15.4, 15, 15.4, 12.4], [19.1, 15, 19.3, 13], [22.6, 16.5, 23, 14.6], [10.4, 22, 5.6, 17.4]]);
    hand.innerHTML = '<svg viewBox="0 0 32 32">' + [["open", open], ["shut", shut], ["point", point]].map(function (h) {
      return '<g class="' + h[0] + '"><path class="edge" d="' + palm + h[1] + '"/><path class="skin" d="' + palm + '"/><path class="skin" d="' + h[1] + '"/></g>';
    }).join("") + '<path class="way" d="M33.5 1V21M30 5L33.5 1L37 5M30 17L33.5 21L37 17"/></svg>';
  })();

  function end(c) { return c.pts[c.pts.length - 1]; }
  /* the last joint keeps a quiet pulse */
  function loosen() {
    tour.loose = true;
    end(chains[chains.length - 1]).el.classList.add("loose");
  }
  var D = { come: 0.8, grab: 1.05, up: 1.8, stay: 2.2, down: 2.8, drop: 3, gone: 3.7 };
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  function video() { return !!document.querySelector("iframe.player"); }
  /* somebody walks through the joints with the keyboard: do not pull them away under their fingers */
  function typing() { return byKeys && group.contains(document.activeElement); }
  function ready() { return tour.due && tour.near && !tour.off && !document.hidden && !held && tour.t < 0 && !typing() && !still.matches; }
  /* start the pull that is owed, a moment from now. What is in the way calls this again when it is over */
  function queue(ms) {
    clearTimeout(tour.timer);
    if (ready()) tour.timer = setTimeout(function () { if (ready() && !video()) play(); }, ms);
  }
  /* The visitor is back. Coming out of a video, or back to one, is no return */
  function back() {
    backAt = performance.now();
    if (video()) return;
    tour.due = true;
    if (still.matches) sign(); else queue(1000);
  }
  function play() {
    /* first the end of the name, then the others in turn, to say that each of them can be moved */
    var c = chains[chains.length - 1], n = c.pts.length, turn = tour.turn++, inner = [];
    for (var j = Math.max(1, n - 3); j > 0; j -= 2) inner.push(j);
    tour.pick = turn % 2 ? { c: c, j: inner[(turn >> 1) % inner.length], up: [0.03, chains.length > 1 ? -0.24 : -0.32], down: [0, 0.18] }
      : { c: c, j: n - 1, up: [-0.1, -0.46], down: [-0.06, 0.24] };
    tour.due = tour.knows = false;
    tour.t = 0;
    tour.y = scrollY;
    hand.className = "hand" + (coarse.matches ? " dot" : "");
    wake();
  }
  /* one frame of the show: where the hand is, and what it holds */
  function tourStep(dt) {
    var t = tour.t += dt, k = tour.pick, c = k.c, s = c.size, p = c.pts[k.j], x = p.x, y = p.y, a = 1;
    if (t < D.come) { var q = 1 - ease(t / D.come); x += q * s * 0.9; y += q * s * 0.55; a = ease(t / 0.4); }
    p.el.classList.toggle("hot", t > D.come * 0.7 && t < D.drop);
    hand.classList.toggle("grip", t > D.grab - 0.12 && t < D.drop);
    if (t >= D.grab && t < D.drop) {
      if (!held) hold(c, k.j, chains.indexOf(c), p.el);
      held.ghost = true;
      var u = ease((t - D.grab) / (D.up - D.grab)), v = ease((t - D.stay) / (D.down - D.stay));
      held.x = p.hx + s * (k.up[0] * u + (k.down[0] - k.up[0]) * v);
      held.y = p.hy + s * (k.up[1] * u + (k.down[1] - k.up[1]) * v);
      x = held.x;
      y = held.y;
      tour.lx = x;
      tour.ly = y;
    } else if (t >= D.drop) {
      if (held) { free(); loosen(); }
      var g = ease((t - D.drop - 0.1) / (D.gone - D.drop - 0.1));
      x = tour.lx + g * s * 0.8;
      y = tour.ly + g * s * 0.45;
      a = 1 - g;
    }
    place(x, y, a);
    if (t >= D.gone) {
      tour.t = -1;
    }
  }
  function place(x, y, a) {
    hand.style.transform = "translate(" + x + "px," + (y + box.y) + "px)";
    hand.style.opacity = a;
  }
  /* Stop at once. A pull that had not begun is still owed */
  function halt() {
    clearTimeout(tour.timer);
    if (tour.t < 0) return;
    if (tour.t > D.grab) loosen();
    else { tour.due = true; tour.turn--; }
    tour.t = -1;
    hand.style.opacity = 0;
    hand.classList.remove("grip");
    each(function (p) { p.el.classList.remove("hot"); });
    if (held && held.ghost) free();
    wake();
  }
  /* the visitor moved a joint: nothing more to show until they come back another time */
  function learned() {
    halt();
    tour.due = false;
    if (tour.knows) return;
    tour.knows = true;
    tour.loose = felt = false;
    hand.style.opacity = 0;
    each(function (p) { p.ox = p.oy = 0; p.el.classList.remove("loose"); p.el.style.removeProperty("--near"); });
  }
  /* without motion: the hand is simply drawn next to the loose joint */
  function sign() {
    var p = end(chains[chains.length - 1]);
    tour.knows = false;
    loosen();
    hand.className = "hand sign";
    place(p.x + Math.min(12, p.hx * 0.02), p.y + 14, 1);
  }
  /* joints near the pointer grow and lean toward it */
  var felt = false;
  function feel(e) {
    if (tour.knows || held || e.pointerType === "touch") return;
    var r = rig.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top - box.y, any = false;
    each(function (p, i, c) {
      var dx = mx - p.hx, dy = my - p.hy, d = Math.hypot(dx, dy), R = Math.max(110, c.size * 1.15), n = ease(1 - d / R), lean = still.matches ? 0 : n * Math.min(1, c.size * 0.07 / (d || 1));
      any = any || n > 0;
      if (!n && !felt) return;
      p.el.style.setProperty("--near", n.toFixed(2));
      p.ox = dx * lean;
      p.oy = dy * lean;
    });
    if ((any || felt) && !still.matches) wake();
    felt = any;
  }

  function draw() {
    var xf = new Float32Array(96), root = new Float32Array(48), n = 0;
    chains.forEach(function (c) {
      for (var i = 0; i < c.pts.length - 1; i++) {
        var a = c.pts[i], b = c.pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, x = dx / d, y = dy / d;
        xf.set([x, y, a.x, a.y], n * 4);
        root.set([a.hx, a.hy], n * 2);
        n++;
        var t = Math.min(c.size * 0.055, 12), g = d * 0.16;
        c.shapes[i].setAttribute("d", "M" + a.x + " " + a.y + "L" + (a.x + x * g - y * t) + " " + (a.y + y * g + x * t) + "L" + b.x + " " + b.y + "L" + (a.x + x * g + y * t) + " " + (a.y + y * g - x * t) + "Z");
      }
      c.pts.forEach(function (p) {
        p.el.style.left = p.x + "px";
        p.el.style.top = p.y + box.y + "px";
      });
    });
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.size, W, H);
    gl.uniform4fv(U.xf, xf);
    gl.uniform2fv(U.root, root);
    if (held) { gl.uniform1f(U.held, held.j); gl.uniform1f(U.heldChain, held.ci); }
    gl.uniform1f(U.show, show);
    if (held) gl.uniform1f(U.only, held.ghost ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }

  function frame(now) {
    var raw = Math.max(0.001, (now - last) / 1000), dt = Math.min(0.032, raw), moving;
    last = now;
    if (still.matches && !held) {
      settle();
      show = 0;
      moving = 0;
      quiet = 9;
    } else {
      if (tour.t >= 0) tourStep(Math.min(0.06, raw));
      step(dt / 2);
      moving = step(dt / 2);
      show += ((held ? 1 : 0) - show) * Math.min(1, dt * (held ? 14 : 5));
    }
    quiet = moving > 0.02 || tour.t >= 0 || Math.abs((held ? 1 : 0) - show) > 0.01 ? 0 : quiet + 1;
    if (quiet < 8) { draw(); requestAnimationFrame(frame); return; }
    show = held ? 1 : 0;
    if (!held && !felt) settle();
    draw();
    running = false;
  }
  function wake() {
    if (running) return;
    running = true;
    quiet = 0;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function start() {
    var h1 = getComputedStyle(title);
    document.fonts.load("600 " + h1.fontSize + " " + h1.fontFamily).catch(function () {}).then(function () { return document.fonts.ready; }).then(function () {
      rig.append(canvas, svg, group);
      build();
      rig.append(hand);
      if (still.matches) sign();
      addEventListener("pointermove", feel, { passive: true });
      document.documentElement.addEventListener("mouseleave", function () { feel({ clientX: -9999, clientY: -9999 }); });
      addEventListener("scroll", function () { if (tour.t >= 0 && Math.abs(scrollY - tour.y) > 30) { halt(); queue(1500); } }, { passive: true });
      /* A joint taken with the keyboard stops the show. The browser also gives the focus back to a joint when the window
         comes back: that is not the keyboard */
      group.addEventListener("focusin", function (e) {
        var again = e.target === lastJoint && (tour.off || performance.now() - backAt < 200);
        lastJoint = e.target;
        if (taking || again) return;
        byKeys = true;
        halt();
        tour.due = false;
      });
      group.addEventListener("focusout", function () { setTimeout(function () { if (tour.due) queue(1000); }); });
      /* Another window or tab, and back. One return can bring several of these events: the first one counts */
      function leave() { halt(); if (!video()) tour.off = true; }
      function enter() { if (document.hidden) return; if (tour.off) { tour.off = false; back(); } else if (tour.due && tour.t < 0) queue(1000); }
      addEventListener("blur", leave);
      addEventListener("focus", enter);
      addEventListener("pageshow", enter);
      document.addEventListener("visibilitychange", function () { if (document.hidden) leave(); else enter(); });
      if ("IntersectionObserver" in window) new IntersectionObserver(function (E) {
        var seen = E[E.length - 1].intersectionRatio;
        tour.near = seen > 0.7;
        if (!seen) tour.gone = true;
        if (!tour.near) halt();
        else if (tour.gone) { tour.gone = false; back(); }
        else queue(900);
      }, { threshold: [0, 0.7] }).observe(title);
      rig.classList.add("on");
      var width = rig.clientWidth;
      addEventListener("resize", function () {
        if (rig.clientWidth === width) return;
        width = rig.clientWidth;
        halt();
        held = null;
        build();
        if (still.matches && !tour.knows) sign();
        queue(1500);
      });
    });
  }
  canvas.addEventListener("webglcontextlost", function () { rig.classList.remove("on"); [canvas, svg, group, hand].forEach(function (el) { el.remove(); }); });
  start();
})();
