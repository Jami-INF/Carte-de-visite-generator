#!/usr/bin/env python3
"""Rendus CPU des véritables maillages bicolores, pas des photographies.
Dépendances optionnelles de l'atelier CAO : numpy, trimesh, Pillow.
"""
import argparse,json
from pathlib import Path
import numpy as np
import trimesh
from PIL import Image

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory',type=Path)
parser.add_argument('--size',type=int,default=1200)
args=parser.parse_args()
assert 400<=args.size<=2400

def unit(value):
 a=np.array(value,dtype=float);return a/np.linalg.norm(a)

for report in sorted(args.directory.rglob('controle-geometrie.json')):
 directory=report.parent;data=json.loads(report.read_text());a=data.get('assembly');plateW=data['dimensionsMm'][0]
 meshes=[]
 for role,color in [('clair',[242,242,242]),('sombre',[26,26,26])]:
  mesh=trimesh.load(next(directory.glob(f'fabrication/*-{role}.stl')))
  if a:
   mesh.apply_transform(trimesh.transformations.rotation_matrix(np.deg2rad(a['angle']),[1,0,0]))
   mesh.apply_translation([0,a['plateY'],a['plateZ']])
  meshes.append((mesh,np.array(color)))
 if a:
  stand=trimesh.load(next(directory.glob('fabrication/*-socle.stl')))
  stand.apply_translation([(plateW-a['width'])/2,0,0])
  meshes.append((stand,np.array([242,242,242])))
 camera=unit([.65,-1.7,.9]if a else[.1,-.35,1])
 axis=[0,0,1]if a else[0,1,0]
 right=unit(np.cross(axis,camera));up=np.cross(camera,right)
 basis=np.stack([right,up,camera],axis=1)
 bounds=np.array([mesh.bounds for mesh,_ in meshes])
 center=(bounds[:,0,:].min(axis=0)+bounds[:,1,:].max(axis=0))/2
 projected=[(np.array(mesh.triangles)-center)@basis for mesh,_ in meshes]
 allp=np.concatenate([p.reshape(-1,3)for p in projected])
 low,high=allp.min(axis=0),allp.max(axis=0)
 scale=.79*args.size/max((high-low)[:2]);middle=(low+high)/2
 pixels=np.full((args.size,args.size,3),[248,247,243],dtype=np.uint8)
 depth=np.full((args.size,args.size),-np.inf)
 light=unit([-.5,-1,1.7])
 for (mesh,color),p in zip(meshes,projected):
  p[:,:,0]=(p[:,:,0]-middle[0])*scale+args.size/2
  p[:,:,1]=-(p[:,:,1]-middle[1])*scale+args.size/2
  for triangle,norm in zip(p,mesh.face_normals):
   shade=.62+.38*max(0,np.dot(norm,light))
   fill=np.clip(color*shade,0,255).astype(np.uint8)
   xa,xb=max(0,int(np.floor(triangle[:,0].min()))),min(args.size-1,int(np.ceil(triangle[:,0].max())))
   ya,yb=max(0,int(np.floor(triangle[:,1].min()))),min(args.size-1,int(np.ceil(triangle[:,1].max())))
   if xa>xb or ya>yb:continue
   (ax,ay,az),(bx,by,bz),(cx,cy,cz)=triangle
   den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
   if abs(den)<1e-10:continue
   xx,yy=np.meshgrid(np.arange(xa,xb+1)+.5,np.arange(ya,yb+1)+.5)
   u=((by-cy)*(xx-cx)+(cx-bx)*(yy-cy))/den
   v=((cy-ay)*(xx-cx)+(ax-cx)*(yy-cy))/den
   w=1-u-v;z=u*az+v*bz+w*cz
   tile=depth[ya:yb+1,xa:xb+1]
   mask=(u>=-1e-8)&(v>=-1e-8)&(w>=-1e-8)&(z>tile)
   tile[mask]=z[mask];pixels[ya:yb+1,xa:xb+1][mask]=fill
 target=directory/'rendu-modele-3d.png'
 with target.open('xb')as stream:Image.fromarray(pixels).save(stream,format='PNG')
 print(target,flush=True)
