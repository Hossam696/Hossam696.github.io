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
var only = $(".only select"), works = all("[data-topic]");
function isolate(topic) {
  var n = 0;
  works.forEach(function (w) { var on = !topic || w.dataset.topic === topic; w.hidden = !on; n += on; rows.forEach(function (r) { if (r.hash === "#" + w.id) r.classList.toggle("off", !on); }); });
  only.value = topic; $(".only output").textContent = topic ? n + " of " + works.length + " works" : ""; mark();
}
if (only) {
  only.addEventListener("change", function () { isolate(only.value); });
  /* a link to a hidden work brings all of them back first */
  document.addEventListener("click", function (e) { var a = e.target.closest("a[href^='#']"), w = a && document.getElementById(a.hash.slice(1)); if (w && w.hidden) isolate(""); }, true);
}
/* a link to a company opens its See more, so the words the link promised are in view */
function unfold() { var t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), d = t && t.matches(".co") && t.querySelector(".more"); if (d) d.open = true; }
addEventListener("hashchange", unfold); unfold();
/* the page grows a little while it loads: a link from another page is put right when everything is there, unless somebody has scrolled already */
var moved = false; ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (n) { addEventListener(n, function () { moved = true; }, { passive: true, once: true }); });
addEventListener("load", function () { var t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (t && !moved) t.scrollIntoView({ behavior: "instant" }); });
var here = rows.filter(function (r) { return r.pathname === location.pathname && r.hash && document.getElementById(r.hash.slice(1)); }).map(function (r) { return { row: r, el: document.getElementById(r.hash.slice(1)) }; }), current;
function mark() {
  var best = null, line = innerHeight * .4;
  here.forEach(function (m) { var t = m.el.getBoundingClientRect().top; if (!m.el.hidden && t <= line && (!best || t > best.el.getBoundingClientRect().top)) best = m; });
  if (innerHeight + scrollY > root.scrollHeight - 4) best = here[here.length - 1];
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
  var id = link.dataset.video, start = link.dataset.start, cover = link.closest(".games"), mark = cover || link.closest(".marked") || link.closest(".sm");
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
  else { link.hidden = true; link.after(f, bar); }
  mark.classList.add("watching");
  /* YouTube can stay black for some seconds: say so until the player reports that it plays */
  var wait = el("p", "wait", "Loading the video"), late = setTimeout(done, 12000);
  function done() { clearTimeout(late); removeEventListener("message", heard); wait.remove(); }
  function heard(e) { if (e.source !== f.contentWindow) return; var d; try { d = JSON.parse(e.data); } catch (x) { return; } var i = d.info; if (d.event === "onError" || (d.event === "onStateChange" && i === 1) || (i && i.playerState === 1)) done(); }
  wait.setAttribute("role", "status"); f.after(wait); now.done = done; addEventListener("message", heard);
  f.addEventListener("load", function () { if (f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "https://www.youtube-nocookie.com"); });
  if (window.PLAY && window.PLAY.pause) window.PLAY.pause();
  f.focus({ preventScroll: true });
  /* on a phone a cover can stand half outside its row: the row, never the page, moves until it is whole */
  if (cover) { var row = cover.querySelector(".covers"), r = f.getBoundingClientRect(), b = row.getBoundingClientRect(), pad = parseFloat(getComputedStyle(row).paddingLeft), by = r.left < b.left ? r.left - b.left - pad : r.right > b.right ? r.right - b.right + pad : 0;
    if (by) row.scrollBy({ left: by, behavior: calm.matches ? "instant" : "smooth" }); }
}
if (inPlace) all("a[data-video]").forEach(function (link) {
  var t = link.querySelector(".vh"); if (t) t.textContent = t.textContent.replace(", on YouTube (opens in a new tab)", ", plays on this page");
  link.addEventListener("click", function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); playVideo(link); });
});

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
