#!/usr/bin/env python3
"""Original, deterministic cartographic illustration for the frozen V93 grids.

Input: JSON from export-art-grid.mjs. Creates native-resolution WebP backgrounds
and the Ancient City landmark. Nothing in this script writes gameplay data.
Pillow is used as a drawing surface; no source map is altered or copied.
"""
import json, math, random, sys
from pathlib import Path
from collections import defaultdict
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree

TAU=math.tau
PALETTES={
 'Golden fields':('#d6bd78','#e6ce86','#a98b4e','#8b7747'),
 'Enchanted woodland':('#a3b780','#728f62','#4b7653','#375b45'),
 'Snowfields':('#e4e6df','#f2f0e9','#acbec2','#7c959d'),
 'Mediterranean vineyards':('#cbb888','#a3ac73','#936b4e','#777c4e'),
 'Sapphire Highlands':('#b2c7a6','#a2bfc1','#638f9b','#546e6e'),
 'Dunes and oases':('#e3c18a','#ebd098','#bc9361','#a07b4f'),
 'Heather moors':('#b8a9b5','#aaaeb0','#977c9c','#695c78'),
 'Rust foothills':('#c7a27b','#d3b38a','#ab7456','#875a44'),
 'Jungle':('#9eb17d','#9ab879','#567b50','#3b654b'),
 'Cornfields':('#d8c28a','#e8d59b','#b99b52','#958349'),
 'Marsh':('#a9ba8d','#b3c2a1','#7b9f82','#52736a'),
 'Darklands':('#9c9b8e','#8c9583','#686b68','#50594d'),
 'Open meadows':('#c9cd9b','#d5d5a9','#9ea76f','#788451'),
}
def rgb(c):
    if isinstance(c,tuple):return c
    return tuple(int(c[i:i+2],16) for i in (1,3,5))
def mix(a,b,t):
    return tuple(round(x+(y-x)*t) for x,y in zip(rgb(a),rgb(b)))
def shade(c,f):
    return tuple(max(0,min(255,round(x*f))) for x in rgb(c))
def ring(x,y,r):
    return [(x+math.cos(i*TAU/6)*r,y+math.sin(i*TAU/6)*r) for i in range(6)]
def smooth(points,n=5):
    """Catmull-Rom interpolation; use for rivers and hand-inked contours."""
    if len(points)<2:return points
    p=[points[0],*points,points[-1]];out=[]
    for i in range(1,len(p)-2):
        a,b,c,d=p[i-1:i+3]
        for j in range(n):
            t=j/n;t2=t*t;t3=t*t2
            out.append(tuple(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3) for k in (0,1)))
    return out+[points[-1]]
class Ink:
    def __init__(self,img,scale=1):self.d=ImageDraw.Draw(img);self.s=scale
    def p(self,pts):return [(round(x*self.s),round(y*self.s)) for x,y in pts]
    def poly(self,pts,fill,outline=None,w=.65):
        q=self.p(pts);self.d.polygon(q,fill=fill)
        if outline:self.d.line(q+[q[0]],fill=outline,width=max(1,round(w*self.s)),joint='curve')
    def line(self,pts,c,w=.65): self.d.line(self.p(pts),fill=c,width=max(1,round(w*self.s)),joint='curve')
    def curve(self,pts,c,w=.65): self.line(smooth(pts),c,w)
    def oval(self,x,y,rx,ry,c,outline=None,w=.6):
        self.d.ellipse([round((x-rx)*self.s),round((y-ry)*self.s),round((x+rx)*self.s),round((y+ry)*self.s)],fill=c,outline=outline,width=max(1,round(w*self.s)))
    def rect(self,x,y,w,h,c,outline=None):self.poly([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],c,outline)

def pine(k,x,y,s,rng,colors=None):
    dark,mid,light=colors or ('#354d3a','#4f6c46','#819359')
    k.oval(x+2*s,y+1*s,3.8*s,1.3*s,'#85835d')
    for h,w in ((0,3.3),(-2.2,2.7),(-4.3,1.9)):
        pts=[(x,y+(h-6.2)*s),(x-w*s,y+(h+.9)*s),(x-.8*s,y+(h+.25)*s),(x,y+(h+1.25)*s),(x+w*s,y+(h+.65)*s)]
        k.poly(pts,mid,dark,.52)
        k.poly([pts[0],pts[1],(x,y+(h+.1)*s)],light)
        k.line([(x,y+(h-4.9)*s),(x+1.5*s,y+(h-.2)*s)],dark,.46)
    k.line([(x,y-1*s),(x,y+1.4*s)],'#67543c',.62)
