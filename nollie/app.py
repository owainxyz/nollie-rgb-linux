import base64, hashlib, json, os, sys, threading, time

from . import __version__, fx, proto

webDir = os.path.join(os.path.dirname(__file__), "web")
prefsPath = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "nollie", "prefs.json")


class Api:
    def __init__(self):
        self._dev = None
        self._lock = threading.Lock()
        self._job = {"state": "idle", "progress": 0, "error": ""}
        self._live = threading.Event()

    def _device(self):
        if self._dev is None:
            self._dev = proto.Nollie()
        return self._dev

    def _run(self, fn):
        with self._lock:
            try:
                return {"ok": True, "data": fn(self._device())}
            except (proto.NollieError, OSError) as e:
                if self._dev:
                    try:
                        self._dev.close()
                    except OSError:
                        pass
                self._dev = None
                return {"ok": False, "error": str(e)}

    def load(self):
        def go(d):
            data = d.readAll()
            data["canvases"] = tint(data["canvases"], self._warmth(), -1)
            data["start"] = tint(data["start"], self._warmth(), -1)
            data["mode"] = d.mode()
            data["device"] = {"firmware": d.firmware(), "serial": d.info["serial"], "path": d.info["path"], "pid": "%04x:%04x" % (d.info["vid"], d.info["pid"])}
            data["effects"] = proto.effects
            data["startEffects"] = proto.startEffects
            data["version"] = __version__
            return data
        return self._run(go)

    def assets(self):
        img = os.path.join(webDir, "img")
        out = {}
        for n in proto.effects + proto.startEffects:
            p = os.path.join(img, "fx", n.lower().replace(" ", "-") + ".jpg")
            if os.path.isfile(p):
                out[n] = "data:image/jpeg;base64," + base64.b64encode(open(p, "rb").read()).decode()
        for k in fx.effects:
            p = os.path.join(img, "fx", "custom-" + k + ".jpg")
            if os.path.isfile(p):
                out["custom-" + k] = "data:image/jpeg;base64," + base64.b64encode(open(p, "rb").read()).decode()
        photo = os.path.join(img, "nollie16.png")
        return {"fx": out, "photo": "data:image/png;base64," + base64.b64encode(open(photo, "rb").read()).decode() if os.path.isfile(photo) else ""}

    def _warmth(self):
        try:
            return clamp(self.prefs().get("warmth", 25), 0, 100)
        except (TypeError, ValueError):
            return 50

    def prefs(self):
        try:
            with open(prefsPath) as f:
                p = json.load(f)
            out = {k: p[k] for k in ("theme", "accent") if isinstance(p.get(k), str) and len(p[k]) < 16}
            if isinstance(p.get("warmth"), int):
                out["warmth"] = clamp(p["warmth"], 0, 100)
            return out
        except (OSError, ValueError):
            return {}

    def setPrefs(self, p):
        os.makedirs(os.path.dirname(prefsPath), exist_ok=True)
        with open(prefsPath, "w") as f:
            out = {k: str(p.get(k, ""))[:16] for k in ("theme", "accent")}
            out["warmth"] = clamp(p.get("warmth", 25), 0, 100)
            json.dump(out, f)

    def customEffects(self):
        return [{"id": k, "name": v[0]} for k, v in fx.effects.items()]

    def preview(self, name, c1, c2, seconds):
        if name not in fx.effects:
            return []
        return fx.preview(name, safeHex(c1), safeHex(c2), clampF(seconds, 1, 8))

    def uploadCustom(self, name, c1, c2, seconds, leds):
        if name not in fx.effects or self._job["state"] == "busy":
            return {"ok": False, "error": "busy"}
        ports = [clamp(n, 0, 96) for n in leds[:proto.channels]]
        self._job = {"state": "busy", "progress": 0, "error": ""}

        def work():
            try:
                frames = fx.render(name, safeHex(c1), safeHex(c2), clampF(seconds, 1, 8), ports, warmth=self._warmth())

                def go(d):
                    d.fseqStop()
                    d.uploadSequence(frames, round(1000 / fx.fps), ports, lambda p: self._job.update(progress=p))
                    d.writePlaylist(2, 0)
                    time.sleep(0.3)
                    d.fseqPlay(False)
                r = self._run(go)
                self._job = {"state": "done" if r["ok"] else "error", "progress": 1, "error": r.get("error", "")}
            except Exception as e:
                self._job = {"state": "error", "progress": 0, "error": str(e)}
        threading.Thread(target=work, daemon=True).start()
        return {"ok": True}

    def job(self):
        return self._job

    def identify(self, port):
        def go(d):
            for _ in range(3):
                d.identify(clamp(port, 0, proto.channels - 1))
                time.sleep(0.05)
        return self._run(go)

    def endIdentify(self):
        return self._run(lambda d: d.hardwareMode())

    def playLive(self, name, c1, c2, seconds, leds):
        if name not in fx.effects:
            return {"ok": False, "error": "unknown"}
        self._live.set()
        ports = [clamp(n, 0, 96) for n in leds[:proto.channels]]
        frames = fx.render(name, safeHex(c1), safeHex(c2), clampF(seconds, 1, 8), ports, hold=0.8, warmth=self._warmth(), every=2)
        lit = [(p, n * 3) for p, n in enumerate(ports) if n]
        stop = threading.Event()
        self._live = stop

        def go(d):
            t0 = time.monotonic()
            for i in range(len(frames)):
                if stop.is_set():
                    return
                off = 0
                for p, n in lit:
                    d.streamPort(p, frames[i][off:off + n])
                    off += n
                time.sleep(max(0, t0 + (i + 1) * 2 / fx.fps - time.monotonic()))
            d.hardwareMode()
        threading.Thread(target=lambda: self._run(go), daemon=True).start()
        return {"ok": True}

    def playSequence(self):
        return self._run(lambda d: d.fseqPlay(False))

    def writeCanvases(self, group):
        return self._run(lambda d: d.writeGroup(False, tint(clean(group), self._warmth(), 1)))

    def writeStart(self, group):
        return self._run(lambda d: d.writeGroup(True, tint(clean(group), self._warmth(), 1)))

    def writeLeds(self, leds):
        return self._run(lambda d: d.writeLeds(leds[:proto.channels]))

    def writePlaylist(self, intro, steady):
        return self._run(lambda d: d.writePlaylist(int(intro) % 3, int(steady) % 2))

    def playStartup(self):
        return self._run(lambda d: d.playStartup())

    def reboot(self):
        return self._run(lambda d: d.reboot())


