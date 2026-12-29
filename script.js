/* One figure: the page script. The outliner, the notes on the pictures, the videos and the door to the boss fights. */
(function () {
var root = document.documentElement, $ = function (q) { return document.querySelector(q); }, all = function (q) { return [].slice.call(document.querySelectorAll(q)); };
root.classList.add("js");

/* ---------- outliner: marks where you are, opens on small screens, shows works by topic ---------- */
var side = $(".side"), toggle = $(".toggle"), rows = all(".tree a");
function open(on) { side.classList.toggle("open", on); toggle.setAttribute("aria-expanded", on); }
toggle.addEventListener("click", function () { open(!side.classList.contains("open")); });
side.addEventListener("keydown", function (e) { if (e.key === "Escape" && side.classList.contains("open")) { open(false); toggle.focus(); } });
document.addEventListener("click", function (e) { if (side.classList.contains("open") && !side.contains(e.target)) open(false); });
$(".tree").addEventListener("click", function (e) { if (e.target.closest("a")) open(false); });
var only = all("[data-only]"), works = all("[data-topic]");
function isolate(topic) {
  var n = 0;
  works.forEach(function (w) { var on = !topic || w.dataset.topic === topic; w.hidden = !on; n += on; rows.forEach(function (r) { if (r.hash === "#" + w.id) r.parentNode.hidden = !on; }); });
  only.forEach(function (q) { q.value = topic; q.classList.toggle("set", !!topic); }); $(".cnt").textContent = topic ? n + " of " + works.length + " works" : ""; mark();
}
/* the cards move to their new places. When they are not on the screen, the page goes to them first */
only.forEach(function (q) { q.addEventListener("change", function () {
  var t = q.value, g = $(".grid"), b = g.getBoundingClientRect(), seen = b.top < innerHeight * .6 && b.bottom > innerHeight * .4; open(false);
  if (seen && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    works.forEach(function (w) { w.style.viewTransitionName = "w-" + w.id; });
    document.startViewTransition(function () { isolate(t); }).finished.finally(function () { works.forEach(function (w) { w.style.viewTransitionName = ""; }); });
  } else { isolate(t); if (!seen) $("#work").scrollIntoView(); }
}); });
/* Work and Experience: opening the list also goes to that part of the page */
all("[data-goes]").forEach(function (s) { s.addEventListener("click", function () { if (!s.parentNode.open) document.getElementById(s.dataset.goes).scrollIntoView(); }); });
/* a link to a company opens its See more, so the words the link promised are in view */
function unfold() { var t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), d = t && t.matches(".co") && t.querySelector(".more"); if (d) d.open = true; }
addEventListener("hashchange", unfold); unfold();
/* the page grows a little while it loads: a link from another page is put right when everything is there, unless somebody has scrolled already */
var moved = false; ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (n) { addEventListener(n, function () { moved = true; }, { passive: true, once: true }); });
addEventListener("load", function () { var t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (t && !moved) t.scrollIntoView({ behavior: "instant" }); setTimeout(function () { root.classList.add("ready"); }, 200); });
var here = rows.filter(function (r) { return r.pathname === location.pathname && r.hash && document.getElementById(r.hash.slice(1)) && !r.closest(".wk"); }).map(function (r) { return { row: r, el: document.getElementById(r.hash.slice(1)) }; }), current;
if ($(".wk")) here.push({ row: $(".wk summary"), el: $("#work") });
function mark() {
  var best = null, line = innerHeight * .4;
  here.forEach(function (m) { var t = m.el.getBoundingClientRect().top; if (!m.el.hidden && t <= line && (!best || t > best.el.getBoundingClientRect().top)) best = m; });
  if (innerHeight + scrollY > root.scrollHeight - 4) best = here.filter(function (m) { return m.el.id === "contact"; })[0] || best;
  if (best === current) return;
  if (current) current.row.removeAttribute("aria-current");
  current = best; if (!best) { side.scrollTop = 0; return; }
  best.row.setAttribute("aria-current", "true");
  if (scrollY < 200) side.scrollTop = 0;
  var r = best.row.getBoundingClientRect(); if (innerWidth > 900 && (r.top < 40 || r.bottom > innerHeight - 40)) side.scrollTop += r.top - innerHeight / 2;
}
var due = 0; addEventListener("scroll", function () { if (!due) due = requestAnimationFrame(function () { due = 0; mark(); }); }, { passive: true }); mark();