def broadleaf(k,x,y,s,rng,colors=None):
    dark,mid,light=colors or ('#486747','#71975e','#a6bd79')
    k.oval(x+2*s,y+.9*s,4*s,1.45*s,'#83936b')
    k.line([(x,y+1.1*s),(x-.5*s,y-5.3*s)],'#72593b',1.25*s)
    for dx,dy,z in [(-2,-4,2.9),(1.8,-5,2.8),(.1,-7,3.2),(-.6,-3.6,2.7)]:
        k.oval(x+dx*s,y+dy*s,z*s,2.2*s,mid,dark,.55)
        k.oval(x+(dx-.8)*s,y+(dy-.65)*s,z*.57*s,1.05*s,light)
    for _ in range(3):
        a=rng.uniform(-2.7,2.7)*s;b=rng.uniform(-6.8,-4)*s
        k.line([(x+a,y+b),(x+a+1.1*s,y+b+.7*s)],dark,.48)
def palm(k,x,y,s,rng):
    k.curve([(x,y),(x+.7*s,y-3*s),(x-.4*s,y-7.5*s)],'#856443',1.05*s)
    for i in range(6):
        a=TAU*i/6+rng.uniform(-.2,.2);dx=math.cos(a)*4.5*s;dy=math.sin(a)*2.5*s
        pts=[(x-.4*s,y-7.5*s),(x+dx*.5,y-9*s+dy*.5),(x+dx,y-6.5*s+dy)]
        k.curve(pts,'#4e7345',1.2*s);k.curve(pts,'#a1a46b',.45)
def grass(k,x,y,s,rng,col='#8d925f'):
    k.line([(x-s,y),(x-.9*s,y-1.6*s),(x,y),(x+.5*s,y-2.2*s),(x+1.1*s,y)],col,.55)
def rock(k,x,y,s,rng,colors=('#8c8871','#b7b29a','#696b61')):
    m,l,d=colors
    pts=[(x-2.9*s,y+.2*s),(x-1.7*s,y-2.1*s),(x+.2*s,y-3*s),(x+2.9*s,y-.8*s),(x+1.8*s,y+1*s),(x-.5*s,y+1.4*s)]
    k.poly(pts,m,d,.6);k.poly(pts[:3]+[(x+.3*s,y-.5*s)],l);k.line([(x+.2*s,y-3*s),(x+.3*s,y-.5*s),(x+1.8*s,y+1*s)],d,.52)
def field(k,x,y,w,h,ang,rng,colors):
    c1,c2,ink=colors
    # An entire irregular parcel, not a hex stamp; continuous parallel furrows.
    def trans(a,b):return(x+a*math.cos(ang)-b*math.sin(ang),y+a*math.sin(ang)+b*math.cos(ang))
    pts=[trans(-w,-h*.83),trans(w*.78,-h),trans(w,-h*.65),trans(w*.86,h*.85),trans(-w*.8,h),trans(-w,h*.61)]
    k.poly(pts,c1,ink,.65)
    for j in range(-int(h*.70),int(h*.8)+1,max(2,int(h/6))):
        k.curve([trans(-w*.77,j),trans(-w*.25,j+rng.uniform(-1,1)),trans(w*.28,j+rng.uniform(-1,1)),trans(w*.77,j)],ink,.55)
        k.line([trans(-w*.70,j+1.2),trans(w*.72,j+1.2)],c2,.7)
    for a,b in [(-w,-h*.83),(w*.86,h*.85)]:k.oval(*trans(a,b),.8,.65,ink)
def dune(k,x,y,s,rng,base='#e4c28a'):
    pts=[(x-s,y+3),(x-s*.45,y-s*.12),(x+s*.05,y-s*.36),(x+s*.6,y-s*.15),(x+s,y)]
    lower=[(x+s*.7,y+s*.12),(x+s*.22,y+s*.22),(x-s*.32,y+s*.32),(x-s,y+3)]
    k.poly(smooth(pts)+smooth(lower),mix(base,'#a67a47',.24))
    k.curve(pts,mix(base,'#8e653e',.58),.8)
    k.curve([(x-s*.85,y+4),(x-s*.35,y+7),(x+s*.18,y+s*.28),(x+s*.65,y+4)],mix(base,'#aa8455',.44),.6)
    for _ in range(5):
        a=rng.uniform(-.1,.65)*s;k.line([(x+a,y+1),(x+a+s*.06,y+3)],'#ba925b',.45)
