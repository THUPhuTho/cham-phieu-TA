import json, random, sys, math
import numpy as np
import fitz
from PIL import Image, ImageDraw, ImageFilter
out=sys.argv[2]; sc=sys.argv[1]
T=json.load(open(sc+"/template.json"))
doc=fitz.open(sys.argv[3])  # duong dan file PDF phieu goc
DPI=200; K=DPI/72
pm=doc[0].get_pixmap(dpi=DPI)
base=Image.frombytes("RGB",(pm.width,pm.height),pm.samples)

def gen_truth(rng):
    t={}
    t["sbd"]="".join(str(rng.randint(0,9)) for _ in range(8))
    t["made"]="".join(str(rng.randint(0,9)) for _ in range(4))
    p1=[]
    for q in range(40):
        r=rng.random()
        p1.append("" if r<0.05 else "ABCD"[rng.randint(0,3)])
    t["p1"]=p1
    p2=[]
    for q in range(8):
        p2.append(["DS"[rng.randint(0,1)] if rng.random()>0.04 else "" for i in range(4)])
    t["p2"]=p2
    p3=[]
    for q in range(6):
        k=rng.randint(0,5)
        if k==0: s=str(rng.randint(0,9999))
        elif k==1: s="-"+str(rng.randint(1,99))
        elif k==2: s=str(rng.randint(0,99))+","+str(rng.randint(0,9))
        elif k==3: s="-"+str(rng.randint(0,9))+","+str(rng.randint(0,9))
        elif k==4: s="0,"+str(rng.randint(1,99))
        else: s=""
        p3.append(s[:4])
    t["p3"]=p3
    return t

def pencil(draw,cx,cy,r,rng,gray=None):
    g=gray if gray else rng.randint(55,125)
    n=24
    pts=[]
    rr=r*rng.uniform(0.82,1.02)
    ox=rng.uniform(-0.12,0.12)*r; oy=rng.uniform(-0.12,0.12)*r
    for k in range(n):
        a=2*math.pi*k/n
        rad=rr*rng.uniform(0.9,1.05)
        pts.append(((cx+ox+rad*math.cos(a))*K,(cy+oy+rad*math.sin(a))*K))
    draw.polygon(pts,fill=(g,g,g+4))

def render(truth,rng,smudge=True):
    im=base.copy(); d=ImageDraw.Draw(im)
    r=T["r"]
    def fill(x,y,**kw): pencil(d,x,y,r,rng,**kw)
    for c,ch in enumerate(truth["sbd"]): fill(*T["sbd"][c][int(ch)])
    for c,ch in enumerate(truth["made"]): fill(*T["made"][c][int(ch)])
    for q,a in enumerate(truth["p1"]):
        if a: fill(*T["p1"][q]["ABCD".index(a)])
    for q in range(8):
        for i in range(4):
            a=truth["p2"][q][i]
            if a: fill(*T["p2"][q][i][0 if a=="D" else 1])
    for q,s in enumerate(truth["p3"]):
        b=T["p3"][q]
        for c,ch in enumerate(s):
            if ch=="-": fill(*b["minus"][0])
            elif ch==",": fill(*b["comma"][c-1])
            else: fill(*b["digits"][c][int(ch)])
    if smudge:  # vet tay/ tay chua sach tren o trong
        for _ in range(25):
            q=rng.randint(0,39); o=rng.randint(0,3); x,y=T["p1"][q][o]
            if truth["p1"][q]=="ABCD"[o]: continue
            pencil(d,x,y,r*0.7,rng,gray=rng.randint(205,222))
    return im

def persp_coeffs(src,dst):
    A=[];B=[]
    for (x,y),(u,v) in zip(src,dst):
        A.append([x,y,1,0,0,0,-u*x,-u*y]);B.append(u)
        A.append([0,0,0,x,y,1,-v*x,-v*y]);B.append(v)
    return np.linalg.solve(np.array(A,float),np.array(B,float))

def photo(im,rng,W=3024,H=4032,rot=None,persp=0.04,light=0.25,landscape=False):
    if landscape: W,H=H,W
    pw,ph=im.size
    # dat tam giay lech vao khung anh
    scale=rng.uniform(0.78,0.92)*min(W/pw, H/ph)
    cx=W/2+rng.uniform(-0.03,0.03)*W; cy=H/2+rng.uniform(-0.03,0.03)*H
    a=math.radians(rot if rot is not None else rng.uniform(-8,8))
    corners=[(0,0),(pw,0),(pw,ph),(0,ph)]
    dst=[]
    for x,y in corners:
        x-=pw/2;y-=ph/2
        x*=scale;y*=scale
        xr=x*math.cos(a)-y*math.sin(a); yr=x*math.sin(a)+y*math.cos(a)
        xr+=rng.uniform(-persp,persp)*pw*scale; yr+=rng.uniform(-persp,persp)*ph*scale
        dst.append((cx+xr,cy+yr))
    co=persp_coeffs(dst,corners)  # output->input
    bg=Image.new("RGB",(W,H),(92,70,52))
    warped=im.transform((W,H),Image.PERSPECTIVE,tuple(co),Image.BICUBIC,fillcolor=(0,0,0))
    mask=Image.new("L",im.size,255).transform((W,H),Image.PERSPECTIVE,tuple(co),Image.BILINEAR)
    bg.paste(warped,(0,0),mask)
    arr=np.asarray(bg).astype(np.float32)
    yy,xx=np.mgrid[0:H,0:W]
    ang=rng.uniform(0,2*math.pi)
    grad=(xx/W-0.5)*math.cos(ang)+(yy/H-0.5)*math.sin(ang)
    arr*= (1-light*(grad+0.5))[...,None]*rng.uniform(0.85,1.0)
    arr+=np.random.RandomState(rng.randint(0,10**6)).normal(0,4.0,arr.shape)
    im2=Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rng.uniform(0.8,1.6)))
    return im2

specs=[("a",1,dict(rot=0,persp=0.0,light=0.1)),
       ("b",2,dict(rot=-5,persp=0.03,light=0.25)),
       ("c",3,dict(rot=7,persp=0.05,light=0.35)),
       ("d",4,dict(rot=180,persp=0.03,light=0.2)),
       ("e",5,dict(rot=90,persp=0.03,light=0.2,landscape=True)),
       ("f",6,dict(rot=2,persp=0.06,light=0.45))]
truths={}
for name,seed,kw in specs:
    rng=random.Random(seed)
    t=gen_truth(rng)
    im=render(t,rng)
    ph=photo(im,rng,**kw)
    ph.save(f"{out}/t_{name}.jpg",quality=84)
    truths[name]=t
json.dump(truths,open(f"{out}/truth.json","w"),ensure_ascii=False)
# phieu sach (dap an mau)
print("ok")

