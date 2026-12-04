"""Ink skin (old black-and-white cartoon look): pure black and white, no grey, with a thick black outline.
Usage: python3 scripts/make_ink_skin.py assets/pets public/skins/mono
"""
import sys, numpy as np
from PIL import Image, ImageFilter
def hexc(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],dtype=np.float32)
def dil(m,r): return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r*2+1)),dtype=np.float32)/255
def ero(m,r): return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MinFilter(r*2+1)),dtype=np.float32)/255
def blur(m,r): return np.asarray(Image.fromarray((np.clip(m,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)),dtype=np.float32)/255
def make(path, v, seed=1):
    a=np.asarray(Image.open(path).convert('RGBA'),dtype=np.float32)/255
    rgb,al=a[...,:3],a[...,3]; h,w=al.shape
    lum=0.299*rgb[...,0]+0.587*rgb[...,1]+0.114*rgb[...,2]
    # local contrast so light-colored pets still get black areas
    loc=blur(lum*al+0.5*(1-al),12)
    l=np.clip((lum-loc)*1.6+0.55,0,1)
    l=0.55*l+0.45*lum
    if v=='A':
        stops=[(0,'#0b0b0b'),(.38,'#0b0b0b'),(.39,'#7d7d7d'),(.62,'#7d7d7d'),(.63,'#fbfbf8'),(1,'#fbfbf8')]
    else:
        stops=[(0,'#0d0b09'),(.36,'#0d0b09'),(.37,'#8a8070'),(.6,'#8a8070'),(.61,'#f4ead4'),(1,'#f4ead4')]
    xs=np.array([s[0] for s in stops]); cs=np.array([hexc(s[1]) for s in stops])
    res=np.stack([np.interp(l,xs,cs[:,k]) for k in range(3)],-1)
    # keep original dark lines black
    line=(lum<0.25)&(al>0.5)
    res[line]=cs[0]
    bin_=(al>0.5).astype(np.float32)
    r=max(2,w//80)
    out=dil(bin_,r)
    newal=np.maximum(al,out)
    ring=(out>0.5)&(al<0.5)
    # inner outline too
    inner=(bin_-ero(bin_,1))>0.5
    res[inner]=cs[0]
    res=res*(al[...,None]>0)+0
    res[ring]=cs[0]
    if v in('B','C'):
        rng=np.random.default_rng(seed)
        g=rng.normal(0,1,(h,w)); g=blur((g*0.5+0.5),0.6)-0.5
        res=res+g[...,None]*40
        # soft vignette shading toward the edge of the body
        d=blur(bin_,w/18)
        res=res*(0.78+0.22*np.clip(d*1.4,0,1))[...,None]
    if v=='C':
        rng=np.random.default_rng(seed+5)
        # ink drips from the lower outline
        ys=np.where(bin_.any(1))[0]; bottom=ys.max()
        for _ in range(4):
            x=int(rng.uniform(.25,.75)*w)
            col=np.where(bin_[:,x]>0)[0]
            if not len(col): continue
            y0=col.max(); ln=int(rng.uniform(.04,.10)*h); rw=max(2,int(w*rng.uniform(.012,.022)))
            for yy in range(y0, min(h-1,y0+ln)):
                t=(yy-y0)/ln; ww=rw*(1-0.3*t)
                newal[yy,int(x-ww):int(x+ww)+1]=1; res[yy,int(x-ww):int(x+ww)+1]=cs[0]
            yb=min(h-rw-1,y0+ln); 
            Y,X=np.ogrid[:h,:w]; m=(Y-yb)**2+(X-x)**2<= (rw*1.5)**2
            newal[m]=1; res[m]=cs[0]
    res=np.clip(res,0,255)
    return Image.fromarray(np.dstack([res,newal*255]).astype(np.uint8),'RGBA')

def make_bw(path, t=0.42):
    """Two tones only. Light areas lean white so faces and bodies read like an old cartoon."""
    a=np.asarray(Image.open(path).convert('RGBA'),dtype=np.float32)/255
    rgb,al=a[...,:3],a[...,3]; h,w=al.shape
    lum=0.299*rgb[...,0]+0.587*rgb[...,1]+0.114*rgb[...,2]
    loc=blur(lum*al+0.5*(1-al),12)
    l=np.clip((lum-loc)*1.6+0.55,0,1); l=0.55*l+0.45*lum
    ink=hexc('#0b0b0b'); paper=hexc('#fdfdfb')
    white=(l>t)&~((lum<0.25)&(al>0.5))
    white=blur(white.astype(np.float32),0.8)>0.5  # clean up specks
    res=np.where(white[...,None],paper,ink).astype(np.float32)
    bin_=(al>0.5).astype(np.float32)
    res[(bin_-ero(bin_,1))>0.5]=ink
    r=max(2,w//80); out=dil(bin_,r); newal=np.maximum(al,out)
    res[(out>0.5)&(al<0.5)]=ink
    return Image.fromarray(np.dstack([res,newal*255]).astype(np.uint8),'RGBA')


if __name__ == '__main__':
    import os
    src_dir, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    for f in sorted(os.listdir(src_dir)):
        if f.endswith('.png'):
            make_bw(f'{src_dir}/{f}').quantize(colors=32, method=Image.Quantize.FASTOCTREE).save(f'{out_dir}/{f}', optimize=True)
    print('done')