def hill(k,x,y,s,rng,base,rocky=False):
    a=base[0];b=base[1];c=base[2];ink=base[3]
    curve=[(x-s,y+3),(x-s*.62,y-s*.17),(x-s*.16,y-s*.32),(x+s*.15,y-s*.37),(x+s*.48,y-s*.15),(x+s,y+2)]
    k.poly(smooth(curve)+[(x+s*.5,y+s*.18),(x-s*.5,y+s*.16)],mix(a,c,.28))
    k.curve(curve,ink,.76)
    for i in range(8):
        f=i/8;k.curve([(x-s*.2+f*s*.65,y-s*.24+f*s*.07),(x+f*s*.73,y-s*.10+f*s*.06),(x+f*s*.75+2,y+s*.11)],ink,.48)
    if rocky:rock(k,x+s*.1,y-s*.25,s*.20,rng,(c,b,ink))
def peak(k,x,y,w,h,rng,base):
    # Unique jagged peak geometry; overlapping peaks form a continuous range.
    dark,mid,light=base
    top=(x+rng.uniform(-w*.18,w*.18),y-h)
    left=[(x-w*.72,y+h*.04),(x-w*.49,y-h*.28),(x-w*.32,y-h*.23),(x-w*.1,y-h*.68),top]
    right=[(x+w*.18,y-h*.62),(x+w*.33,y-h*.58),(x+w*.46,y-h*.20),(x+w*.78,y+h*.07)]
    ridge=[top,(x+w*.04,y-h*.69),(x-w*.035,y-h*.36),(x+w*.13,y-h*.07),(x+w*.02,y+h*.12)]
    k.poly(left+right+[(x+w*.21,y+h*.18),(x-w*.32,y+h*.18)],mid,dark,.8)
    k.poly(left+ridge[1:]+[(x-w*.32,y+h*.18)],light)
    k.poly(ridge+[(x+w*.21,y+h*.18),right[-1],*right[-2::-1]],mid,dark,.35)
    k.curve(ridge,dark,.78)
    for i in range(9):
        f=(i+1)/11;xx=x+w*(.05+f*.42);yy=y-h*(.67-f*.54)
        k.line([(xx,yy),(xx+w*.11,yy+h*.21),(xx+w*.21,yy+h*.29)],dark,.58)
    for i in range(5):
        f=(i+1)/7;xx=x-w*(.12+f*.35);yy=y-h*(.51-f*.25)
        k.line([(xx,yy),(xx-w*.15,yy+h*.23)],mix(light,dark,.38),.48)
def crystal(k,x,y,s,rng):
    for dx,h,w in [(-2,6,2.3),(1.1,10,3),(4,5,1.9)]:
        x1=x+dx*s
        pts=[(x1-w*s,y),(x1-w*.56*s,y-h*.7*s),(x1,y-h*s),(x1+w*.64*s,y-h*.72*s),(x1+w*s,y)]
        k.poly(pts,'#84afb0','#526e7f',.7)
        k.poly([pts[0],pts[1],pts[2],(x1+.15*s,y)],'#c6e1d3')
        k.line([pts[2],(x1+.15*s,y)],'#5a8494',.65)
def heather(k,x,y,s,rng):
    for i in range(5):
        dx=rng.uniform(-2.2,2.2)*s;dy=rng.uniform(-2,1.5)*s
        k.line([(x+dx,y+dy+1.6*s),(x+dx,y+dy-1.2*s)],'#596b56',.5)
        k.oval(x+dx,y+dy-.75*s,.8*s,.65*s,['#9d779c','#85658d','#bf94b5'][i%3],'#785e7b',.35)
def reeds(k,x,y,s,rng):
    for i in range(4):
        dx=rng.uniform(-2,2)*s;h=rng.uniform(1.6,3.8)*s
        k.line([(x+dx,y),(x+dx+.5*s,y-h)],'#6a7c49',.68)
        k.line([(x+dx+.5*s,y-h),(x+dx+.6*s,y-h+1.2*s)],'#766443',.95)
