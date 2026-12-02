const $ = (id) => document.getElementById(id);
const zoneColors = ["#4f9eff", "#a78bfa", "#2dd4bf", "#f472b6", "#fbbf24", "#4ade80", "#f87171", "#60a5fa", "#c084fc", "#34d399", "#fb923c", "#e879f9", "#38bdf8", "#facc15"];
const accents = ["#3584e4", "#2190a4", "#3a944a", "#c88800", "#ed5b00", "#e62d42", "#d56199", "#9141ac", "#6f8396"];
const full = ["brightness", "step", "size", "delay", "color1", "color2", "color3"];
const vis = {
  "Off": [], "Solid": ["brightness", "color1", "color3"], "Breath": ["brightness", "step", "delay", "color1", "color3"],
  "Scanning": ["brightness", "step", "size", "delay", "color1", "color3"], "Rainbow": ["brightness", "step", "delay", "color3"],
  "Rainbow cycle": ["brightness", "step", "size", "delay", "color3"], "Meteor": full,
  "Shake": ["brightness", "step", "size", "delay", "color1", "color3"], "Slowly wipe": full, "Color wipe": full,
  "Rainbow strip": ["brightness", "step", "size", "delay", "color3"], "Rainbow strip l": ["brightness", "step", "size", "delay", "color3"],
  "Wave": ["brightness", "step", "size", "delay", "color1", "color3"], "Sunny": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Pull flower": ["brightness", "step", "size", "delay", "color1", "color3"], "Bullets": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Sequence": ["brightness", "step", "size", "delay", "color1", "color3"], "ColorFromPalette": ["brightness", "step", "size", "delay", "color3"],
  "Light up": ["brightness", "step", "color1"],
};
const sliders = [["brightness", "Brightness", 0, 100, "%"], ["step", "Speed", 1, 10, ""], ["size", "Size", 0, 50, ""], ["delay", "Delay", 0, 8, ""]];
const colorNames = ["Color", "Second", "Background"];
const pages = {
  device: ["Device", "Your Nollie16 and what it's running"],
  lighting: ["Lighting", "Effects the controller runs on its own"],
  startup: ["Startup", "What plays when the PC turns on"],
  ports: ["Ports", "LEDs on each of the 16 outputs"],
  settings: ["Settings", "Appearance and controller"],
};

let api = null;
const st = { data: null, assets: { fx: {} }, prefs: { theme: "system", accent: accents[0], warmth: 25 }, dirty: new Set(), sel: { canvases: 0, start: 0 } };

function icon(name, cls = "i") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("class", cls);
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", "#i-" + name);
  s.appendChild(u);
  return s;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function toast(text) {
  const t = el("div", "toast", text);
  $("toasts").appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 250); }, 2400);
}

function ok(r) {
  if (!r.ok) { toast(r.error); setConn(false, r.error); }
  return r.ok;
}

function dirty(key) {
  st.dirty.add(key);
  $("saveBtn").disabled = false;
}

function setConn(on, sub) {
  $("dot").className = "dot" + (on ? " ok" : "");
  $("connText").textContent = on ? "Connected" : "Offline";
  $("connSub").textContent = sub || "";
}

