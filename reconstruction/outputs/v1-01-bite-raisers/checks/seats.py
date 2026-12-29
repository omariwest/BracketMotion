"""V1-01: room for an anterior palatal or a posterior pad with the lower arch open 2 degrees: python seats.py <repo>"""
import sys, json, numpy as np, open3d as o3d
from measure import load, scene, T
R=sys.argv[1]
def cast(s,o,d): 
    r=np.c_[o,np.tile(d,(len(o),1)) if np.ndim(d)==1 else d].astype(np.float32); h=s.cast_rays(T(r)); return h["t_hit"].numpy(), h["primitive_normals"].numpy()
for c in "01":
    S=load(f"../data/case{c}-plain.json"); C=S["crown"]; F={t["fdi"]:t["frame"] for t in json.load(open(f"{R}/public/appliance-preview/case{c}.appliance-frames.json"))["teeth"]}
    lo=np.vstack([C[f]["v"] for f in C if f[0] in "34"]); depth=np.ptp(lo[:,2]); inc=np.mean([C[f]["v"][C[f]["v"][:,1].argmax()] for f in ("31","41")],0)
    H=np.array([0,inc[1]+.85*depth,inc[2]-1.8*depth]); a=np.radians(2.0)
    def mv(p): q=p-H; return np.c_[p[:,0],q[:,1]*np.cos(a)-q[:,2]*np.sin(a)+H[1],q[:,1]*np.sin(a)+q[:,2]*np.cos(a)+H[2]]
    print(f"== case {c} at 2 deg: hinge {H.round(1)}")
    print(" ANTERIOR: lower incisal edges against the palatal side of the upper incisors")
    for l,us in (("41",("11","12")),("31",("21","22")),("42",("12","11")),("32",("22","21"))):
        v=mv(C[l]["v"]); top=v[v[:,1]>v[:,1].max()-.35]; best=None
        for u in us:
            t,n=cast(scene(C[u]["v"],C[u]["f"]),top,np.array([0,0,1.])); t2,_=cast(scene(C[u]["v"],C[u]["f"]),top,np.array([0,1.,0])); ok=np.isfinite(t)
            if ok.any(): k=np.where(ok)[0][t[ok].argmin()]; print(f"   {l}->{u}: forward gap {t[ok].min():.2f} (on {100*ok.mean():.0f}% of the edge), surface there {np.degrees(np.arccos(abs(n[k][1]))):.0f} deg from horizontal; upward gap {np.nanmin(np.where(np.isfinite(t2),t2,np.nan)) if np.isfinite(t2).any() else float('nan'):.2f}")
            else: print(f"   {l}->{u}: edge passes below or beside the crown")
    print(" POSTERIOR: lower molar tables")
    for l,us in (("46",("16","15","17")),("36",("26","25","27")),("47",("17","16")),("37",("27","26"))):
        fr=F[l]; tilt=np.degrees(np.arccos(abs(fr["long_axis"][1]))); m=C[l]; b0,b1=m["v"].min(0),m["v"].max(0); g=np.array([[x,z] for x in np.linspace(b0[0],b1[0],40) for z in np.linspace(b0[2],b1[2],40)])
        o=np.c_[g[:,0],np.full(len(g),40.),g[:,1]]; t,n=cast(scene(m["v"],m["f"]),o,np.array([0,-1.,0])); E=40-t; cusp=np.nanmax(np.where(np.isfinite(t),E,np.nan)); table=np.isfinite(t)&(E>cusp-2.5)
        U=np.full(len(g),np.inf)
        # opposing underside with the lower arch open: move the upper the other way
        q=lambda p:(lambda q:np.c_[p[:,0],q[:,1]*np.cos(-a)-q[:,2]*np.sin(-a)+H[1],q[:,1]*np.sin(-a)+q[:,2]*np.cos(-a)+H[2]])(p-H)
        for u in us: tt,_=cast(scene(q(C[u]["v"]),C[u]["f"]),np.c_[g[:,0],np.full(len(g),-40.),g[:,1]],np.array([0,1.,0])); U=np.minimum(U,-40+tt)
        gap=(U-E)[table&np.isfinite(U)]; area=(b1[0]-b0[0])*(b1[2]-b0[2])/1600
        print(f"   {l}: tipped {tilt:.0f} deg from vertical; table {table.sum()*area:.0f} sq units, {100*np.isfinite(U[table]).mean():.0f}% opposed; room above it min {gap.min():.2f} p10 {np.percentile(gap,10):.2f} median {np.median(gap):.2f} max {gap.max():.2f}; mean surface slope {np.degrees(np.arccos(np.abs(n[table][:,1]))).mean():.0f} deg")