def oasis(k,x,y,rng,s):
    k.oval(x,y,5.4*s,2.9*s,'#82a8a2','#5e887d',.5)
    k.curve([(x-3.8*s,y),(x,y-1.2*s),(x+3.1*s,y)],'#bdcfc0',.7)
    for a in range(3):palm(k,x+math.cos(a*2.1)*6*s,y+math.sin(a*2.1)*3.2*s,.72*s,rng)
def caravan(k,x,y,s):
    # Tiny decorative caravan: no named site or road.
    for i in range(3):
        xx=x+i*5.7*s;yy=y+i*1.6*s
        k.oval(xx,yy,2*s,1.1*s,'#aa8758','#76583c',.45)
        k.line([(xx-1.5*s,yy),(xx-1.8*s,yy+1.7*s),(xx+.7*s,yy+1.4*s)],'#70563a',.6)
        k.line([(xx+1.5*s,yy),(xx+2.2*s,yy-2*s)],'#70563a',.7)

def components(hexes,by,key,kind):
    left={h['id'] for h in hexes if key(h)==kind};out=[]
    while left:
        a=min(left);left.remove(a);q=[by[a]]
        for h in q:
            for n in h['neighbors']:
                if n in left:left.remove(n);q.append(by[n])
        out.append(q)
    return out
