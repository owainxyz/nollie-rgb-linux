import colorsys, math, random

fps = 60
gamma = 1.6


def hexRgb(h):
    return int(h[1:3], 16) / 255, int(h[3:5], 16) / 255, int(h[5:7], 16) / 255


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def scale(c, k):
    return tuple(x * k for x in c)


def clamp01(x):
    return 0.0 if x < 0 else 1.0 if x > 1 else x


def ease(t):
    t = clamp01(t)
    return t * t * (3 - 2 * t)


def hue(h):
    return colorsys.hsv_to_rgb(h % 1.0, 1.0, 1.0)


white = (1.0, 1.0, 1.0)
black = (0.0, 0.0, 0.0)


def ignite(t, x, port, n, c1, c2, rnd):
    head = ease(t / 0.55) * 1.15
    d = head - x
    if d < 0:
        return black
    glow = math.exp(-d * 18)
    base = scale(c1, ease((t - 0.1) / 0.6))
    return mix(base, white, glow * (1 - ease((t - 0.7) / 0.3)))


def converge(t, x, port, n, c1, c2, rnd):
    p = ease(t / 0.6) * 0.5
    edge = min(x, 1 - x)
    if edge > p + 0.02:
        flash = math.exp(-max(0, t - 0.6) * 12) if t > 0.6 else 0
        return scale(white, flash)
    trail = clamp01(1 - (p - edge) * 4)
    flash = math.exp(-max(0, t - 0.6) * 10) if t > 0.6 else 0
    return mix(mix(c1, c2, edge * 2), white, max(trail * 0.6, flash) * (1 - ease((t - 0.85) / 0.15)))


def cascade(t, x, port, n, c1, c2, rnd):
    start = port / max(1, n) * 0.55
    lt = (t - start) / 0.35
    if lt < 0:
        return black
    head = ease(lt) * 1.2
    if x > head:
        return black
    tail = math.exp(-(head - x) * 10)
    return mix(scale(mix(c1, c2, port / max(1, n - 1)), ease(lt)), white, tail * (1 - ease(lt)))


def heartbeat(t, x, port, n, c1, c2, rnd):
    def beat(c):
        return math.exp(-((t - c) * 22) ** 2)
    k = max(beat(0.15), beat(0.32) * 0.8)
    fill = ease((t - 0.5) / 0.4)
    return mix(scale(c1, k), mix(c2, c1, fill), fill)


def surge(t, x, port, n, c1, c2, rnd):
    wave = ease(t / 0.55) * 1.4
    if x > wave:
        return black
    rb = hue(x * 0.8 - t * 1.5 + port * 0.04)
    settle = ease((t - 0.55) / 0.4)
    edge = math.exp(-(wave - x) * 14)
    return mix(mix(rb, c1, settle), white, edge * (1 - settle))


def sparkle(t, x, port, n, c1, c2, rnd):
    seed = rnd[(port * 977 + int(x * 1000)) % len(rnd)]
    on = t > seed * 0.7
    if not on:
        return black
    age = t - seed * 0.7
    twinkle = math.exp(-age * 9)
    return mix(scale(c1, ease(age / 0.25)), mix(white, c2, 0.4), twinkle)


def scanner(t, x, port, n, c1, c2, rnd):
    if t < 0.7:
        phase = t / 0.7 * 2
        pos = phase if phase <= 1 else 2 - phase
        pos = ease(pos)
        d = abs(x - pos)
        return scale(c2, math.exp(-d * 14))
    k = ease((t - 0.7) / 0.25)
    d = abs(x - 0.5)
    return scale(c1, clamp01(k * 1.6 - d * 2))


def glitch(t, x, port, n, c1, c2, rnd):
    frame = int(t * fps)
    r = rnd[(frame * 31 + port * 7) % len(rnd)]
    if t < 0.6:
        if r > 0.72:
            return mix(c2, white, rnd[(frame + int(x * 50)) % len(rnd)] * 0.5)
        if r > 0.6 and x < r:
            return scale(c1, 0.6)
        return black
    k = ease((t - 0.6) / 0.25)
    jitter = 0.85 + 0.15 * rnd[(frame * 13 + int(x * 30)) % len(rnd)] if t < 0.85 else 1
    return scale(c1, k * jitter)


def popFade(t, at):
    lt = (t - at) / (1 - at)
    if lt < 0.05:
        return white
    k = (lt - 0.05) / 0.95
    out = clamp01(1 - k ** 0.85)
    out = 0 if out < 0.025 else out
    return scale(white, out ** (1 / gamma))


def dip(t, at, c):
    d = (at - t) / 0.08
    return mix(c, white, ease(1 - d) * 0.35) if 0 <= d < 1 else c


