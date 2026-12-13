"""Frozen Titan boss art: the oni (p69) in the Glacier skin, with glowing eyes filling its own eye spots."""
import os, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'make_glacier_skin.py')).read().split('import os, sys')[0]
g = {'__file__': os.path.join(HERE, 'make_glacier_skin.py')}; exec(src, g)
S = 512
base = np.asarray(g['load']('p69', S)).astype(int)
R, G, B, A = base[..., 0], base[..., 1], base[..., 2], base[..., 3]
eye = (R > 170) & (G > 110) & (B < 110) & (A > 200)
lab, n = ndimage.label(eye)
keep = [i for i in range(1, n + 1) if (lab == i).sum() > 200]
eye = np.isin(lab, keep)
eye = ndimage.binary_closing(eye, iterations=2)
dist = ndimage.distance_transform_edt(eye)  # 0 at edge, larger inside
spots = []
for i in keep:
    ys, xs = np.where(lab == i); spots.append((xs.mean(), ys.mean()))

def eyes_layer(core, edge, glow):
    yy, xx = np.mgrid[0:S, 0:S].astype(float)
    t = np.zeros((S, S))
    for cx, cy in spots:
        t = np.maximum(t, np.clip(1 - np.hypot(xx - cx, (yy - cy) * 1.3) / 30, 0, 1))
    rgb = np.array(edge, float) * (1 - t[..., None]) + np.array(core, float) * t[..., None]
    a = np.clip(dist / 1.5, 0, 1) * eye
    lay = np.dstack([rgb, a * 255]).astype(np.uint8)
    gm = Image.fromarray((eye * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(12))
    gl = Image.new('RGBA', (S, S), glow + (0,)); gl.putalpha(gm.point(lambda v: int(v * .85)))
    return gl, Image.fromarray(lay, 'RGBA')

out = os.path.join(HERE, '..', 'assets', 'raid')
ice = g['glacier']('p69', 69)
gl, ey = eyes_layer((255, 255, 225), (255, 196, 20), (255, 210, 60))
ice.alpha_composite(gl); ice.alpha_composite(ey)
ice.save(os.path.join(out, 'titan.png'))
# silhouette for the frozen phase
sil = np.zeros((S, S, 4), np.uint8); sil[..., :3] = (18, 26, 48); sil[..., 3] = A
sh = Image.fromarray(sil, 'RGBA')
gl, ey = eyes_layer((240, 252, 255), (90, 200, 255), (110, 210, 255))
sh.alpha_composite(gl); sh.alpha_composite(ey)
sh.save(os.path.join(out, 'titan_shadow.png'))
print('ok', [(round(x), round(y)) for x, y in spots])
