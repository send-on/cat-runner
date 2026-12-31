"""The five dogs. Their shape, skin weights and flat coat come from Windchime Tails (tools/dogs.mjs there); this gives them a real coat:
natural colours, hair by hair along the way it grows, loose hairs for the outline, and the two sizes of picture the game loads.
    python3 tools/cat/dogs.py ../windchime-tails/public/cats [name...]"""
import json, struct, sys, os, io, numpy as np
from PIL import Image
SRC = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); PUB = HERE + '/../../public'; R = 2048
TY = {'Float32Array': '<f4', 'Uint8Array': 'u1', 'Int8Array': 'i1', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Uint32Array': '<u4'}; TN = {'float32': 'Float32Array', 'uint8': 'Uint8Array', 'int8': 'Int8Array', 'uint16': 'Uint16Array', 'int16': 'Int16Array'}
def read(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); return {k: np.frombuffer(b, TY[t], l, 4 + n + f) for k, (t, f, l) in h.items()}
def pack(path, items):
    head = {}; off = 0; body = b''
    for k, a in items.items():
        d = a.tobytes(); head[k] = [TN[a.dtype.name], off, a.size]; d += b'\0' * ((-len(d)) % 4); body += d; off += len(d)
    h = json.dumps(head).encode(); h += b' ' * ((-len(h)) % 4); open(path, 'wb').write(struct.pack('<I', len(h)) + h + body)
def q(a, s, t): i = np.iinfo(t); return np.clip(np.round(a * s), i.min, i.max).astype(t)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(a): return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)
def hsh(i, s=0): n = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791) ^ (s * 2654435761); n = (n ^ ((n & 0xffffffff) >> 13)) * 1274126177 & 0xffffffff; return ((n ^ (n >> 16)) & 0xffffff) / 16777216.
def vn(p, s=0):
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for k in range(8): o = np.array([k & 1, k >> 1 & 1, k >> 2]); w = np.prod(np.where(o, f, 1 - f), axis=-1); r = r + w * hsh(i + o, s)
    return r
# painted colour -> the colour that hair has in daylight
MAP = {
  'monty': [((92,98,112),(98,99,102)), ((134,142,156),(150,150,151)), ((246,245,243),(243,240,235)), ((66,71,84),(56,56,59)), ((84,88,100),(74,74,77)), ((226,186,182),(214,170,160))],
  'toka': [((249,247,245),(250,247,241)), ((255,254,252),(253,251,246)), ((226,221,222),(236,230,222)), ((246,196,188),(228,182,170))],
  'moomoo': [((66,64,78),(38,35,37)), ((74,72,88),(47,44,45)), ((250,248,245),(247,244,238)), ((50,48,60),(26,24,26)), ((222,172,172),(208,158,150))],
  'toby': [((220,146,92),(196,112,54)), ((234,172,118),(215,140,80)), ((253,247,238),(249,244,234)), ((196,118,68),(158,80,38)), ((206,130,78),(172,96,48)), ((244,186,170),(222,166,148))],
  'totcho': [((206,158,112),(201,146,84)), ((234,200,156),(228,186,128)), ((254,249,240),(250,244,231)), ((150,104,72),(134,88,50)), ((168,118,82),(150,100,60)), ((244,190,174),(222,170,152))] }
DARK = [((46,38,44),(30,26,28)), ((92,62,64),(70,46,46)), ((96,70,74),(66,50,52))]
SKIN = {0: 0.0, 1: .35, 2: 0.0}
def blur(a, n):
    for ax in (0, 1):
        c = np.cumsum(np.pad(a, [(n + 1, n) if k == ax else (0, 0) for k in range(a.ndim)], mode='edge'), axis=ax, dtype=np.float64); a = ((np.take(c, range(2 * n + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * n - 1), ax)) / (2 * n + 1)).astype(np.float32)
    return a
def bleed(img, m):
    mk = m.astype(np.float32); out = img * mk[..., None]; done = m.copy()
    for n in (1, 3, 8, 20): g = blur(img * mk[..., None], n); w = blur(mk, n); f = (~done) & (w > 1e-3); out[f] = g[f] / w[f][:, None]; done |= f
    out[~done] = img[m].mean(0); return out
