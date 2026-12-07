#!/usr/bin/env python3
"""Contrôle indépendant des exemples exportés, sans réparation de maillage.
Usage : ~/.venvs/cao3d/bin/python scripts/verifier-exports.py exemples/qr3d --bambu --report /tmp/controle.json
"""
import argparse,hashlib,json,re,subprocess,tempfile,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
import trimesh

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory',type=Path)
parser.add_argument('--bambu',action='store_true')
parser.add_argument('--report',type=Path)
args=parser.parse_args()
def bambu_info(path):
 # Le CLI peut écrire result.json dans son répertoire courant. Isoler ces
 # fichiers évite de polluer le dépôt ou d'écraser un autre contrôle.
 with tempfile.TemporaryDirectory(prefix='qr3d-bambu-') as directory:
  return subprocess.run(['/Applications/BambuStudio.app/Contents/MacOS/BambuStudio','--datadir',str(Path(directory)/'profil'),'--info',str(path.resolve())],cwd=directory,capture_output=True,text=True,timeout=30)

report={'physicalTest':False,'files':[],'assemblies':[],'errors':[]}
for path in sorted(args.directory.rglob('*')):
 if path.suffix not in ('.stl','.3mf'):continue
 item={'file':str(path.relative_to(args.directory)),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
 if path.suffix=='.stl':
  mesh=trimesh.load(path)
  item.update(watertight=bool(mesh.is_watertight),winding=bool(mesh.is_winding_consistent),bodies=int(mesh.body_count),volumeMm3=float(mesh.volume))
  healthy=item['watertight'] and item['winding'] and item['volumeMm3']>0
  if path.stem.endswith(('-complet','-socle')):healthy=healthy and item['bodies']==1
 else:
  with zipfile.ZipFile(path) as archive:
   for name in archive.namelist():
    if name.endswith(('.xml','.rels','.model')):ET.fromstring(archive.read(name))
  scene=trimesh.load(path,force='scene')
  item['geometry']=[{'watertight':bool(m.is_watertight),'winding':bool(m.is_winding_consistent),'volumeMm3':float(m.volume)}for m in scene.geometry.values()]
  healthy=bool(item['geometry']) and all(m['watertight'] and m['winding'] and m['volumeMm3']>0 for m in item['geometry'])
 if args.bambu:
  run=bambu_info(path)
  item['bambu']={'exit':run.returncode,'manifold':re.findall(r'manifold = (yes|no)',run.stdout),'parts':re.findall(r'number_of_parts =\s*(\d+)',run.stdout)}
  healthy=healthy and run.returncode==0 and bool(item['bambu']['manifold']) and all(x=='yes'for x in item['bambu']['manifold'])
 item['ok']=healthy
 report['files'].append(item)
 if not healthy:report['errors'].append(item['file'])
 print(('OK 'if healthy else'ERREUR ')+item['file'],flush=True)
for path in sorted(args.directory.rglob('controle-geometrie.json')):
 data=json.loads(path.read_text());a=data.get('assembly')
 if not a:continue
 directory=path.parent
 plate=trimesh.load(next(directory.glob('fabrication/*-complet.stl')))
 stand=trimesh.load(next(directory.glob('fabrication/*-socle.stl')))
 stand.apply_translation([(data['dimensionsMm'][0]-a['width'])/2,0,0])
 plate.apply_transform(trimesh.transformations.rotation_matrix(np.deg2rad(a['angle']),[1,0,0]))
 plate.apply_translation([0,a['plateY'],a['plateZ']])
 intersection=trimesh.boolean.intersection([plate,stand],engine='manifold')
 result={'preset':directory.name,'intersectionMm3':float(intersection.volume),'toleranceMm3':0.001,'plateCenterY':float(plate.center_mass[1]),'baseDepth':a['depth'],'assumption':'Centre géométrique de la plaque seule, densité uniforme ; pas un essai de stabilité réel.'}
 result['ok']=bool(abs(intersection.volume)<.001 and stand.bounds[0,1]+3<plate.center_mass[1]<stand.bounds[1,1]-3)
 report['assemblies'].append(result)
 if not result['ok']:report['errors'].append('assemblage '+directory.name)
 print(('OK 'if result['ok'] else'ERREUR ')+'assemblage '+directory.name,flush=True)
if args.report:
 with args.report.open('x')as file:json.dump(report,file,ensure_ascii=False,indent=2)
print(json.dumps({'files':len(report['files']),'assemblies':len(report['assemblies']),'errors':report['errors']},ensure_ascii=False))
raise SystemExit(1 if report['errors'] else 0)
