"""Bake the generated lateral portrait onto the TRELLIS eel and its existing UV charts."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter1d

parser = argparse.ArgumentParser()
parser.add_argument("mesh", type=Path)
parser.add_argument("portrait", type=Path)
parser.add_argument("output_mesh", type=Path)
parser.add_argument("output_atlas", type=Path)
args = parser.parse_args()
mesh = json.loads(args.mesh.read_text())
unpack = lambda field, dtype: np.frombuffer(base64.b64decode(mesh[field]), dtype=dtype)
pack = lambda a: base64.b64encode(a.tobytes()).decode()
p = np.array(mesh['min']) + unpack('position','<u2').reshape(-1,3) / 65535 * (np.array(mesh['max'])-mesh['min'])
n = unpack('normal','<i2').reshape(-1,3) / 32767
uv = unpack('uv','<u2').reshape(-1,2) / 65535
triangles = unpack('index','<u2').reshape(-1,3)
photo = np.asarray(Image.open(args.portrait).convert('RGB'))
silhouette = photo.max(axis=2) < 203
columns = np.where(silhouette.sum(axis=0) > 4)[0]
left, right = columns[0], columns[-1]
top = np.argmax(silhouette,axis=0)
bottom = len(photo)-1-np.argmax(silhouette[::-1],axis=0)
stations = np.linspace(-.5,.5,160)
def envelope(reducer):
    return gaussian_filter1d([reducer(p[np.abs(p[:,2]-z)<.014,1]) for z in stations],1)
low, high = envelope(np.min), envelope(np.max)
size = 1024
atlas = np.zeros((size,size,3),np.uint8)
filled = np.zeros((size,size),bool)
uv = uv * size
for face in triangles:
    a,b,c = uv[face]
    lower = np.maximum(0,np.floor(uv[face].min(0)).astype(int))
    upper = np.minimum(size-1,np.ceil(uv[face].max(0)).astype(int))
    yy,xx = np.mgrid[lower[1]:upper[1]+1,lower[0]:upper[0]+1]
    u,v = b-a,c-a
    det = u[0]*v[1]-u[1]*v[0]
    if abs(det)<1e-7: continue
    sx,sy = xx+.5-a[0],yy+.5-a[1]
    s,t = (sx*v[1]-sy*v[0])/det,(sy*u[0]-sx*u[1])/det
    inside = (s>=0)&(t>=0)&(s+t<=1)
    if not inside.any(): continue
    s,t = s[inside,None],t[inside,None]
    pos = (1-s-t)*p[face[0]]+s*p[face[1]]+t*p[face[2]]
    y,z = pos[:,1],pos[:,2]
    xpic = np.rint(left+2+(right-left-4)*(z+.5)).astype(int)
    ymin,ymax = np.interp(z,stations,low),np.interp(z,stations,high)
    f = np.clip((y-ymin)/np.maximum(.002,ymax-ymin),.035,.965)
    ypic = np.rint(bottom[xpic]*(1-f)+top[xpic]*f).astype(int)
    atlas[yy[inside],xx[inside]] = photo[ypic,xpic]
    filled[yy[inside],xx[inside]] = True
nearest = distance_transform_edt(~filled,return_distances=False,return_indices=True)
Image.fromarray(atlas[tuple(nearest)]).save(args.output_atlas,quality=92,method=6)
# Broaden the blunt forebody, leave a slender taper, deepen the ribbon without shifting its root.
z=p[:,2]
width=1.04+.22*np.exp(-((z+.34)/.14)**2)-.13*(z+.5)
height=1.04+.16*np.exp(-((z+.16)/.30)**2)
dw=.22*np.exp(-((z+.34)/.14)**2)*(-2*(z+.34)/.14**2)-.13
dh=.16*np.exp(-((z+.16)/.30)**2)*(-2*(z+.16)/.30**2)
normal=n.copy()
normal[:,0]/=width
normal[:,1]/=height
normal[:,2]-=normal[:,0]*p[:,0]*dw+normal[:,1]*p[:,1]*dh
normal/=np.linalg.norm(normal,axis=1)[:,None]
p[:,0]*=width
p[:,1]*=height
lo,hi=p.min(0),p.max(0)
mesh.update(min=lo.tolist(),max=hi.tolist(),position=pack(np.rint((p-lo)/(hi-lo)*65535).astype('<u2')),normal=pack(np.rint(normal*32767).astype('<i2')))
mesh['textureBake'].update(method='closest source UV charts with bilateral Hugging Face flank rebake',flankModel='black-forest-labs/FLUX.1-schnell',flankSha256=hashlib.sha256(args.portrait.read_bytes()).hexdigest(),width=size,height=size)
args.output_mesh.write_text(json.dumps(mesh,separators=(',',':'))+'\n')