def save(img, path, size, ql): Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS).save(path, quality=ql, method=6, exact=True)
def bake(name):
    d = read(f'{SRC}/{name}.bin'); V = d['pos'].reshape(-1, 3) / 60000.; N = unit(d['nrm'].reshape(-1, 3).astype(float)); C = d['fur'].reshape(-1, 4) / 127.; UV = d['uv'].reshape(-1, 2) / 65535.; X = d['idx'].reshape(-1, 3).astype(int); E = d['eye']; L = C[:, 3] * .06; at = d['at']; hu, hy, hz = at[3], at[6], at[7]; J = d['joints'].reshape(-1, 3)
    T = -np.ones((R, R), np.int32); B = np.zeros((R, R, 2), np.float32)
    for f, (a, b, c) in enumerate(UV[X] * R - .5):
        D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(D) < 1e-9: continue
        lo = np.maximum(0, np.floor(np.minimum(np.minimum(a, b), c)).astype(int)); hi = np.minimum(R - 1, np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)); x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D; w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / D; k = (v >= -1e-3) & (w >= -1e-3) & (v + w <= 1.001); T[y[k], x[k]] = f; B[y[k], x[k], 0] = v[k]; B[y[k], x[k], 1] = w[k]
    m = T >= 0; f = X[T[m]]; v, w = B[m].T; bc = np.stack([1 - v - w, v, w], 1); I = lambda A: np.einsum('ij,ij...->i...', bc, A[f]); p, n, c, l = I(V), unit(I(N)), unit(I(C[:, :3])), I(L)
    src = np.asarray(Image.open(f'{SRC}/{name}.webp').convert('RGB')).astype(np.float32); S = src.shape[0]; yy, xx = np.nonzero(m); fx, fy = (xx + .5) * S / R - .5, (yy + .5) * S / R - .5; x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int); g = lambda a, b: src[np.clip(b, 0, S - 1), np.clip(a, 0, S - 1)]; tx, ty = (fx - x0)[:, None], (fy - y0)[:, None]; pc = (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty
    # recolour: every painted colour pulls toward its nearest natural ones
    A = MAP[name] + DARK; a, b = np.array([k[0] for k in A], float), np.array([k[1] for k in A], float); dd = ((pc[:, None] - a[None]) ** 2).sum(-1); W = np.exp(-dd / 160.) + 1e-4 / (dd + 40); hq = (p - [0, hy, hz]) / hu; ear = ss(1.2, 2.0, hq[:, 1]) * ss(1.2, 1.8, np.abs(hq[:, 0])); pads = ss(-.45, -.7, n[:, 1]) * ss(.012, .006, p[:, 1]); mouth = ss(1.6, 2.3, hq[:, 2]) * ss(.6, .1, hq[:, 1]) * ss(2.3, 1.7, np.abs(hq[:, 0])); W[:, len(MAP[name]) - 1] *= ear; W[:, len(MAP[name])] *= mouth; W[:, len(MAP[name]) + 1] *= mouth; W[:, len(MAP[name]) + 2] *= pads; W /= W.sum(1, keepdims=True); hf = .9 * ss(-1.5, .2, hq[:, 2]) * ss(-1.5, 0., hq[:, 1]) if name == 'totcho' else 0. * p[:, 0]; mv = (W[:, 3] + W[:, 4]) * hf; W[:, 3:5] *= (1 - hf)[:, None]; W[:, 0] += mv; W /= W.sum(1, keepdims=True); col = (W[..., None] * b[None]).sum(1); dark = W[:, len(MAP[name]):].sum(1); isIn = W[:, len(MAP[name]) - 1]
    # the hair itself: long thin streaks that follow the coat, clumps, and paler or darker tips
    al = p - c * (p * c).sum(1, keepdims=True) * .90; s1 = vn(al * 1500) * .5 + vn(al * 760 + 5, 1) * .5; cl = vn(al * 210 + 9, 2) * .6 + vn(al * 95 + 3, 3) * .4; big = vn(p * 26 + 1, 4); furry = ss(.0012, .006, l) * (1 - dark) * (1 - .6 * isIn); amp = {'monty': 1.15, 'toka': .55, 'moomoo': .9, 'toby': 1., 'totcho': 1.2}[name]
    k = 1 + furry * amp * ((s1 - .5) * .36 + (cl - .5) * .30) + (big - .5) * .07; col = col * k[:, None]
    if name in ('monty', 'totcho', 'toby'): # banded hair: dark tips scattered over the back
        back = ss(J[3, 1] - .012, J[3, 1] + .030, p[:, 1]) * (p[:, 2] < .16) * furry; tip = ss(.54, .72, vn(al * np.array([330, 330, 330]) + 2, 6)) * back * (1 - ss(215, 235, col.min(1))); col = col * (1 - tip[:, None] * {'monty': .42, 'totcho': .30, 'toby': .20}[name])
    if name == 'moomoo': col += (ss(.55, .8, cl) * furry * (col.max(1) < 90) * 9)[:, None] * np.array([1.1, .95, .9]) # brown lights in a black coat
    if name in ('toka',): col -= ((.5 - cl) * furry * 9)[:, None] * np.array([.2, .5, 1.])
    # skin where no hair grows: nose, lips, pads, and thin hair inside the ears
    pad = (n[:, 1] < -.5) & (p[:, 1] < .006); fm = 1 - np.clip(dark * 1.2, 0, 1); fm = np.where(pad, 0, fm) * (1 - .62 * ss(.35, .8, isIn))
    img = np.zeros((R, R, 4), np.float32); img[m, :3] = np.clip(col, 0, 255) / 255; img[m, 3] = fm; o = bleed(img, m); o[..., 3] = .502 + .498 * np.clip(o[..., 3], 0, 1); save(o, f'{PUB}/cats/{name}.webp', 2048, 84); save(o, f'{PUB}/cats/{name}-s.webp', 1024, 84)
    pt = np.zeros((R, R, 4), np.float32); pt[m, :3] = pc / 255; pt[m, 3] = 1; pt = bleed(pt, m); pt[..., 3] = 1; save(pt, f'{PUB}/paint/{name}.webp', 1024, 88)
    # loose hairs over the coat, longest where the coat is
    rs = np.random.RandomState(7); ar = np.linalg.norm(np.cross(V[X[:, 1]] - V[X[:, 0]], V[X[:, 2]] - V[X[:, 0]]), axis=1); H = 20000 if name == 'totcho' else 15000; hp3 = (V - [0, hy, hz]) / hu; face = (np.linalg.norm(hp3, axis=1) < 6) * ss(-.8, 1.0, hp3[:, 2]); w = ar * (L[X].mean(1) > .004) * (1 - face[X].mean(1)) * ss(.022, .040, V[:, 1])[X].mean(1) * L[X].mean(1) ** .6; tri = rs.choice(len(X), H, p=w / w.sum()); u, v = rs.rand(2, H); fl = u + v > 1; u[fl], v[fl] = 1 - u[fl], 1 - v[fl]; bc = np.stack([1 - u - v, u, v], 1); I = lambda A: np.einsum('ij,ij...->i...', bc, A[X[tri]]); near = X[tri, np.argmax(bc, 1)]; hl = I(L) * (1.05 + .85 * rs.rand(H) ** 1.6)
    yt = V[:, 1].max(); fr = d['fur'].reshape(-1, 4).copy(); fr[:, 3] = np.round(fr[:, 3] * (1 - .92 * ss(yt - .030, yt - .010, V[:, 1]))); d['fur'] = fr.reshape(d['fur'].shape).astype(d['fur'].dtype); keep = {k: d[k] for k in ('pos', 'nrm', 'uv', 'si', 'sw', 'fur', 'ao', 'idx')}; pack(f'{PUB}/cats/{name}.pack', {**keep, 'hp': q(I(V), 60000, np.int16), 'hn': q(unit(I(N)), 127, np.int8), 'hc': q(np.concatenate([unit(I(C[:, :3])), np.minimum(1, hl / .06)[:, None]], 1), 127, np.int8), 'huv': q(I(UV), 65535, np.uint16), 'hsi': d['si'].reshape(-1, 4)[near], 'hsw': d['sw'].reshape(-1, 4)[near], 'wh': d['wh'], 'joints': d['joints'], 'eye': E, 'at': at}); open(f'{PUB}/cats/{name}-lod.bin', 'wb').write(d['lod'].astype('<u2').tobytes())
    print(name, len(V), 'points', [os.path.getsize(f'{PUB}/{q}') // 1024 for q in (f'cats/{name}.pack', f'cats/{name}.webp', f'cats/{name}-s.webp', f'paint/{name}.webp')], 'KB')
for n in sys.argv[2:] or MAP: bake(n)