function applyTheme() {
  const t = st.prefs.theme === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : st.prefs.theme;
  document.documentElement.dataset.theme = t;
  document.documentElement.style.setProperty("--accent", st.prefs.accent);
  document.documentElement.style.colorScheme = t;
  $("themeBtn").replaceChildren(icon(t === "dark" ? "sun" : "moon"));
  $("themeSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === st.prefs.theme));
  $("accents").querySelectorAll(".acc").forEach((b) => b.classList.toggle("on", b.dataset.v === st.prefs.accent));
}

function setPrefs(p) {
  Object.assign(st.prefs, p);
  applyTheme();
  if (api) api.setPrefs(st.prefs);
}

let current = null;
function moveInd(animate = true) {
  const a = document.querySelector(".nav-item.active"), ind = document.querySelector(".nav-ind");
  if (!a || !ind) return;
  const sb = document.querySelector(".sidebar").getBoundingClientRect(), r = a.getBoundingClientRect();
  if (!animate) ind.style.transition = "none";
  ind.style.transform = `translateY(${r.top - sb.top}px)`;
  ind.style.height = r.height + "px";
  if (animate) { ind.classList.remove("squash"); void ind.offsetWidth; ind.classList.add("squash"); }
  else requestAnimationFrame(() => { ind.style.transition = ""; });
}

function stagger(root) {
  root.querySelectorAll(".panel, .tile, .hero, .port").forEach((e, i) => e.style.setProperty("--n", i));
}

function go(page) {
  if (page === current) return;
  const first = current === null;
  current = page;
  document.querySelectorAll(".nav-item").forEach((x) => x.classList.toggle("active", x.dataset.page === page));
  document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + page));
  stagger($("page-" + page));
  moveInd(!first);
  const h = $("header");
  if (first) { $("title").textContent = pages[page][0]; $("subtitle").textContent = pages[page][1]; return; }
  h.classList.add("swap");
  setTimeout(() => { $("title").textContent = pages[page][0]; $("subtitle").textContent = pages[page][1]; h.classList.remove("swap"); }, 160);
}

function ripple(e) {
  const t = e.target.closest("button, .zone-item, .fx, .chip, .tile, .acc, .color-pill");
  if (!t || t.disabled) return;
  t.classList.add("rip");
  const r = t.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2;
  const d = document.createElement("span");
  d.className = "ripple";
  d.style.width = d.style.height = size + "px";
  d.style.left = e.clientX - r.left - size / 2 + "px";
  d.style.top = e.clientY - r.top - size / 2 + "px";
  t.appendChild(d);
  setTimeout(() => d.remove(), 600);
}

function fxImg(name) {
  return st.assets.fx[name] ? `url("${st.assets.fx[name]}")` : "none";
}

function slider(z, [key, label, min, max, unit], onChange) {
  const row = el("div", "slider-row");
  const lab = el("label");
  const name = el("span", "", label), val = el("b");
  lab.append(name, val);
  const inp = el("input");
  inp.type = "range"; inp.min = min; inp.max = max;
  inp.value = Math.min(max, Math.max(min, z[key]));
  const paint = () => { val.textContent = inp.value + unit; inp.style.setProperty("--p", ((inp.value - min) / (max - min)) * 100 + "%"); };
  inp.oninput = () => { z[key] = +inp.value; paint(); onChange(); };
  smooth(inp);
  paint();
  row.append(lab, inp);
  row.dataset.key = key;
  return row;
}

function smooth(inp) {
  inp.addEventListener("pointerdown", (e) => {
    const r = inp.getBoundingClientRect(), thumb = 26;
    const pos = (+inp.value - inp.min) / (inp.max - inp.min) * (r.width - thumb) + r.left + thumb / 2;
    if (Math.abs(e.clientX - pos) > thumb) return;
    inp.classList.add("drag");
  });
  inp.addEventListener("input", () => { if (inp.matches(":active")) inp.classList.add("drag"); });
}

const custom = { secs: 6, sel: "stackpop", c1: "#ff8c42", c2: "#ffd6a8", list: [], previews: {}, posters: {}, canvases: {}, hover: null, frame: 0 };

function poster(fr) {
  let best = 0, bi = 0;
  fr.forEach((c, i) => {
    let s = 0;
    for (let k = 0; k < c.length; k += 6) s += parseInt(c.substr(k, 2), 16) + parseInt(c.substr(k + 2, 2), 16) + parseInt(c.substr(k + 4, 2), 16);
    if (s > best) { best = s; bi = i; }
  });
  return fr[Math.min(fr.length - 1, Math.round(bi * 0.85 + (fr.length - 1) * 0.15))];
}

function drawRing(g, cx, cy, rad, colors, off, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const c = "#" + colors.substr((off + i) * 6, 6);
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    g.shadowColor = c; g.shadowBlur = 10;
    g.fillStyle = c;
    g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
  }
}

