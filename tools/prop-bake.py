# Bakes a textured prop of Quaternius's Sci-Fi Essentials Kit (CC0) into a small GLB with its colours in its points and no textures:
#   python3 -I tools/prop-bake.py <the kit's glTF folder> Prop_Grenade src/client/models/grenade.glb
import json,sys,struct,os
import numpy as np
from PIL import Image
D,name,out=sys.argv[1:4]; j=json.load(open(os.path.join(D,name+'.gltf'))); B=[open(os.path.join(D,b['uri']),'rb').read() for b in j['buffers']]
T={5120:'i1',5121:'u1',5122:'i2',5123:'u2',5125:'u4',5126:'f4'}; N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; n=N[a['type']]; t=np.dtype('<'+T[a['componentType']]); o=v.get('byteOffset',0)+a.get('byteOffset',0); s=v.get('byteStride',0) or n*t.itemsize
    return np.stack([np.frombuffer(B[v['buffer']],t,n,o+k*s) for k in range(a['count'])])
P,Q,C,I,base=[],[],[],[],0
for m in j['meshes']:
    for p in m['primitives']:
        A=p['attributes']; pos=acc(A['POSITION']).astype('f4'); uv=acc(A['TEXCOORD_0']).astype('f4'); mat=j['materials'][p['material']]['pbrMetallicRoughness']; im=j['images'][j['textures'][mat['baseColorTexture']['index']]['source']]['uri']
        px=np.asarray(Image.open(os.path.join(D,im)).convert('RGB').resize((1024,1024),Image.LANCZOS)).astype('f4')/255; u=np.clip(((uv%1)*1023).astype(int),0,1023); c=px[u[:,1],u[:,0]]; c=np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4).astype('f4')
        P.append(pos); Q.append(acc(A['NORMAL']).astype('f4')); C.append(c); I.append(acc(p['indices']).reshape(-1).astype('u4')+base); base+=len(pos)
P,Q,C,I=map(np.concatenate,(P,Q,C,I)); mid=(P.min(0)+P.max(0))/2; P=P-mid
parts=[P.astype('<f4'),Q.astype('<f4'),C.astype('<f4'),I.astype('<u2')]; raw=b''; views=[]
for k,a in enumerate(parts): b=a.tobytes(); views.append({'buffer':0,'byteOffset':len(raw),'byteLength':len(b),'target':34963 if k==3 else 34962}); raw+=b+b'\0'*(-len(b)%4)
g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':name}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'COLOR_0':2},'indices':3}]}],'buffers':[{'byteLength':len(raw)}],'bufferViews':views,
 'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(P),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(P),'type':'VEC3'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
h=json.dumps(g,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(h)+len(raw))+struct.pack('<I4s',len(h),b'JSON')+h+struct.pack('<I4s',len(raw),b'BIN\0')+raw); print(out,len(I)//3,'triangles',os.path.getsize(out),'bytes, size',(P.max(0)-P.min(0)).round(3))