/* ---------- phones show the first sentence about me, the rest comes with See more ---------- */
var see = $(".see"); if (see) see.addEventListener("click", function () { var on = see.parentNode.classList.toggle("all"); see.textContent = on ? "See less" : "See more"; see.setAttribute("aria-expanded", on); });

/* ---------- notes on the pictures: on from the start, and each picture is marked once, when it comes into view. Off stays off until the tab is closed ---------- */
var sw = all("[data-notes]"), calm = matchMedia("(prefers-reduced-motion: reduce)");
function draw(p) { if (calm.matches || !Element.prototype.animate) return; var t = 100;
  p.querySelectorAll(".ink g").forEach(function (g) { var n = p.querySelector('.notes li[data-n="' + g.dataset.n + '"]');
    g.querySelectorAll("path").forEach(function (q) { q.animate([{ strokeDasharray: "0 1.2" }, { strokeDasharray: "1.2 0" }], { duration: 620, delay: t, easing: "cubic-bezier(.5,.05,.3,1)", fill: "backwards" }); t += 380; });
    if (n) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: t, fill: "backwards" }); t += 160; }); }
var io = "IntersectionObserver" in window && new IntersectionObserver(function (E) { E.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); e.target.classList.remove("unmarked"); draw(e.target); } }); }, { threshold: .3 });
function label(on) { sw.forEach(function (q) { q.setAttribute("aria-pressed", on); q.querySelector("b").textContent = on ? "on" : "off"; }); }
/* a picture waits without its notes until it is seen, so they never show, vanish and draw themselves again */
function watch(on) { if (io) all(".marked").forEach(function (p) { io.unobserve(p); p.classList.toggle("unmarked", on && !calm.matches); if (on) io.observe(p); }); }
sw.forEach(function (b) { b.addEventListener("click", function () { var on = root.classList.toggle("notes-on"); label(on); watch(on); try { sessionStorage.setItem("notes", on ? "on" : "off"); } catch (e) {} }); });
label(root.classList.contains("notes-on")); watch(root.classList.contains("notes-on"));

/* ---------- videos: a local picture first. A click puts the YouTube player in the same box, one at a time, and nothing is asked of YouTube before that.
   YouTube refuses to play inside a page opened from disk, so there the link opens a new tab, as it does without scripts ---------- */
