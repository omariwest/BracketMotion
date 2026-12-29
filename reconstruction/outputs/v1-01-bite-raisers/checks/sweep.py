import sys, numpy as np
sys.argv=[sys.argv[0]]+sys.argv[1:]
"""V1-01: contacts at a range of openings about the viewer's axis (back, up as shares of arch depth): python sweep.py <case> [back up]"""
from measure import load, scene, sd, dense
c=sys.argv[1]; S=load(f"../data/case{c}-plain.json"); C=S["crown"]; A=S["appliance"]
lo=np.vstack([C[f]["v"] for f in C if f[0] in "34"])
inc=np.mean([C[f]["v"][C[f]["v"][:,1].argmax()] for f in ("31","41")],0); front=lo[:,2].max(); back=lo[:,2].min(); depth=front-back
K=[float(v) for v in sys.argv[2:4]] or [1.8,.85]; H=np.array([0,inc[1]+K[1]*depth,inc[2]-K[0]*depth]); print("case",c,"depth",depth.round(1),"incisal",inc.round(2),"hinge",H.round(1))
def move(p,t):
    a=np.radians(t); q=p-H; cs,sn=np.cos(a),np.sin(a)   # opening: front goes down
    y=q[:,1]*cs-q[:,2]*sn; z=q[:,1]*sn+q[:,2]*cs; return np.c_[p[:,0],y+H[1],z+H[2]]
up=[f for f in C if f[0] in "12"]; low=[f for f in C if f[0] in "34"]
sc={f:scene(C[f]["v"],C[f]["f"]) for f in C}; bx={f:(C[f]["v"].min(0)-.1,C[f]["v"].max(0)+.1) for f in C}
P={k:dense(a["v"],a["f"],.25) for k,a in A.items()}; W={k:dense(w["v"],w["f"],.1) for k,w in S["wire"].items()}; Cv={f:C[f]["v"] for f in C}
def dep(p,fs):
    b=(0,None)
    for f in fs:
        q=p[((p>bx[f][0])&(p<bx[f][1])).all(1)]
        if len(q):
            d=-float(sd(sc[f],q).min())
            if d>b[0]: b=(d,f)
    return b
inv=lambda p,t: move(p,-t)
for t in ((0,.5,1,1.5,1.75,2,2.5,3,4) if len(sys.argv)<3 else (2,)):
    L=[(k,)+dep(move(P[k],t),up) for k in P if k[0] in "34"]; U=[(k,)+dep(inv(P[k],t),low) for k in P if k[0] in "12"]
    w=dep(move(W["lower"],t),up); wu=dep(inv(W["upper"],t),low)
    cr=[(f,)+dep(move(Cv[f],t),up) for f in low]
    drop=lambda f: (Cv[f].mean(0)-move(Cv[f],t).mean(0))[1]
    s=lambda l:" ".join(f"{k}>{g}:{d:.2f}" for k,d,g in sorted(l,key=lambda x:-x[1]) if d>0.005) or "-"
    print(f"t{t:4} inc drop {drop('41'):.2f} m1 {drop('46'):.2f} m2 {drop('47'):.2f} | brk: {s(L)} | upbrk: {s(U)} | wire {w[0]:.2f} {w[1]} up {wu[0]:.2f} | crowns {s(cr)}")