def safeHex(h):
    return h if isinstance(h, str) and len(h) == 7 and h[0] == "#" and all(c in "0123456789abcdefABCDEF" for c in h[1:]) else "#ffffff"


def clampF(v, lo, hi):
    return max(lo, min(hi, float(v)))


def clamp(v, lo, hi):
    return max(lo, min(hi, int(v)))


def tint(group, warmth, direction):
    gains = fx.warmGains(warmth)
    for c in group:
        out = []
        for h in c["colors"]:
            rgb = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
            rgb = [min(255, round(v * g if direction > 0 else v / g)) for v, g in zip(rgb, gains)]
            out.append("#%02x%02x%02x" % tuple(rgb))
        c["colors"] = out
    return group


def clean(group):
    out = []
    for c in group[:proto.maxCanvases]:
        cols = [x if isinstance(x, str) and len(x) == 7 and x[0] == "#" else "#000000" for x in c.get("colors", [])[:3]]
        out.append({
            "mode": clamp(c.get("mode", 0), 0, 255),
            "brightness": clamp(c.get("brightness", 100), 0, 100),
            "step": clamp(c.get("step", 5), 1, 10),
            "size": clamp(c.get("size", 10), 0, 50),
            "delay": clamp(c.get("delay", 0), 0, 8),
            "vmap": clamp(c.get("vmap", 0), 0, 255),
            "colors": (cols + ["#000000"] * 3)[:3],
            "ports": sorted({clamp(p, 0, proto.channels - 1) for p in c.get("ports", [])}),
        })
    return out


def page():
    def read(name):
        with open(os.path.join(webDir, name), encoding="utf-8") as f:
            return f.read()

    script = read("app.js")
    h = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    csp = f"default-src 'none'; script-src 'sha256-{h}' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'"
    html = read("index.html")
    html = html.replace('<meta charset="utf-8">', f'<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="{csp}">', 1)
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>" + read("style.css") + "</style>", 1)
    return html.replace('<script src="app.js"></script>', "<script>" + script + "</script>", 1)


def gui():
    import webview
    webview.create_window("NollieRGB Linux", html=page(), js_api=Api(), width=1180, height=780, min_size=(960, 640), maximized=True, background_color="#111213", text_select=False)
    webview.start(gui="gtk", debug=False, private_mode=True)


def main():
    args = sys.argv[1:]
    if args and args[0] in ("-h", "--help"):
        print("usage: nollie [--dump | --startup | --reboot]")
    elif args and args[0] in ("-V", "--version"):
        print(__version__)
    elif args and args[0] in ("--dump", "--startup", "--reboot"):
        try:
            d = proto.Nollie()
            if args[0] == "--dump":
                print(json.dumps(d.readAll(), indent=1))
            elif args[0] == "--startup":
                d.playStartup()
            else:
                d.reboot()
        except proto.NollieError as e:
            sys.exit(str(e))
    else:
        gui()
