const $ = (id) => document.getElementById(id);
const zoneColors = ["#4f9eff", "#a78bfa", "#2dd4bf", "#f472b6", "#fbbf24", "#4ade80", "#f87171", "#60a5fa", "#c084fc", "#34d399", "#fb923c", "#e879f9", "#38bdf8", "#facc15"];
const full = ["brightness", "step", "size", "delay", "color1", "color2", "color3"];
const vis = {
  "Off": [],
  "Solid": ["brightness", "color1", "color3"],
  "Breath": ["brightness", "step", "delay", "color1", "color3"],
  "Scanning": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Rainbow": ["brightness", "step", "delay", "color3"],
  "Rainbow cycle": ["brightness", "step", "size", "delay", "color3"],
  "Meteor": full,
  "Shake": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Slowly wipe": full,
  "Color wipe": full,
  "Rainbow strip": ["brightness", "step", "size", "delay", "color3"],
  "Rainbow strip l": ["brightness", "step", "size", "delay", "color3"],
  "Wave": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Sunny": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Pull flower": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Bullets": ["brightness", "step", "size", "delay", "color1", "color3"],
  "Sequence": ["brightness", "step", "size", "delay", "color1", "color3"],
  "ColorFromPalette": ["brightness", "step", "size", "delay", "color3"],
  "Light up": ["brightness", "step", "color1"],
};
const sliders = [["brightness", "Brightness", 0, 100], ["step", "Speed", 1, 10], ["size", "Size", 0, 50], ["delay", "Delay", 0, 8]];
const colorNames = ["Colour", "Second", "Background"];

let api = null;
const st = { data: null, timers: {} };

function toast(text, kind = "") {
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.textContent = text;
  $("toasts").appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 250); }, 2400);
}

function result(r) {
  if (!r.ok) { toast(r.error, "bad"); setConn(false, r.error); }
  return r.ok;
}

function later(key, fn, ms = 250) {
  clearTimeout(st.timers[key]);
  st.timers[key] = setTimeout(fn, ms);
}

function push(start) {
  later(start ? "start" : "canvases", async () => {
    const group = start ? st.data.start : st.data.canvases;
    result(await (start ? api.writeStart(group) : api.writeCanvases(group)));
  });
}

function setConn(ok, sub) {
  $("dot").className = "dot" + (ok ? " ok" : "");
  $("connSub").textContent = sub || "";
}

function newZone(start) {
  return { mode: start ? 0 : 1, brightness: 100, step: 5, size: 10, delay: 0, colors: ["#4f9eff", "#a78bfa", "#000000"], ports: [] };
}

function renderZones(start) {
  const host = $(start ? "start" : "canvases");
  const group = start ? st.data.start : st.data.canvases;
  const names = start ? st.data.startEffects : st.data.effects;
  host.textContent = "";
  group.forEach((z, zi) => {
    const node = $("zoneTpl").content.firstElementChild.cloneNode(true);
    node.style.setProperty("--zc", zoneColors[zi % zoneColors.length]);
    node.querySelector(".zname").textContent = "Zone " + (zi + 1);
    node.querySelector(".del").onclick = () => { group.splice(zi, 1); renderZones(start); push(start); };

    const sel = node.querySelector(".effect");
    names.forEach((n, i) => { const o = document.createElement("option"); o.value = i; o.textContent = n; sel.appendChild(o); });
    sel.value = z.mode < names.length ? z.mode : 0;
    const effName = () => names[z.mode] || "Off";

    const chips = node.querySelector(".chips");
    for (let p = 0; p < 16; p++) {
      const b = document.createElement("button");
      b.className = "chip";
      b.textContent = p + 1;
      const owner = group.findIndex((o) => o.ports.includes(p));
      if (owner === zi) b.classList.add("on");
      else if (owner >= 0) b.classList.add("taken");
      b.onclick = () => {
        if (z.ports.includes(p)) z.ports = z.ports.filter((x) => x !== p);
        else { group.forEach((o) => { o.ports = o.ports.filter((x) => x !== p); }); z.ports.push(p); }
        renderZones(start);
        push(start);
      };
      chips.appendChild(b);
    }

    const sw = node.querySelector(".swatches");
    const swatchEls = z.colors.map((c, ci) => {
      const l = document.createElement("label");
      l.className = "sw";
      l.title = colorNames[ci];
      l.style.setProperty("--c", c);
      const inp = document.createElement("input");
      inp.type = "color";
      inp.value = c;
      inp.oninput = () => { z.colors[ci] = inp.value; l.style.setProperty("--c", inp.value); push(start); };
      l.appendChild(inp);
      sw.appendChild(l);
      return l;
    });

    const sl = node.querySelector(".sliders");
    const rows = sliders.map(([key, label, min, max]) => {
      const row = document.createElement("div");
      row.className = "slider-row";
      const lab = document.createElement("label");
      lab.textContent = label;
      const inp = document.createElement("input");
      inp.type = "range"; inp.min = min; inp.max = max; inp.value = Math.min(max, Math.max(min, z[key]));
      const val = document.createElement("span");
      val.className = "mono";
      val.textContent = inp.value;
      inp.oninput = () => { z[key] = +inp.value; val.textContent = inp.value; push(start); };
      row.append(lab, inp, val);
      sl.appendChild(row);
      return [key, row];
    });

    const applyVis = () => {
      const v = vis[effName()] || full;
      rows.forEach(([k, row]) => row.classList.toggle("hidden", !v.includes(k)));
      swatchEls.forEach((el, i) => el.classList.toggle("hidden", !v.includes("color" + (i + 1))));
      node.querySelector(".colors-field").classList.toggle("hidden", !swatchEls.some((_, i) => v.includes("color" + (i + 1))));
    };
    sel.onchange = () => { z.mode = +sel.value; applyVis(); push(start); };
    applyVis();
    host.appendChild(node);
  });
  $(start ? "addStart" : "addCanvas").disabled = group.length >= (start ? 2 : 14);
}