var now = null, inPlace = /^https?:$/.test(location.protocol);
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
function stopVideo(back) {
  if (!now) return; var v = now; now = null;
  v.done(); v.frame.remove(); v.bar.remove(); if (v.cover) { v.link.removeAttribute("aria-current"); v.link.querySelector(".go").firstChild.data = "Play the credits"; } else v.link.hidden = false;
  v.mark.classList.remove("watching");
  if (back) v.link.focus({ preventScroll: true });
}
function playVideo(link) {
  if (now && now.link === link) { now.frame.focus({ preventScroll: true }); return; }
  stopVideo(false);
  var id = link.dataset.video, start = link.dataset.start, cover = link.closest(".games"), mark = cover || link.closest(".marked") || link.closest(".sheet"), pop = link.closest(".pop");
  var f = el("iframe", "player"), bar = el("p", "vbar"), shut = el("button", "", "Close video"), out = el("a", "", "Watch on YouTube");
  f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&playsinline=1&enablejsapi=1" + (start ? "&start=" + start : "");
  f.title = "Video: " + link.dataset.title; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write; web-share"; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin";
  shut.type = "button"; shut.append(el("span", "vh", ": " + link.dataset.title)); shut.addEventListener("click", function () { stopVideo(true); });
  out.href = link.href; out.target = "_blank"; out.rel = "noopener"; out.append(el("span", "vh", ": " + link.dataset.title + " (opens in a new tab)"));
  bar.append(shut, out);
  /* in a box as narrow as a cover YouTube leaves its own full screen button out, so the line under the covers has one */
  if (cover && f.requestFullscreen) { var full = el("button", "", "Full screen"); full.type = "button"; full.append(el("span", "vh", ": " + link.dataset.title)); full.addEventListener("click", function () { f.requestFullscreen().then(function () { f.focus({ preventScroll: true }); }, function () {}); }); shut.after(full); }
  now = { link: link, frame: f, bar: bar, mark: mark, cover: cover };
  /* the player lies in the box of the picture, beside the link and not inside it; the line with Close video goes into room that is empty already */
  if (cover) { link.setAttribute("aria-current", "true"); link.querySelector(".go").firstChild.data = "Playing"; link.after(f); cover.append(bar); }
  else { link.hidden = true; link.after(f); if (!pop) f.after(bar); }
  mark.classList.add("watching");
  /* YouTube can stay black for some seconds: say so until the player reports that it plays */
  var wait = el("p", "wait", "Loading the video"), late = setTimeout(done, 12000);
  function done() { clearTimeout(late); removeEventListener("message", heard); wait.remove(); }
  function heard(e) { if (e.source !== f.contentWindow) return; var d; try { d = JSON.parse(e.data); } catch (x) { return; } var i = d.info; if (d.event === "onError" || (d.event === "onStateChange" && i === 1) || (i && i.playerState === 1)) done(); }
  wait.setAttribute("role", "status"); f.after(wait); now.done = done; addEventListener("message", heard);
  f.addEventListener("load", function () { if (f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "https://www.youtube-nocookie.com"); });
  if (window.PLAY && window.PLAY.pause) window.PLAY.pause();
  if (!pop) f.focus({ preventScroll: true });   // in the popup the keys stay with the popup: Escape closes it, the arrows change the work
  /* on a phone a cover can stand half outside its row: the row, never the page, moves until it is whole */
  if (cover) { var row = cover.querySelector(".covers"), r = f.getBoundingClientRect(), b = row.getBoundingClientRect(), pad = parseFloat(getComputedStyle(row).paddingLeft), by = r.left < b.left ? r.left - b.left - pad : r.right > b.right ? r.right - b.right + pad : 0;
    if (by) row.scrollBy({ left: by, behavior: calm.matches ? "instant" : "smooth" }); }
}
/* ---------- the works: a click on a card opens the popup and plays the video there. A name in the outliner, the arrows and a link from another page show the picture with its notes first ---------- */
var pop = $(".pop"), cur = null, silent = false;
function work(hash) { return works.filter(function (w) { return hash === "#" + w.id; })[0]; }
function show(w, now) {
  stopVideo(false); cur = w; var c = w.cloneNode(true), h = c.querySelector("h3"), v = c.querySelector(".video"), m = c.querySelector(".marked"), i = c.querySelector("img"), li, a;
  c.removeAttribute("id"); c.hidden = false; c.style.viewTransitionName = ""; h.textContent = h.textContent; h.id = "pop-name"; if (m) m.classList.remove("unmarked"); if (i) { i.sizes = "(min-width:1100px) 62vw, 100vw"; i.loading = "eager"; if (i.width / i.height > 3) i.className = "long"; }
  if (v) { v.href = w.dataset.tube; li = el("li"); a = el("a", "", "Watch on YouTube"); a.href = v.href; a.target = "_blank"; a.rel = "noopener"; a.append(el("span", "vh", " (opens in a new tab)")); li.append(a); var l = c.querySelector(".links"); if (!l) { l = el("ul", "links"); c.querySelector(".b").append(l); } l.append(li); }
  pop.querySelector(".pin").replaceChildren(c); pop.scrollTop = 0; var L = list(); pop.querySelector(".pbar p").textContent = L.indexOf(w) + 1 + " of " + L.length;
  if (!pop.open) pop.showModal(); pop.focus({ preventScroll: true });
  if (v && now && inPlace) playVideo(v); else if (m && root.classList.contains("notes-on")) draw(m);
}
function list() { return cur.hidden ? works : works.filter(function (w) { return !w.hidden; }); }
/* each work has its own address, so it can be sent to somebody, and Back on a phone closes the popup */
function enter(w, now) { history.pushState({ pop: 1 }, "", "#" + w.id); show(w, now); }
function step(by) { var L = list(), w = L[(L.indexOf(cur) + by + L.length) % L.length]; history.replaceState(history.state, "", "#" + w.id); show(w, false); }
if (pop && pop.showModal) {
  works.forEach(function (w) { var h = w.querySelector("h3"), v = w.querySelector(".video"), a = el("a", "open", h.textContent); a.href = "#" + w.id; h.replaceChildren(a); if (v) { w.dataset.tube = v.href; v.removeAttribute("href"); } });
  document.addEventListener("click", function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; var a = e.target.closest("a"); if (!a) return;
    if (a.dataset.video && pop.contains(a)) { if (inPlace) { e.preventDefault(); playVideo(a); } return; }
    var w = a.getAttribute("href") && a.getAttribute("href").charAt(0) === "#" && work(a.hash); if (w) { e.preventDefault(); enter(w, a.classList.contains("open")); } });
  pop.querySelector(".prev").addEventListener("click", function () { step(-1); }); pop.querySelector(".next").addEventListener("click", function () { step(1); });
  pop.querySelector(".shut").addEventListener("click", function () { pop.close(); });
  pop.addEventListener("click", function (e) { if (e.target === pop) { var b = pop.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) pop.close(); } });
  pop.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); } });
  pop.addEventListener("close", function () { stopVideo(false); pop.querySelector(".pin").replaceChildren(); var a = cur && !cur.hidden && cur.querySelector(".open"); if (a) a.focus({ preventScroll: true });
    if (!silent) { if (history.state && history.state.pop) history.back(); else history.replaceState(null, "", location.pathname + location.search); } silent = false; });
  addEventListener("popstate", function () { var w = work(location.hash); if (w) show(w, false); else if (pop.open) { silent = true; pop.close(); } });
  if (work(location.hash)) show(work(location.hash), false);
}
if (inPlace) all("a[data-video]:not([data-topic] a)").forEach(function (link) {
  var t = link.querySelector(".vh"); if (t) t.textContent = t.textContent.replace(", on YouTube (opens in a new tab)", ", plays on this page");
  link.addEventListener("click", function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); playVideo(link); });
});

