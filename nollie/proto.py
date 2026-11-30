import glob, os, select, threading, time

ids = {(0x16D5, 0x2A16), (0x16D5, 0x4716), (0x3061, 0x4716)}
portHw = [3, 2, 1, 0, 8, 9, 10, 11, 4, 5, 6, 7, 15, 14, 13, 12]
channels = 16
maxLeds = 256
maxCanvases = 14
maxStart = 2
startBase = 14
txLen = 1024

effects = ["Off", "Solid", "Breath", "Scanning", "Rainbow", "Rainbow cycle", "Meteor", "Shake", "Slowly wipe", "Color wipe", "Rainbow strip", "Rainbow strip l", "Wave", "Sunny", "Pull flower", "Stackab1", "Stackab2", "Stackab3", "Integration1", "Integration2", "Interchange", "Bullets", "Sequence", "ColorFromPalette"]
startEffects = ["Light up", "Color wipe", "Slowly wipe", "Pull flower", "Stackab1", "Stackab2", "Stackab3", "Bullets"]

setEffect, getEffect, getConfig, setCore, getCore = 0xFA, 0xF9, 0xFC, 0xF6, 0xF5


class NollieError(Exception):
    pass


def find():
    for node in sorted(glob.glob("/sys/class/hidraw/hidraw*")):
        dev = os.path.realpath(os.path.join(node, "device"))
        intf = os.path.dirname(dev)
        usb = os.path.dirname(intf)
        try:
            vid = int(open(os.path.join(usb, "idVendor")).read(), 16)
            pid = int(open(os.path.join(usb, "idProduct")).read(), 16)
            num = int(open(os.path.join(intf, "bInterfaceNumber")).read(), 16)
        except (OSError, ValueError):
            continue
        if (vid, pid) in ids and num == 0:
            serial = ""
            try:
                serial = open(os.path.join(usb, "serial")).read().strip()
            except OSError:
                pass
            return {"path": "/dev/" + os.path.basename(node), "vid": vid, "pid": pid, "serial": serial}
    return None


def u16(values):
    out = []
    for v in values:
        out += [v & 255, v >> 8 & 255]
    return out


class Nollie:
    def __init__(self, info=None):
        self.info = info or find()
        if not self.info:
            raise NollieError("no nollie16 found")
        try:
            self.fd = os.open(self.info["path"], os.O_RDWR | os.O_CLOEXEC)
        except PermissionError:
            raise NollieError("no access to " + self.info["path"])
        self.lock = threading.Lock()

    def close(self):
        os.close(self.fd)

    def _drain(self):
        while select.select([self.fd], [], [], 0)[0]:
            os.read(self.fd, 2048)

    def send(self, data):
        if len(data) > txLen:
            raise NollieError("packet too long")
        with self.lock:
            os.write(self.fd, bytes([0, *data]) + bytes(txLen - len(data)))

    def query(self, data, n=64, timeout=0.1):
        with self.lock:
            self._drain()
            os.write(self.fd, bytes([0, *data]) + bytes(txLen - len(data)))
            for _ in range(3):
                if select.select([self.fd], [], [], timeout)[0]:
                    return list(os.read(self.fd, 2048)[:n])
        raise NollieError("no reply")

    def firmware(self):
        b = self.query([getConfig, 2], 3)
        return f"{b[0]}.{b[1]}.{b[2]}"

    def mode(self):
        return self.query([getEffect, 1], 2)

    def canvas(self, idx):
        b = self.query([getEffect, 2, idx], 19)
        return {"mode": b[3], "brightness": b[4], "step": b[5], "size": b[6], "chLen": b[7], "vmap": b[8], "delay": b[9],
                "colors": ["#%02x%02x%02x" % tuple(b[i:i + 3]) for i in (10, 13, 16)]}

    def readAll(self):
        canvasLen = self.query([getEffect, 4], 1)[0]
        startLen = self.query([getEffect, 5], 1)[0]
        cmap = self.query([getEffect, 3, 0], channels)
        smap = self.query([getEffect, 11, 0], channels)
        leds = self.query([getEffect, 8], channels * 2)
        play = self.query([getEffect, 19], 2)

        def group(n, base, flat):
            out, pos = [], 0
            for i in range(n):
                c = self.canvas(base + i)
                hw = flat[pos:pos + c["chLen"]]
                pos += c["chLen"]
                c["ports"] = sorted(portHw.index(h) for h in hw if h in portHw)
                out.append(c)
            return out

        return {
            "canvases": group(min(canvasLen, maxCanvases), 0, cmap),
            "start": group(min(startLen, maxStart), startBase, smap),
            "leds": [leds[portHw[p] * 2] | leds[portHw[p] * 2 + 1] << 8 for p in range(channels)],
            "playlist": {"intro": play[0], "steady": play[1]},
            "fps": self.query([getEffect, 6], 1)[0],
            "startFps": self.query([getEffect, 7], 1)[0],
        }

    def _flatMap(self, group):
        used, flat = set(), []
        for c in group:
            for p in c["ports"]:
                if p not in used:
                    used.add(p)
                    flat.append(portHw[p])
        rest = [portHw[p] for p in range(channels) if p not in used]
        return flat + rest

    def _writeCanvas(self, idx, c):
        cols = []
        for h in c["colors"]:
            cols += [int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)]
        self.send([setEffect, 2, idx, c["mode"], c["brightness"], c["step"], c["size"], len(c["ports"]), c.get("vmap", 0), c["delay"]] + cols)

    def writeGroup(self, start, group):
        group = [c for c in group if c["ports"]][:maxStart if start else maxCanvases]
        self.send([setEffect, 5 if start else 4, len(group)])
        for i, c in enumerate(group):
            self._writeCanvas((startBase if start else 0) + i, c)
        flat = self._flatMap(group)
        self.send([setEffect, 11 if start else 3, 0] + flat + [0] * (32 - len(flat)))
        if not start:
            self.send([setEffect, 1, 1])

    def writeLeds(self, leds):
        hw = [0] * channels
        for p, n in enumerate(leds):
            hw[portHw[p]] = max(0, min(maxLeds, int(n)))
        self.send([setEffect, 8] + u16(hw))

    def writePlaylist(self, intro, steady):
        self.send([setEffect, 19, intro, steady])

    def hardwareMode(self):
        self.send([setEffect, 1, 1])

    def playStartup(self):
        self.send([setEffect, 32])

    def reboot(self):
        self.send([setEffect, 35])
