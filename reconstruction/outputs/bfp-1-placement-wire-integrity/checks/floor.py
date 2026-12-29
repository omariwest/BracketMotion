import sys; import numpy as np, open3d as o3d, trimesh
from pathlib import Path
D=Path(sys.argv[1])/"public/appliances"
F={"standard":"BracketMotion_Twin_Standard_D2R2.glb","canineR":"Canine_Right.glb","canineL":"Canine_Left.glb","premolarR":"Premolar_Right.glb","premolarL":"Premolar_Left.glb"}
for n,f in F.items():
    m=trimesh.load(D/f,force="scene",process=False).to_geometry(); s=o3d.t.geometry.RaycastingScene(); s.add_triangles(o3d.core.Tensor(m.vertices.astype(np.float32)),o3d.core.Tensor(m.faces.astype(np.uint32)))
    fl=-4.61 if n.startswith("pre") else -4.8
    for y in (-2.2,-1.5,0,1.5,2.2):
        x=np.arange(-12.5,12.51,.05); o=np.c_[x,np.full_like(x,y),np.full_like(x,-20),np.zeros_like(x),np.zeros_like(x),np.ones_like(x)].astype(np.float32)
        z=-20+s.cast_rays(o3d.core.Tensor(o))["t_hit"].numpy(); k=np.abs(z-fl)<.02; k2=z<fl+.5; print(n,"y",y,"flat floor x %.2f..%.2f"%(x[k].min(),x[k].max()),"within .5 deep %.2f..%.2f"%(x[k2].min(),x[k2].max()),"facial-most z over floor %.2f"%z[k2].min(), "floor z %.3f"%np.median(z[k]))