function tick() {
  custom.frame++;
  for (const [id, cv] of Object.entries(custom.canvases)) {
    const fr = custom.previews[id];
    if (!fr || !fr.length) continue;
    const g = cv.getContext("2d"), w = cv.width, h = cv.height;
    let colors;
    if (custom.hover === id) {
      const idx = (custom.frame - custom.hoverAt) % (fr.length + 36);
      colors = fr[Math.min(idx, fr.length - 1)];
    } else colors = custom.posters[id] || (custom.posters[id] = poster(fr));
    g.clearRect(0, 0, w, h);
    for (let p = 0; p < 3; p++) drawRing(g, w * (p + 0.5) / 3, h / 2, h * 0.24, colors, p * 24, 24);
  }
  requestAnimationFrame(tick);
}

async function loadPreviews(only) {
  for (const e of custom.list) {
    if (only && e.id !== only) continue;
    custom.previews[e.id] = await api.preview(e.id, custom.c1, custom.c2, custom.secs);
    delete custom.posters[e.id];
  }
}

function renderCustom() {
  const grid = $("customGrid");
  grid.replaceChildren();
  custom.canvases = {};
  for (const e of custom.list) {
    const b = el("button", "fx" + (e.id === custom.sel ? " on" : ""));
    const im = el("div", "img");
    if (st.assets.fx["custom-" + e.id]) im.style.backgroundImage = `url("${st.assets.fx["custom-" + e.id]}")`;
    const cv = el("canvas");
    cv.width = 300; cv.height = 150;
    im.appendChild(cv);
    const lab = el("div");
    if (e.id === custom.sel) lab.appendChild(icon("check"));
    lab.append(document.createTextNode(e.name));
    b.append(im, lab);
    b.onclick = () => { custom.sel = e.id; renderCustom(); };
    b.onpointerenter = () => { custom.hover = e.id; custom.hoverAt = custom.frame; };
    b.onpointerleave = () => { if (custom.hover === e.id) custom.hover = null; };
    custom.canvases[e.id] = cv;
    grid.appendChild(b);
  }
  const cc = $("customColors");
  cc.replaceChildren();
  [["Color", "c1"], ["Second", "c2"]].forEach(([label, key]) => {
    const row = el("div", "color-row");
    const pill = el("label", "color-pill");
    const sw = el("div", "", custom[key]);
    const paint = () => { sw.textContent = custom[key]; sw.style.setProperty("--c", custom[key]); sw.style.color = luminance(custom[key]) > 0.55 ? "#111" : "#fff"; };
    const inp = el("input");
    inp.type = "color"; inp.value = custom[key];
    inp.oninput = () => { custom[key] = inp.value; paint(); clearTimeout(custom.t); custom.t = setTimeout(() => loadPreviews(), 200); };
    paint();
    pill.append(sw, inp);
    row.append(el("span", "", label), pill);
    cc.appendChild(row);
  });
}

async function uploadCustom() {
  const r = await api.uploadCustom(custom.sel, custom.c1, custom.c2, custom.secs, st.data.leds);
  if (!ok(r)) return;
  const btn = $("uploadSeq"), bar = $("bar");
  btn.disabled = true;
  bar.parentElement.classList.add("on");
  const poll = async () => {
    const j = await api.job();
    bar.style.width = Math.round(j.progress * 100) + "%";
    if (j.state === "busy") return setTimeout(poll, 150);
    btn.disabled = false;
    setTimeout(() => { bar.parentElement.classList.remove("on"); bar.style.width = "0"; }, 800);
    if (j.state === "error") return toast(j.error || "Upload failed");
    st.data.playlist.intro = 2;
    renderPlaylist();
    toast("Startup set");
  };
  poll();
}