def buildpop(t, x, port, n, c1, c2, rnd):
    at = 0.72
    if t >= at:
        return popFade(t, at)
    k = t / at
    level = k ** 2.2
    flick = 1 - 0.35 * k * rnd[(int(t * fps) * 17 + port * 5 + int(x * 40)) % len(rnd)]
    shimmer = 0.85 + 0.15 * math.sin(x * 18 - t * 40)
    return dip(t, at, scale(mix(c1, c2, k ** 3), level * flick * shimmer))


def supernova(t, x, port, n, c1, c2, rnd):
    at = 0.66
    d = abs(x - 0.5) * 2
    if t < at:
        k = ease(t / at) ** 1.6
        ring = math.exp(-((d - (1 - k)) * 9) ** 2)
        core = math.exp(-d * 6) * k ** 3
        return mix(scale(c1, ring), c2, clamp01(core))
    lt = (t - at) / (1 - at)
    front = ease(lt * 2.2)
    if d > front:
        return black
    return popFade(t, at)


def charge(t, x, port, n, c1, c2, rnd):
    at = 0.74
    if t >= at:
        return popFade(t, at)
    k = t / at
    steps = (math.floor(k * 9) + ease((k * 9) % 1)) / 9
    fill = steps * 1.05
    if x > fill:
        return black
    edge = math.exp(-(fill - x) * 25)
    pulse = 0.75 + 0.25 * math.sin(t * 60) * k
    return dip(t, at, mix(scale(mix(c1, c2, x), pulse), white, edge * 0.7))


def smoother(t):
    t = clamp01(t)
    return t * t * t * (t * (t * 6 - 15) + 10)


def spring(t, k=1.0):
    if t <= 0:
        return 0.0
    return 1 - math.exp(-t * 7 * k) * math.cos(t * 9 * k)


def stackpop(t, x, port, n, c1, c2, rnd):
    build, pop = 0.6, 0.62
    if t < pop:
        k = t / build
        slot = 0.82 / max(1, n - 1)
        lt = (k - port * slot) * 3.2
        if lt <= 0:
            return black
        v = spring(lt)
        flash = math.exp(-lt * 6)
        rush = clamp01((t - (build - 0.08)) / 0.1) ** 2
        c = mix(mix(c1, c2, flash * 0.6), white, rush * 0.25)
        return scale(c, clamp01(v * (1 + 0.35 * rush)))
    k = (t - pop) / (1 - pop)
    if k < 0.04:
        return white
    k = (k - 0.04) / 0.96
    v = math.exp(-k * 3.2) * (1 - k) ** 0.7
    v = 0 if v < 0.012 else v
    return scale(white, v ** (1 / gamma))


effects = {
    "stackpop": ("One by one", stackpop),
    "buildpop": ("Build & pop", buildpop),
    "supernova": ("Supernova", supernova),
    "charge": ("Charge & pop", charge),
    "ignite": ("Ignite", ignite),
    "converge": ("Converge", converge),
    "cascade": ("Cascade", cascade),
    "heartbeat": ("Heartbeat", heartbeat),
    "surge": ("Rainbow surge", surge),
    "sparkle": ("Sparkle in", sparkle),
    "scanner": ("Scanner", scanner),
    "glitch": ("Power glitch", glitch),
}


def warmGains(warmth):
    w = max(0, min(100, warmth)) / 100
    return 1.0, 1 - 0.12 * w, 1 - 0.42 * w


def render(name, c1, c2, seconds, ports, hold=1.2, order="grb", warmth=0, every=1):
    fn = effects[name][1]
    gr, gg, gb = warmGains(warmth)
    a, b = hexRgb(c1), hexRgb(c2)
    rnd = [random.Random(i * 7919).random() for i in range(4096)]
    total = max(1, int((seconds + hold) * fps))
    anim = max(1, int(seconds * fps))
    lit = [p for p, cnt in enumerate(ports) if cnt]
    frames = []
    for f in range(0, total, every):
        t = min(1.0, f / anim)
        buf = bytearray()
        for i, p in enumerate(lit):
            cnt = ports[p]
            for led in range(cnt):
                x = led / max(1, cnt - 1)
                r, g, bl = fn(t, x, i, len(lit), a, b, rnd)
                r, g, bl = (round(clamp01(v) ** gamma * k * 255) for v, k in ((r, gr), (g, gg), (bl, gb)))
                buf += bytes((g, r, bl)) if order == "grb" else bytes((r, g, bl))
        frames.append(bytes(buf))
    return frames


def preview(name, c1, c2, seconds, leds=24, ports=3):
    fn = effects[name][1]
    a, b = hexRgb(c1), hexRgb(c2)
    rnd = [random.Random(i * 7919).random() for i in range(4096)]
    anim = max(1, int(seconds * fps))
    out = []
    for f in range(anim + int(0.3 * fps)):
        t = min(1.0, f / anim)
        frame = []
        for p in range(ports):
            for led in range(leds):
                c = fn(t, led / (leds - 1), p, ports, a, b, rnd)
                frame.append("%02x%02x%02x" % tuple(int(clamp01(v) * 255) for v in c))
        out.append("".join(frame))
    return out