/* ---------- short silent clips: each loads a little before it is seen, plays while it is in view and stops when it is not.
   With reduced motion nothing starts by itself. Without scripts the clip keeps the controls of the browser ---------- */
function clip(box) {
  var V = [].slice.call(box.querySelectorAll("video")), B = [].slice.call(box.querySelectorAll(".lb button")), cur = V[0], want = cur, still = calm.matches, seen = false, pp = el("button", "pp");
  function say() { pp.textContent = still ? "Play" : "Pause"; pp.append(el("span", "vh", ": " + box.dataset.clip)); }
  function run() { if (seen && !still) { load(cur); var p = cur.play(); if (p) p.catch(function () { if (cur.error || !cur.paused) return; if (!document.hidden && seen) { still = true; say(); } }); } else cur.pause(); }
  /* phones and slow lines get the small copy of each clip */
  var net = navigator.connection || {}; if (Math.min(innerWidth, innerHeight) < 600 || innerWidth < 900 || net.saveData || net.downlink < 2.5) V.forEach(function (v) { v.dataset.src = v.dataset.src.replace(".mp4", "-s.mp4"); if (v.getAttribute("src")) v.src = v.dataset.src; });
  V.forEach(function (v) { v.controls = false; v.muted = true; v.classList.toggle("up", v === cur); v.addEventListener("click", function () { pp.click(); }); });
  pp.type = "button"; pp.addEventListener("click", function () { still = !still; say(); run(); }); say(); V[0].parentNode.append(pp);
  /* on a slow line the clips share the download: one that is far off the screen gives its place up and goes on from the same moment later,
     and when the clip on the screen is all here its other layers come one at a time, so a button answers at once */
  function whole(v) { return v.duration && v.buffered.length && v.buffered.end(v.buffered.length - 1) > v.duration - .25; }
  function load(v) { v.preload = "auto"; if (v.getAttribute("src")) return; v.src = v.dataset.src; var t = +v.dataset.at || 0; delete v.dataset.at; if (t) v.addEventListener("loadedmetadata", function () { v.currentTime = t; }, { once: true }); }
  function drop(v) { if (!v.getAttribute("src") || whole(v)) return; if (v === cur && v.currentTime) v.dataset.at = v.currentTime; v.removeAttribute("src"); v.load(); }
  var eager = !box.closest(".hero"); /* the opening clip waits for a first tap, so a short visit stays light */
  function warm() { if (!eager || !seen || still || want !== cur || (navigator.connection || {}).saveData) return; for (var i = 0, L = [cur].concat(V); i < L.length; i++) if (!whole(L[i])) { load(L[i]); return; } }
  V.forEach(function (v) { ["progress", "canplaythrough", "suspend"].forEach(function (n) { v.addEventListener(n, warm); }); });
  /* the old layer stays up until the new one stands at the same moment. If that moment is not here in under a second,
     the new layer starts with what it has, and the old one leaves the line to it */
  function here(v, t) { for (var i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t && v.buffered.end(i) >= Math.min(t + .3, v.duration - .1)) return true; return false; }
  function meet(v, n) { if (want !== v || cur === v || v.readyState < 2) return; if (here(v, cur.currentTime)) swap(v); else if (n > 7) show(v); else setTimeout(function () { meet(v, n + 1); }, 100); }
  function show(v) { var old = cur; cur = v; v.classList.add("up"); old.classList.remove("up"); old.pause(); box.classList.remove("busy"); drop(old); run(); warm(); }
  function swap(v, again) {
    if (want !== v || cur === v) return; v.currentTime = cur.currentTime + (again ? .03 : 0);
    v.addEventListener("seeked", function () { if (want !== v || cur === v) return; if (!again && !cur.paused && Math.abs(v.currentTime - cur.currentTime) > .05) { swap(v, true); return; } show(v); }, { once: true });
  }
  function press(v) { want = v; box.classList.toggle("busy", v !== cur); B.forEach(function (q) { var on = q.dataset.layer === v.dataset.layer; q.setAttribute("aria-pressed", on); if (on) box.querySelector(".told").textContent = q.dataset.told; }); }
  B.forEach(function (b) { b.addEventListener("click", function () {
    var v = V.filter(function (q) { return q.dataset.layer === b.dataset.layer; })[0]; eager = true; press(v); if (v === cur) return;
    V.forEach(function (q) { if (q !== v && q !== cur) drop(q); });
    if (v.readyState >= 2) { meet(v, 0); return; }
    v.addEventListener("loadeddata", function () { meet(v, 0); }, { once: true });
    v.addEventListener("error", function () { v.removeAttribute("src"); if (want === v) press(cur); }, { once: true });
    load(v);
  }); });
  /* the pose weights under a clip follow it: a line on the curves, and a light by each name */
  var T = box.dataset.weights && document.getElementById(box.dataset.weights);
  if (T) { var R = [].slice.call(T.querySelectorAll("[data-w]")).map(function (r) { return { row: r, w: r.dataset.w.split(" ") }; });
    var follow = function () { var t = cur.duration ? Math.min(1, cur.currentTime / cur.duration) : 0; T.style.setProperty("--t", t); R.forEach(function (r) { r.row.style.setProperty("--w", r.w[Math.round(t * (r.w.length - 1))] / 100); }); if (!cur.paused) requestAnimationFrame(follow); };
    V.forEach(function (v) { v.addEventListener("play", follow); v.addEventListener("seeked", follow); }); T.classList.add("live"); follow(); }
  if (!("IntersectionObserver" in window)) { seen = true; run(); return; }
  new IntersectionObserver(function (E) { if (E[E.length - 1].isIntersecting) load(cur); else { if (want !== cur) press(cur); V.forEach(drop); } }, { rootMargin: "500px 0px" }).observe(box);
  new IntersectionObserver(function (E) { seen = E[E.length - 1].isIntersecting; run(); warm(); }, { threshold: .25 }).observe(box);
}
all("[data-clip]").forEach(clip);