function renderGroup(kind) {
  const start = kind === "start";
  const group = st.data[kind];
  const names = start ? st.data.startEffects : st.data.effects;
  const list = $(start ? "startList" : "canvasList");
  const ed = $(start ? "startEditor" : "canvasEditor");
  if (st.sel[kind] >= group.length) st.sel[kind] = Math.max(0, group.length - 1);
  list.replaceChildren();
  group.forEach((z, zi) => {
    const item = el("button", "zone-item" + (zi === st.sel[kind] ? " active" : ""));
    item.style.setProperty("--zc", zoneColors[zi % zoneColors.length]);
    const th = el("div", "zone-thumb");
    th.style.backgroundImage = fxImg(names[z.mode]);
    const txt = el("div");
    txt.append(el("b", "", "Zone " + (zi + 1)), el("span", "", (names[z.mode] || "Off") + " · " + z.ports.length + (z.ports.length === 1 ? " port" : " ports")));
    item.append(th, txt);
    item.onclick = () => { st.sel[kind] = zi; renderGroup(kind); };
    list.appendChild(item);
  });
  if (!group.length) list.appendChild(el("div", "empty-zones", "None"));
  $(start ? "addStart" : "addCanvas").disabled = group.length >= (start ? 2 : 14);

  ed.replaceChildren();
  ed.classList.toggle("hidden", !group.length);
  if (renderGroup.last !== kind + ziKey(kind)) { ed.classList.remove("fade-in"); void ed.offsetWidth; ed.classList.add("fade-in"); renderGroup.last = kind + ziKey(kind); }
  if (!group.length) return;
  const zi = st.sel[kind], z = group[zi];
  const zc = zoneColors[zi % zoneColors.length];
  ed.style.setProperty("--zc", zc);
  const changed = () => { dirty(kind); refreshItem(); };
  const refreshItem = () => {
    const it = list.children[zi];
    it.querySelector(".zone-thumb").style.backgroundImage = fxImg(names[z.mode]);
    it.querySelector("span").textContent = (names[z.mode] || "Off") + " · " + z.ports.length + (z.ports.length === 1 ? " port" : " ports");
  };

  const head = el("div", "panel-head");
  const title = el("div", "editor-title");
  title.append(el("span", "swatch"), el("h2", "", "Zone " + (zi + 1)));
  const del = el("button", "round del");
  del.title = "Remove";
  del.appendChild(icon("trash"));
  del.onclick = () => { group.splice(zi, 1); dirty(kind); renderGroup(kind); };
  head.append(title, del);
  ed.appendChild(head);

  const fxBox = el("div", "inner");
  fxBox.appendChild(el("h3", "", "Effect"));
  const grid = el("div", "fx-grid");
  grid.style.marginTop = "16px";
  const visBox = [];
  names.forEach((n, i) => {
    const b = el("button", "fx" + (i === z.mode ? " on" : ""));
    const img = el("div", "img");
    img.style.backgroundImage = fxImg(n);
    const lab = el("div");
    if (i === z.mode) lab.appendChild(icon("check"));
    lab.append(document.createTextNode(n));
    b.append(img, lab);
    b.onclick = () => { z.mode = i; changed(); renderGroup(kind); };
    grid.appendChild(b);
  });
  fxBox.appendChild(grid);
  ed.appendChild(fxBox);

  const portBox = el("div", "inner");
  portBox.appendChild(el("h3", "", "Ports"));
  const chips = el("div", "chips");
  chips.style.marginTop = "16px";
  for (let p = 0; p < 16; p++) {
    const owner = group.findIndex((o) => o.ports.includes(p));
    const b = el("button", "chip" + (owner === zi ? " on" : owner >= 0 ? " taken" : ""), String(p + 1));
    b.onclick = () => {
      if (z.ports.includes(p)) z.ports = z.ports.filter((x) => x !== p);
      else { group.forEach((o) => { o.ports = o.ports.filter((x) => x !== p); }); z.ports.push(p); }
      dirty(kind);
      renderGroup(kind);
    };
    chips.appendChild(b);
  }
  portBox.appendChild(chips);
  ed.appendChild(portBox);

  const v = vis[names[z.mode]] || full;
  const tune = el("div", "inner two");
  const cbox = el("div", "colors");
  z.colors.forEach((c, ci) => {
    if (!v.includes("color" + (ci + 1))) return;
    const row = el("div", "color-row");
    const pill = el("label", "color-pill");
    const sw = el("div", "", c);
    sw.style.setProperty("--c", c);
    sw.style.color = luminance(c) > 0.55 ? "#111" : "#fff";
    const inp = el("input");
    inp.type = "color"; inp.value = c;
    inp.oninput = () => { z.colors[ci] = inp.value; sw.textContent = inp.value; sw.style.setProperty("--c", inp.value); sw.style.color = luminance(inp.value) > 0.55 ? "#111" : "#fff"; changed(); };
    pill.append(sw, inp);
    row.append(el("span", "", colorNames[ci]), pill);
    cbox.appendChild(row);
  });
  const sbox = el("div", "sliders");
  sliders.forEach((s) => { if (v.includes(s[0])) sbox.appendChild(slider(z, s, changed)); });
  if (cbox.children.length) tune.appendChild(cbox);
  if (sbox.children.length) tune.appendChild(sbox);
  if (tune.children.length === 1) tune.classList.remove("two");
  if (tune.children.length) ed.appendChild(tune);
}