def render(m,root):
    n=len(m['P']);r=m['r'];scale={3:1.55,5:1.7,6:1.8,8:2.0}[n];W,H=round(2400*scale),round(1800*scale)
    rng=random.Random(93188+n);rs=np.random.default_rng(93188+n)
    hexes=m['hexes'];by={h['id']:h for h in hexes};coords=np.array([(h['x'],h['y']) for h in hexes]);tree=cKDTree(coords)
    def at(x,y):
        d,i=tree.query([x,y]);return hexes[i] if d<=r*.94 else None
    def chosen(x,y,kind,terrain=None):
        h=at(x,y);return h and h['biome']==kind and (terrain is None or h['terrain'] in terrain)
    # Continuous pigment wash, fine paper grain and coast-following land mask.
    bw,bh=1200,900;low=Image.new('RGB',(bw,bh),'#719ba9');dk=Ink(low,.5)
    land=Image.new('L',(W,H),0);ld=ImageDraw.Draw(land)
    for h in hexes:
        pal=PALETTES[h['biome']];base=pal[0]
        if h['terrain']=='mountain':base=mix(base,'#a7a08a',.45)
        if h['terrain']=='forest':base=mix(base,'#8b9b70',.42)
        dk.poly(ring(h['x'],h['y'],r+.35),base)
        ld.polygon([(round(x*scale),round(y*scale)) for x,y in ring(h['x'],h['y'],r+.18)],fill=255)
    wash=low.filter(ImageFilter.GaussianBlur(radius=3.0))
    a=np.asarray(wash).astype(np.float32)
    for sz,amp in [(23,8),(70,5),(210,3),(600,1.7)]:
        noise=rs.integers(30,226,(max(3,int(sz*.75)),sz),dtype=np.uint8)
        f=np.asarray(Image.fromarray(noise).resize((bw,bh),Image.Resampling.BICUBIC)).astype(np.float32)
        a+=(f[:,:,None]-128)/64*amp
    base=Image.fromarray(np.uint8(np.clip(a,0,255))).resize((W,H),Image.Resampling.LANCZOS)
    # Exact land-mask outline with separate water edge; no illustrative ocean
    # in any playable tile center. Rounded edges are a visual bevel only.
    ocean=Image.new('RGB',(W,H),'#6b96a7')
    waterwash=Image.new('RGB',(bw,bh),'#709aaa')
    aa=np.array(waterwash,dtype=np.float32)
    f=np.asarray(Image.fromarray(rs.integers(0,255,(100,140),dtype=np.uint8)).resize((bw,bh),Image.Resampling.BICUBIC)).astype(float)
    aa+=(f[:,:,None]-127)/55
    ocean=Image.fromarray(np.uint8(np.clip(aa,0,255))).resize((W,H),Image.Resampling.BICUBIC)
    # thin surf and cliff band
    outer=land.filter(ImageFilter.MaxFilter(9));ocean.paste('#a3b9b4',(0,0,W,H),outer)
    coast=land.filter(ImageFilter.MaxFilter(5));ocean.paste('#535c50',(0,0,W,H),coast)
    ocean.paste('#d0b38b',(0,0,W,H),land)
    inner=land.filter(ImageFilter.MinFilter(5));ocean.paste(base,(0,0),inner)
    img=ocean;k=Ink(img,scale)
    # Coast hatching, following actual boundary edges rather than creating new bays.
    for h in hexes:
        if len(h['neighbors'])==6:continue
        vs=ring(h['x'],h['y'],r)
        for i in range(6):
            a0,b0=vs[i],vs[(i+1)%6];mx,my=(a0[0]+b0[0])/2,(a0[1]+b0[1])/2
            # Outward test slightly past the edge.
            ox,oy=mx+(mx-h['x'])*.15,my+(my-h['y'])*.15
            if at(ox,oy):continue
            for j in range(1,5):
                t=j/5;x=a0[0]+t*(b0[0]-a0[0]);y=a0[1]+t*(b0[1]-a0[1])
                k.line([(x,y),(x+(h['x']-x)*.10,y+(h['y']-y)*.10)],'#a48763',.75)
    # Background motifs use a world-space jittered sampling grid, not tile
    # boundaries. Each crop/dune/grove is a unique organic drawing.
    kinds=list(PALETTES)
    spacing=r*.52
    for y0 in np.arange(60,1740,spacing):
        for x0 in np.arange(60,2340,spacing):
            x=x0+rng.uniform(-.47,.47)*spacing;y=y0+rng.uniform(-.47,.47)*spacing
            h=at(x,y)
            if not h or h['terrain'] not in ('grassland','hill') or h['id']=='h0_0':continue
            name=h['biome'];pal=PALETTES[name];sz=r/27*rng.uniform(.8,1.2)
            v=rng.random()
            # Larger meadow clearings and irregular dense patches emerge from
            # a low frequency landscape field, not a row of identical stamps.
            frequency=.5+.24*math.sin(x/54+y/123)+.16*math.cos(y/67-x/87)
            if rng.random()>.35+frequency:continue
            if name in ('Golden fields','Cornfields','Mediterranean vineyards'):
                if v<.26 and all(chosen(x+dx*r*.42,y+dy*r*.42,name,('grassland','hill')) for dx,dy in [(-1,0),(1,0),(0,-1),(0,1)]):
                    field(k,x,y,r*rng.uniform(.30,.58),r*rng.uniform(.17,.30),rng.uniform(-.55,.5),rng,(mix(pal[1],pal[2],rng.uniform(.08,.38)),pal[1],mix(pal[3],pal[2],.24)))
                elif name=='Mediterranean vineyards' and v<.49:broadleaf(k,x,y,.65*sz,rng,('#666f49','#8b9961','#b4b781'))
                elif name=='Mediterranean vineyards' and v<.64:
                    rock(k,x,y,1.3*sz,rng,('#b19772','#deca9f','#8e7456'))
                    k.line([(x-2.5*sz,y),(x+.7*sz,y-.6*sz),(x+2.6*sz,y-.3*sz)],'#ad8f65',.65)
                else:grass(k,x,y,sz,rng,pal[3])
            elif name=='Snowfields':
                if v<.27:hill(k,x,y,r*.47,rng,pal)
                elif v<.45:pine(k,x,y,.68*sz,rng,('#718487','#a5b1ad','#e6e8df'))
                else:k.line([(x-2.3*sz,y),(x+1*sz,y-.5*sz),(x+3.8*sz,y)],'#a9b7ba',.56)
            elif name=='Dunes and oases':
                if v<.55:dune(k,x,y,r*.35,rng,pal[0])
                elif v<.57:oasis(k,x,y,rng,.65*sz)
                elif v<.592:caravan(k,x,y,.68*sz)
                else:grass(k,x,y,.64*sz,rng,'#bc9c69')
            elif name=='Enchanted woodland':
                if v<.60:broadleaf(k,x,y,sz,rng,('#44654b','#70965e','#b1c987'))
                elif v<.84:heather(k,x,y,.78*sz,rng)
                else:grass(k,x,y,sz,rng,pal[3])
            elif name=='Jungle':
                if v<.55:broadleaf(k,x,y,1.1*sz,rng,('#426441','#689759','#a1b76c'))
                elif v<.8:palm(k,x,y,sz,rng)
                else:grass(k,x,y,sz,rng,pal[3])
            elif name=='Sapphire Highlands':
                if v<.20:crystal(k,x,y,.74*sz,rng)
                elif v<.45:hill(k,x,y,r*.37,rng,pal,True)
                else:grass(k,x,y,sz,rng,pal[3])
            elif name=='Rust foothills':
                if v<.4:hill(k,x,y,r*.4,rng,pal,True)
                elif v<.65:rock(k,x,y,.8*sz,rng,('#b5815b','#d4b28b','#8b604a'))
                else:grass(k,x,y,.8*sz,rng,pal[3])
            elif name=='Heather moors':
                if v<.48:heather(k,x,y,sz,rng)
                elif v<.68:pine(k,x,y,.78*sz,rng,('#444d48','#656c62','#97a08d'))
                elif v<.86:rock(k,x,y,.85*sz,rng,('#8b8b91','#b3b0b3','#665c66'))
                else:grass(k,x,y,sz,rng,pal[3])
            elif name=='Marsh':
                if v<.53:reeds(k,x,y,sz,rng)
                elif v<.72:
                    k.oval(x,y,3.8*sz,1.7*sz,'#92b4ac','#76998b',.45);reeds(k,x+3*sz,y+.3*sz,.65*sz,rng)
                else:broadleaf(k,x,y,.64*sz,rng,('#6c795d','#8aa06d','#b0bc88'))
            elif name=='Darklands':
                if v<.42:pine(k,x,y,sz,rng,('#414d42','#666d5e','#8e9382'))
                elif v<.75:rock(k,x,y,.77*sz,rng)
                else:grass(k,x,y,sz,rng,pal[3])
            else:
                if v<.18:hill(k,x,y,r*.36,rng,pal)
                elif v<.29:broadleaf(k,x,y,.68*sz,rng,('#697755','#8ba16f','#b7c88c'))
                else:grass(k,x,y,sz,rng,pal[3])
    # Explicit hill terrain has a recognizable low rounded ridge.
    for g in components(hexes,by,lambda h:h['terrain'],'hill'):
        for h in g:
            pal=PALETTES[h['biome']];hill(k,h['x'],h['y'],r*.67,rng,pal,True)
    # Whole connected forest footprints are one densely interlocking canopy.
    for g in components(hexes,by,lambda h:h['terrain'],'forest'):
        pts=[];ids={h['id'] for h in g}
        minx=min(h['x']-r for h in g);maxx=max(h['x']+r for h in g)
        miny=min(h['y']-r for h in g);maxy=max(h['y']+r for h in g)
        for y in np.arange(miny,maxy,r*.23):
            for x in np.arange(minx,maxx,r*.24):
                xx=x+rng.uniform(-.12,.12)*r;yy=y+rng.uniform(-.12,.12)*r;t=at(xx,yy)
                if t and t['id'] in ids:pts.append((xx,yy,t))
        for x,y,h in sorted(pts,key=lambda p:p[1]):
            z=r/20*rng.uniform(.70,1.18);pine(k,x,y,z,rng,('#344c38','#526d46','#85965d') if h['biome']!='Snowfields' else ('#657778','#8d9f9e','#e6e9e1'))
    # Layered peaks across each mountain component, not a repeated tile image.
    for g in components(hexes,by,lambda h:h['terrain'],'mountain'):
        pts=[]
        for h in g:
            pts.append((h['x']+rng.uniform(-.21,.21)*r,h['y']+r*.36,h))
            if rng.random()<.40:pts.append((h['x']-r*.34,h['y']+r*.5,h))
        for x,y,h in sorted(pts,key=lambda p:p[1]):
            colors=('#5c5b52','#999488','#c6bdab')
            if h['biome']=='Snowfields':colors=('#677779','#a4b0b1','#ecece5')
            if h['biome']=='Rust foothills':colors=('#765344','#af8369','#d0b28f')
            if h['biome']=='Heather moors':colors=('#5c5863','#99919b','#c1b6bb')
            peak(k,x,y,r*rng.uniform(.97,1.24),r*rng.uniform(1.05,1.55),rng,colors)
    # River centerline through the designated connected river tiles only.
    # A branch is rendered separately so no line connects non-adjacent tiles.
    for g in components(hexes,by,lambda h:h['terrain'],'river'):
        ids={h['id'] for h in g};edges=set()
        for h in g:
            for nid in h['neighbors']:
                if nid not in ids or tuple(sorted([h['id'],nid])) in edges:continue
                edges.add(tuple(sorted([h['id'],nid])));t=by[nid]
                x,y=h['x'],h['y'];u,v=t['x'],t['y']
                dx,dy=u-x,v-y;norm=math.hypot(dx,dy);off=rng.uniform(-.17,.17)*r
                p=[(x,y),(x+dx*.36-dy/norm*off,y+dy*.36+dx/norm*off),(x+dx*.68+dy/norm*off*.55,y+dy*.68-dx/norm*off*.55),(u,v)]
                k.curve(p,'#52695f',r*.14);k.curve(p,'#6a9da7',r*.098);k.curve(p,'#b4d1cb',r*.026)
        for h in g:
            if len(h['neighbors'])<6:
                cx,cy=h['x'],h['y'];vs=ring(cx,cy,r)
                for i in range(6):
                    a,b=vs[i],vs[(i+1)%6];mx,my=(a[0]+b[0])/2,(a[1]+b[1])/2
                    if not at(mx+(mx-cx)*.18,my+(my-cy)*.18):
                        k.curve([(cx,cy),((cx+mx)/2,(cy+my)/2),(mx,my)],'#6a9da7',r*.095);break
    # Themed, small bespoke coastal details. The cliffs follow the existing
    # coastline and do not create an island, lake, pass, bridge or terrain tile.
    for biome in ('Mediterranean vineyards','Sapphire Highlands','Heather moors'):
        candidates=[h for h in hexes if h['biome']==biome and h['terrain']=='grassland' and len(h['neighbors'])<6]
        if not candidates:continue
        coast=sorted(candidates,key=lambda h:(h['y'],h['x']))
        for h in coast[1::max(2,len(coast)//4)]:
            x,y=h['x'],h['y'];vs=ring(x,y,r)
            for i in range(6):
                a0,b0=vs[i],vs[(i+1)%6];mx,my=(a0[0]+b0[0])/2,(a0[1]+b0[1])/2
                if at(mx+(mx-x)*.18,my+(my-y)*.18):continue
                dx,dy=(x-mx)*.19,(y-my)*.19
                p=[(mx+(a0[0]-mx)*.52,my+(a0[1]-my)*.52),(mx+(b0[0]-mx)*.52,my+(b0[1]-my)*.52)]
                ink='#946d49' if biome=='Mediterranean vineyards' else '#777783'
                sand='#d7bd93' if biome=='Mediterranean vineyards' else '#a8afb1'
                k.poly(p+[(p[1][0]+dx,p[1][1]+dy),(p[0][0]+dx,p[0][1]+dy)],sand,ink,.75)
                for t in (.15,.38,.62,.85):
                    xx=p[0][0]+(p[1][0]-p[0][0])*t;yy=p[0][1]+(p[1][1]-p[0][1])*t
                    k.line([(xx,yy),(xx+dx*.84,yy+dy*.84)],ink,.55)
                if biome=='Sapphire Highlands':
                    # A tiny coastal cascade on the actual cliff: no new river.
                    k.line([(mx+dx,my+dy),(mx+dx*.3,my+dy*.3),(mx,my)],'#5d8a99',r*.10)
                    k.line([(mx+dx,my+dy),(mx+dx*.3,my+dy*.3),(mx,my)],'#e5ece1',r*.036)
                break
    # A handful of additional pen lines in the surrounding sea.
    for _ in range(1100):
        x=rng.uniform(0,2400);y=rng.uniform(0,1800)
        if at(x,y):continue
        if at(x+9,y) or at(x-9,y):continue
        s=rng.uniform(3,10)
        k.curve([(x-s,y),(x,y-1.4),(x+s,y)],'#85aab1' if rng.random()<.6 else '#638d9d',.52)
    # All named sites and ownership remain in the independent SVG game overlay.
    p=root/m['art'];img.save(p,'WEBP',quality=84,method=6)
    img.resize((1200,900),Image.Resampling.LANCZOS).save('/tmp/v93-preview-'+str(n)+'.png')
    print(f'{n}p {W}x{H} ({2*r*scale:.1f} px/hex), {p.stat().st_size:,} bytes',flush=True)

def city(root):
    im=Image.new('RGBA',(400,400),(0,0,0,0));k=Ink(im,2);rng=random.Random(93)
    # Isometric citadel: terraced foundation, curtain walls, many distinct
    # towers and terracotta roofs, gatehouse, gilded central keep.
    k.oval(101,157,77,22,(55,48,38,78))
    ink='#5d4c37';light='#e7d0a4';mid='#c8ad83';dark='#93795d';roof='#7d9d99';roofdark='#4c706f'
    def wall(x,y,w,h,d=10):
        k.poly([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],mid,ink,1)
        k.poly([(x+w,y),(x+w+d,y-d*.58),(x+w+d,y+h-d*.58),(x+w,y+h)],dark,ink,1)
        k.poly([(x,y),(x+d,y-d*.58),(x+w+d,y-d*.58),(x+w,y)],light,ink,1)
        for yy in range(round(y+4),round(y+h),6):
            k.line([(x+1,yy),(x+w-1,yy)],'#a78b65',.55)
            for xx in range(round(x+5+(yy%2)*2),round(x+w),7):
                k.line([(xx,yy),(xx,yy+4)],'#a78b65',.45)
    def tower(x,y,w,h,kind='roof'):
        wall(x-w/2,y-h,w,h,w*.35)
        for i in range(2):
            xx=x-w*.23+i*w*.40;k.rect(xx,y-h*.67,2.2,6,ink)
        if kind=='roof':
            k.poly([(x-w*.70,y-h),(x+w*.70,y-h),(x+w*.88,y-h-w*.19),(x+w*.08,y-h-w*.97)],roof,ink,1.1)
            k.poly([(x+w*.08,y-h-w*.97),(x+w*.88,y-h-w*.19),(x+w*.70,y-h),(x+w*.18,y-h)],roofdark,ink,.7)
            k.line([(x+w*.08,y-h-w*.97),(x+w*.08,y-h-w*1.2)],ink,1)
            k.oval(x+w*.08,y-h-w*1.23,1.6,1.8,'#e8c875',ink,.65)
        else:
            for i in range(4):k.rect(x-w/2+i*w/4,y-h-4,w/7,4,light,ink)
    # Distant towers and stepped rocky foundation
    k.poly([(24,139),(101,98),(180,135),(171,164),(103,184),(28,161)],'#957f60',ink,1.2)
    k.poly([(24,139),(101,98),(180,135),(104,166)],'#d9c29a',ink,1)
    tower(70,99,19,45);tower(133,103,23,52);tower(99,90,25,55,'roof')
    wall(52,103,86,24,13)
    # Three-story towering central temple
    wall(82,75,36,55,18);wall(85,57,30,18,14);wall(91,44,18,15,12)
    k.poly([(87,45),(100,19),(115,43),(119,49),(87,49)],'#bda364',ink,1.05)
    k.poly([(100,19),(115,43),(119,49),(103,46)],'#8d774d',ink,.8)
    k.line([(100,19),(100,9)],ink,1.1);k.oval(100,8,2,2,'#d7bd69',ink)
    for x in (88,99,110):
        k.rect(x,87,3.7,12,'#705e48');k.line([(x,90),(x+3,90)],'#bca27b',.6)
    # Front wall gates and battlements
    wall(35,128,62,29,10);wall(116,131,45,24,11)
    for x in range(36,96,10): k.rect(x,123,6,5,light,ink)
    for x in range(116,159,9): k.rect(x,126,6,5,light,ink)
    tower(40,153,19,45,'roof');tower(157,153,19,47,'roof');tower(77,156,15,35,'crenel');tower(122,156,15,37,'crenel')
    wall(89,133,23,26,6)
    k.poly([(94,159),(94,148),(100,141),(106,148),(106,159)],'#4c4230',ink,1)
    k.poly([(89,133),(100,119),(112,133)],'#a48353',ink,1)
    for xx in [91,109]:k.rect(xx,134,2,6,'#66543e')
    # Gate causeway and tiny flags
    k.poly([(96,160),(105,160),(119,174),(106,179),(90,175)],'#c9b28a',ink,.7)
    for x,y in [(40,79),(157,76)]:
        k.line([(x,y),(x,y-12)],ink,.8);k.poly([(x,y-12),(x+11,y-9),(x,y-6)],'#ad7f48',ink,.6)
    # Masonry pen hatching in the foundation
    for j in range(30):
        x=rng.uniform(37,165);y=rng.uniform(163,174)
        if abs(x-100)>14:k.line([(x,y),(x+2,y+2)],'#a28b67',.55)
    im.save(root/'assets/ancient-city-v93.webp','WEBP',quality=94,method=6)
if __name__=='__main__':
    root=Path(sys.argv[2] if len(sys.argv)>2 else '.')
    (root/'assets').mkdir(parents=True,exist_ok=True)
    for m in json.load(open(sys.argv[1])):render(m,root)
    city(root)
