"""Glacier skin (Frozen Titan event): see-through light-blue ice in chunky blocks, with sparkles."""
import math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','pets')+'/'
def load(pid,S=512): return Image.open(P+pid+'.png').convert('RGBA').resize((S,S),Image.LANCZOS)
def glacier(pid, seed=1, cell=72):
    src=load(pid); S=src.size[0]; a=np.array(src).astype(float)
    alpha=src.split()[3]; al=np.array(alpha).astype(float)/255
    lum=(0.3*a[...,0]+0.59*a[...,1]+0.11*a[...,2])/255
    r=random.Random(seed)
    # blocky facets: jittered grid of points -> each pixel takes the nearest point's tint (chunky ice blocks)
    pts=[]
    for gy in range(-1,S//cell+2):
        for gx in range(-1,S//cell+2):
            pts.append((gx*cell+r.uniform(-cell*.35,cell*.35), gy*cell+r.uniform(-cell*.35,cell*.35), r.uniform(0,1)))
    P_=np.array(pts)
    yy,xx=np.mgrid[0:S,0:S].astype(float)
    # nearest seed (coarse: compute on a smaller grid then upscale for speed)
    sm=256; f=S/sm
    ys,xs=np.mgrid[0:sm,0:sm].astype(float)*f
    d=(xs[...,None]-P_[:,0])**2+(ys[...,None]-P_[:,1])**2
    idx=d.argmin(axis=2)
    shade=P_[idx,2]
    shade=np.array(Image.fromarray((shade*255).astype(np.uint8)).resize((S,S),Image.NEAREST)).astype(float)/255
    idxm=np.array(Image.fromarray(idx.astype(np.uint16)).resize((S,S),Image.NEAREST))
    # facet edges
    edge=np.zeros((S,S),bool)
    edge[:,1:]|=idxm[:,1:]!=idxm[:,:-1]; edge[1:,:]|=idxm[1:,:]!=idxm[:-1,:]
    edge=np.array(Image.fromarray((edge*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))).astype(float)/255
    # colour: light ice blue, each block a slightly different blue, keep the sprite's shading faintly
    blue_lo=np.array([150,210,245]); blue_hi=np.array([225,246,255])
    t=np.clip(0.55*shade+0.45*lum,0,1)[...,None]
    col=blue_lo+(blue_hi-blue_lo)*t
    out=np.zeros((S,S,4))
    out[...,:3]=col
    # see-through: body ~55-70% opaque, varies by block
    out[...,3]=al*(95+60*shade)
    # facet edges: brighter, more opaque lines
    out[...,:3]=out[...,:3]*(1-edge[...,None]*.6)+np.array([255,255,255])*edge[...,None]*.6
    out[...,3]=np.maximum(out[...,3], al*edge*220)
    # outline from the original line art, in deep ice blue
    line=(lum<0.16)&(al>0.5)
    out[line,:3]=(40,110,175); out[line,3]=235
    im=Image.fromarray(np.clip(out,0,255).astype(np.uint8),'RGBA')
    # shine: diagonal glints and a top-left gloss, clipped to the body
    gl=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(gl)
    for i in range(3):
        r.uniform(-20,20); r.uniform(14,26)  # keep the random sequence the same
    pass  # no gloss oval
    gl=gl.filter(ImageFilter.GaussianBlur(2)); gl.putalpha(ImageChops.multiply(gl.split()[3],alpha))
    im=Image.alpha_composite(im,gl)
    # sparkle glints
    sp=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(sp)
    for i in range(22):
        x,y=r.randint(60,S-60),r.randint(60,S-60)
        if al[y,x]<0.5: continue
        s=r.choice([5,7,9,12,15])
        d.polygon([(x,y-s),(x+s*.25,y-s*.25),(x+s,y),(x+s*.25,y+s*.25),(x,y+s),(x-s*.25,y+s*.25),(x-s,y),(x-s*.25,y-s*.25)],fill=(255,255,255,255))
    im=Image.alpha_composite(im,sp)
    # a few sparkles floating around the sprite
    sp2=Image.new('RGBA',(S,S),(0,0,0,0)); d2=ImageDraw.Draw(sp2)
    for i in range(8):
        ang=r.uniform(0,6.28); rad=r.uniform(.40,.49)*S
        x=S/2+math.cos(ang)*rad; y=S/2+math.sin(ang)*rad*.92; s=r.choice([6,9,13])
        d2.polygon([(x,y-s),(x+s*.25,y-s*.25),(x+s,y),(x+s*.25,y+s*.25),(x,y+s),(x-s*.25,y+s*.25),(x-s,y),(x-s*.25,y-s*.25)],fill=(235,250,255,240))
    # soft cold glow
    g=alpha.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(14))
    glow=Image.new('RGBA',(S,S),(170,225,255,0)); glow.putalpha(g.point(lambda v:int(v*.55)))
    return Image.alpha_composite(Image.alpha_composite(glow,im),sp2)

import os, sys
OUT='/home/claude/sproutling-app/public/skins/glacier'
os.makedirs(OUT, exist_ok=True)
for n in range(1, 95):
    pid = 'p%02d' % n
    im = glacier(pid, n)
    im = im.resize((256, 256), Image.LANCZOS)
    im.save(f'{OUT}/{pid}.png', optimize=False)
print('done')