function ziKey(kind) { return ":" + st.sel[kind]; }

function luminance(h) {
  const n = parseInt(h.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function renderPlaylist() {
  for (const id of ["intro", "steady"]) $(id).querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.dataset.v === st.data.playlist[id]));
}

function portOwner(p) {
  const i = st.data.canvases.findIndex((z) => z.ports.includes(p));
  return i;
}

function renderPorts() {
  const g = $("ledGrid");
  g.replaceChildren();
  st.data.leds.forEach((n, p) => {
    const row = el("div", "port");
    const ic = el("div", "port-icon");
    const o = portOwner(p);
    if (o >= 0) { row.style.setProperty("--zc", zoneColors[o % zoneColors.length]); row.style.setProperty("--zt", "#111"); }
    ic.appendChild(icon("led"));
    const txt = el("div");
    txt.append(el("b", "", "Port " + (p + 1)), el("span", "", o >= 0 ? "Zone " + (o + 1) + " · " + (st.data.effects[st.data.canvases[o].mode] || "") : "Unused"));
    const num = el("label", "num");
    const inp = el("input");
    inp.type = "number"; inp.min = 0; inp.max = 256; inp.value = n;
    inp.oninput = () => { st.data.leds[p] = Math.max(0, Math.min(256, +inp.value || 0)); dirty("leds"); renderDevice(); };
    num.append(inp);
    const idb = el("button", "round");
    idb.title = "Identify";
    idb.appendChild(icon("led"));
    idb.onclick = async () => {
      if (!ok(await api.identify(p))) return;
      document.querySelectorAll(".port.ident").forEach((x) => x.classList.remove("ident"));
      row.classList.add("ident");
      toast("Port " + (p + 1) + ": count to where it stops, red = every 10th");
      clearTimeout(st.idt);
      st.idt = setTimeout(() => { row.classList.remove("ident"); api.endIdentify(); }, 20000);
    };
    row.append(ic, txt, num, idb);
    g.appendChild(row);
  });
}

function kv(host, pairs) {
  host.replaceChildren();
  for (const [k, v] of pairs) {
    const row = el("div", "kv");
    row.append(el("span", "", k), el("span", "", v));
    host.appendChild(row);
  }
}

function renderDevice() {
  const d = st.data;
  const lit = new Set(d.canvases.flatMap((z) => z.mode ? z.ports : []));
  $("heroPorts").textContent = lit.size;
  $("heroSub").textContent = "Firmware " + d.device.firmware + " · " + (d.mode[0] === 1 ? "running onboard effects" : d.mode[0] === 0 ? "PC control" : "mode " + d.mode[0]);
  $("tLighting").textContent = d.canvases.length;
  $("tStart").textContent = d.start.length;
  $("tLeds").textContent = d.leds.reduce((a, b) => a + b, 0);
  kv($("devInfo"), [["Model", "Nollie16"], ["Firmware", d.device.firmware], ["Serial", d.device.serial], ["USB", d.device.pid], ["Node", d.device.path]]);
}

async function load() {
  const r = await api.load();
  st.dirty.clear();
  $("saveBtn").disabled = true;
  if (!r.ok) { setConn(false, r.error); return; }
  st.data = r.data;
  $("version").textContent = "v" + st.data.version;
  setConn(true, "Nollie16 · fw " + st.data.device.firmware);
  renderDevice();
  renderGroup("canvases");
  renderGroup("start");
  renderPlaylist();
  renderPorts();
}