function renderPlaylist() {
  for (const id of ["intro", "steady"]) {
    $(id).querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.dataset.v === st.data.playlist[id]));
  }
}

function renderLeds() {
  const g = $("ledGrid");
  g.textContent = "";
  st.data.leds.forEach((n, p) => {
    const row = document.createElement("div");
    row.className = "port";
    const s = document.createElement("span");
    s.textContent = "Port " + (p + 1);
    const inp = document.createElement("input");
    inp.type = "number"; inp.min = 0; inp.max = 256; inp.value = n;
    inp.oninput = () => { st.data.leds[p] = Math.max(0, Math.min(256, +inp.value || 0)); };
    row.append(s, inp);
    g.appendChild(row);
  });
}

function kv(host, pairs) {
  host.textContent = "";
  for (const [k, v] of pairs) {
    const row = document.createElement("div");
    row.className = "kv";
    const a = document.createElement("span"), b = document.createElement("span");
    a.textContent = k; b.textContent = v;
    row.append(a, b);
    host.appendChild(row);
  }
}

async function load() {
  const r = await api.load();
  if (!r.ok) {
    setConn(false, r.error);
    $("permCard").classList.remove("hidden");
    return;
  }
  st.data = r.data;
  const d = st.data.device;
  $("version").textContent = "v" + st.data.version;
  setConn(true, "fw " + d.firmware);
  $("permCard").classList.add("hidden");
  kv($("devInfo"), [["Model", "Nollie16"], ["Firmware", d.firmware], ["Serial", d.serial], ["USB", d.pid], ["Node", d.path]]);
  renderZones(false);
  renderZones(true);
  renderPlaylist();
  renderLeds();
}

function wire() {
  document.querySelectorAll(".nav-item").forEach((b) => b.onclick = () => {
    document.querySelectorAll(".nav-item").forEach((x) => x.classList.toggle("active", x === b));
    document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + b.dataset.page));
  });
  $("reloadBtn").onclick = load;
  $("addCanvas").onclick = () => { if (!st.data) return; st.data.canvases.push(newZone(false)); renderZones(false); };
  $("addStart").onclick = () => { if (!st.data) return; st.data.start.push(newZone(true)); renderZones(true); };
  $("playStart").onclick = async () => { if (result(await api.playStartup())) toast("playing"); };
  for (const id of ["intro", "steady"]) {
    $(id).querySelectorAll("button").forEach((b) => b.onclick = async () => {
      st.data.playlist[id] = +b.dataset.v;
      renderPlaylist();
      result(await api.writePlaylist(st.data.playlist.intro, st.data.playlist.steady));
    });
  }
  $("saveLeds").onclick = async () => { if (result(await api.writeLeds(st.data.leds))) toast("saved"); };
  $("rebootBtn").onclick = async () => { if (result(await api.reboot())) { toast("rebooting"); setTimeout(load, 3000); } };
}

wire();
window.addEventListener("pywebviewready", () => { api = window.pywebview.api; load(); });