/* ---------- the figure and the cloth load a little before they come into view ---------- */
var got = {};
function load(f) { return got[f] || (got[f] = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = f; s.onload = ok; s.onerror = function () { got[f] = null; s.remove(); no(); }; document.head.append(s); })); }
/* a file that does not arrive, as on a weak phone connection, is asked for again a few times */
function fetchIt(f, then, left) { load(f).then(then, function () { if (left) setTimeout(function () { fetchIt(f, then, left - 1); }, 1500 * (5 - left)); }); }
function near(q, f, then) { var el = $(q); if (!el) return; if (!("IntersectionObserver" in window)) { fetchIt(f, then, 4); return; } var o = new IntersectionObserver(function (E) { if (E.some(function (e) { return e.isIntersecting; })) { o.disconnect(); fetchIt(f, then, 4); } }, { rootMargin: "1100px 0px" }); o.observe(el); }
near("[data-stage]", "figure.js"); near("#play .view", "cloth.js", function () { if (window.PLAY && window.PLAY.playing && window.CLOTH) window.CLOTH.lift(); });

/* ---------- the boss fights: nothing of the game is loaded before a button is pressed, and each fight only when it is chosen ---------- */
var play = $("#play"); if (!play) return;
var modes = all("[data-mode-go]"), turn = 0, away = false;
/* the picture of the chosen boss grows until it fills the stage, while the curtain is drawn all the way to the sides. Says when it is done */
var scenes = play.querySelector(".behind");
function fit(m) {
  var W = scenes.clientWidth, H = scenes.clientHeight, k = Math.max(H / 917, W / 2000), at = { giant: .735, mason: .645, swordsman: .695 }[m], x = Math.min(0, Math.max(W - 2000 * k, W * .62 - at * 2000 * k)), st = scenes.style;
  st.setProperty("--h", 917 * k + "px"); st.setProperty("--w", x + "px"); st.setProperty("--t", (H - 917 * k) * .8 + "px");
}
function pick(m) {
  function choose() { [].forEach.call(scenes.children, function (d) { d.classList.toggle("sel", d.dataset.boss === m); }); }
  if (!m) { scenes.classList.remove("pick"); choose(); return Promise.resolve(); }
  fit(m); scenes.classList.add("pick"); void scenes.offsetWidth; choose();
  if (window.CLOTH.part) window.CLOTH.part(true);
  return new Promise(function (ok) { setTimeout(ok, calm.matches ? 0 : 1000); });
}
function unpick() { turn++; if (scenes.classList.contains("pick") && !(window.PLAY && window.PLAY.playing)) { pick(""); if (window.CLOTH && window.CLOTH.part) window.CLOTH.part(false); } }
modes.forEach(function (b) { b.addEventListener("click", function () { var m = b.dataset.modeGo, n = ++turn, say = play.querySelector(".say"), grown = Promise.resolve(); say.textContent = "Loading";
  if (window.CLOTH && !(window.PLAY && window.PLAY.playing)) { var v = play.querySelector(".view"), q = v.getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight) v.scrollIntoView({ block: "center", behavior: calm.matches ? "instant" : "smooth" }); grown = pick(m); }
  load("play.js").then(function () { return load("fighter.js"); }).then(function () { return load(m + ".js"); }).then(function () { return grown; }).then(function () { if (n !== turn) return;
    window.PLAY.began = function () { stopVideo(false); };
    window.PLAY.left = function (was) { modes.forEach(function (q) { q.removeAttribute("aria-current"); }); pick(""); if (window.CLOTH) window.CLOTH.lower(); if (away) return; var q = play.querySelector('[data-mode-go="' + was + '"]'); if (q) q.focus({ preventScroll: true }); };
    modes.forEach(function (q) { if (q === b) q.setAttribute("aria-current", "true"); else q.removeAttribute("aria-current"); });
    if (window.CLOTH) window.CLOTH.lift(); stopVideo(false); window.PLAY.start(m); fit(m);   // the stage may be taller in a fight
  }).catch(function () { if (n === turn) { unpick(); say.textContent = "The stage could not load. Please try again."; } }); }); });
/* a link to another part of the page leaves the fight before the browser scrolls, and keeps the focus. A fight that is still loading does not start any more */
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a[href^='#']"); if (!a || a.dataset.stub !== undefined || play.contains(a) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  unpick(); var say = play.querySelector(".say"); if (say.textContent === "Loading") say.textContent = "";
  if (window.PLAY && window.PLAY.playing) { away = true; try { window.PLAY.quit(); } finally { away = false; } }
}, true);
})();