async function save() {
  const d = st.data;
  const jobs = { canvases: () => api.writeCanvases(d.canvases), start: () => api.writeStart(d.start), leds: () => api.writeLeds(d.leds), playlist: () => api.writePlaylist(d.playlist.intro, d.playlist.steady) };
  for (const k of [...st.dirty]) if (!ok(await jobs[k]())) return;
  st.dirty.clear();
  $("saveBtn").disabled = true;
  toast("Saved");
  load();
}

function newZone(start) {
  return { mode: start ? 0 : 12, brightness: 100, step: 5, size: 10, delay: 0, colors: [st.prefs.accent, "#a78bfa", "#000000"], ports: [] };
}

function wire() {
  document.querySelectorAll(".nav-item").forEach((b) => b.onclick = () => go(b.dataset.page));
  document.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => go(b.dataset.go));
  $("reloadBtn").onclick = () => { const b = $("reloadBtn"); b.classList.remove("spin"); void b.offsetWidth; b.classList.add("spin"); load(); };
  document.addEventListener("pointerdown", ripple);
  addEventListener("pointerup", () => document.querySelectorAll("input.drag").forEach((i) => i.classList.remove("drag")));
  const ind = document.createElement("div");
  ind.className = "nav-ind";
  document.querySelector(".sidebar").prepend(ind);
  addEventListener("resize", () => moveInd(false));
  $("saveBtn").onclick = save;
  $("themeBtn").onclick = () => setPrefs({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" });
  $("themeSeg").querySelectorAll("button").forEach((b) => b.onclick = () => setPrefs({ theme: b.dataset.v }));
  accents.forEach((c) => {
    const b = el("button", "acc");
    b.dataset.v = c;
    b.style.setProperty("--c", c);
    b.onclick = () => setPrefs({ accent: c });
    $("accents").appendChild(b);
  });
  for (const [btn, kind] of [["addCanvas", "canvases"], ["addStart", "start"]]) {
    $(btn).onclick = () => {
      if (!st.data) return;
      st.data[kind].push(newZone(kind === "start"));
      st.sel[kind] = st.data[kind].length - 1;
      dirty(kind);
      renderGroup(kind);
    };
  }
  const secs = $("secs");
  smooth(secs);
  const paintSecs = () => { $("secVal").textContent = secs.value + "s"; secs.style.setProperty("--p", ((secs.value - 1) / 7) * 100 + "%"); };
  secs.oninput = () => { custom.secs = +secs.value; paintSecs(); clearTimeout(custom.t); custom.t = setTimeout(() => loadPreviews(), 250); };
  paintSecs();
  $("uploadSeq").onclick = uploadCustom;
  const warm = $("warmth");
  smooth(warm);
  const paintWarm = () => { $("warmVal").textContent = warm.value; warm.style.setProperty("--p", warm.value + "%"); };
  warm.oninput = () => { st.prefs.warmth = +warm.value; paintWarm(); clearTimeout(st.wt); st.wt = setTimeout(() => { api.setPrefs(st.prefs); dirty("canvases"); dirty("start"); }, 300); };
  st.paintWarm = () => { warm.value = st.prefs.warmth; paintWarm(); };
  $("playSeq").onclick = async () => { if (ok(await api.playSequence())) toast("Playing"); };
  $("playStart").onclick = async () => { if (st.dirty.size) await save(); if (ok(await api.playStartup())) toast("Playing"); };
  for (const id of ["intro", "steady"]) {
    $(id).querySelectorAll("button").forEach((b) => b.onclick = () => { st.data.playlist[id] = +b.dataset.v; renderPlaylist(); dirty("playlist"); });
  }
  $("rebootBtn").onclick = async () => { if (ok(await api.reboot())) { toast("Rebooting"); setTimeout(load, 3000); } };
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);
  go("device");
  applyTheme();
}

wire();
window.addEventListener("pywebviewready", async () => {
  api = window.pywebview.api;
  const [assets, prefs] = await Promise.all([api.assets(), api.prefs()]);
  st.assets = assets;
  Object.assign(st.prefs, prefs);
  applyTheme();
  if (assets.photo) $("devPhoto").src = assets.photo;
  load();
  st.paintWarm();
  custom.list = await api.customEffects();
  renderCustom();
  tick();
  loadPreviews();
});
