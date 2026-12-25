#!/usr/bin/env python3
"""Bakes bounced light for a still scene: rooms, streets, dioramas, anything with several lamps that switch.
   python3 bake.py SITE_DIR [--size 2048] [--rays 100] [--quick]
SITE_DIR/model.js must export build() and, if there are lamps, lamps = [{name, at:[x,y,z], bulb, shade}]
(bulb: radius of the glowing ball; shade: bottom radius of a lampshade, 0 or missing for a bare bulb; up to 4).
Groups with userData.live = true are left out: anything that glows, is see-through or moves by itself.
Groups with userData.part = 'name' are baked, and can move away as one piece: a wall, a roof, a lid. What they hide
is finished and lit as well, as if they were gone, so nothing is hollow or black once they move.
Writes SITE_DIR/baked/. Load it with kit/baked.js. Needs numpy opencv-python-headless xatlas playwright, and gcc.
The slow part can run on a faster computer without a browser: --export scene.npz here, --load scene.npz there.
Every finished step is kept, so after an interruption the same command carries on where it stopped."""
import argparse,sys,os,json,base64,ctypes,time,http.server,threading,functools,re,shutil,subprocess,numpy as np
ap=argparse.ArgumentParser(); ap.add_argument('site'); ap.add_argument('--size',type=int,default=2048); ap.add_argument('--rays',type=int,default=100); ap.add_argument('--quick',action='store_true'); ap.add_argument('--export'); ap.add_argument('--load'); A=ap.parse_args()
S,RAYS=(768,25) if A.quick else (A.size,A.rays)
here=os.path.dirname(os.path.abspath(__file__)); site=os.path.abspath(A.site); out=site+'/baked'; os.makedirs(out,exist_ok=True); t0=time.time()
so='/tmp/r3d_bake.so'; subprocess.check_call(['gcc','-O3','-march=native','-ffast-math','-fopenmp','-shared','-fPIC',here+'/bake.c','-o',so,'-lm'],stderr=subprocess.DEVNULL); L=ctypes.CDLL(so)
P=lambda a:a.ctypes.data_as(ctypes.c_void_p); F=lambda a:np.ascontiguousarray(a,np.float32)
def read():
    from playwright.sync_api import sync_playwright
    class H(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'}
        def log_message(s,*a):pass
        def translate_path(s,p): return here+'/bake_export.html' if p.startswith('/__bake') else super().translate_path(p)
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=site)); threading.Thread(target=srv.serve_forever,daemon=True).start()
    def package(url):
        m=re.search(r'/((?:@[\w.-]+/)?[\w.-]+)@([\d.]+)/([^?]+)',url); n,v,f=m.groups(); d=os.path.expanduser(f'~/.cache/realistic-3d/{n.replace("/","_")}-{v}')
        if not os.path.isdir(d+'/package'): os.makedirs(d,exist_ok=True); t=subprocess.run([shutil.which('npm') or 'npm', 'pack',f'{n}@{v}','--silent'],cwd=d,capture_output=True,text=True).stdout.split(); subprocess.run(['tar','xzf',t[-1]],cwd=d)
        return f'{d}/package/{f}'
    with sync_playwright() as p:
        b=p.chromium.launch(); g=b.new_page(); bad=[]; g.on('pageerror',lambda e:bad.append(str(e))); g.on('console',lambda m:bad.append(m.text) if m.type=='error' else None)
        g.route(re.compile(r'https?://(cdn\.jsdelivr\.net|unpkg\.com)/.*'),lambda r:r.fulfill(path=package(r.request.url),content_type='text/javascript'))
        g.goto(f'http://127.0.0.1:{srv.server_port}/__bake')
        try: g.wait_for_function('window.out',timeout=120000)
        except Exception: print('The scene could not be read:',*bad,sep='\n'); sys.exit(1)
        o=g.evaluate('window.out'); b.close()
    return o
f=lambda k,w:np.frombuffer(base64.b64decode(o[k]),np.float32).reshape(-1,w)
if A.load: D=dict(np.load(A.load)); o=json.loads(str(D['meta']))
else:
    o=read(); D=dict(pos=f('pos',9),nor=f('nor',9),uv=f('uv',18),pic=f('pic',6),info=f('info',5)); o={k:v for k,v in o.items() if k not in D}
if A.export: np.savez_compressed(A.export,meta=json.dumps(o),**D); print('wrote',A.export,len(D['pos']),'triangles'); sys.exit()
import cv2,xatlas
pos,nor,uv,pic,info=(D[k] for k in('pos','nor','uv','pic','info')); alb=np.array(o['albedo']).reshape(-1,3).clip(0,.92); lamps=F(o['lamps']); NL=len(o['names']); assert NL<=4,'At most 4 lamps per bake.'
# uv holds each corner's own-space position and normal, for the projected textures; pic the place in a picture of its own.
# The tracer works on a copy scaled to 12 units across, so its small offsets suit a teacup as well as a street.
diag=float(np.ptp(pos.reshape(-1,3),0).max()); SC=12/diag; lamps=F(lamps*SC); pos=pos*SC
print('triangles',len(pos),f'{time.time()-t0:.0f}s',flush=True)
import hashlib; work=out+'/.work-'+hashlib.md5(b''.join([pos.tobytes(),info.tobytes(),str((S,RAYS)).encode(),lamps.tobytes()])).hexdigest()[:10]; os.makedirs(work,exist_ok=True)
def step(name,fn):
    f=f'{work}/{name}.npz'
    if os.path.isfile(f): z=np.load(f); return [z[k] for k in z.files]
    r=[np.asarray(x) for x in fn()]; np.savez(f+'.tmp.npz',*r); os.replace(f+'.tmp.npz',f); return r
PART=info[:,1].astype(int); STILL=o['parts'].index('still') if 'still' in o['parts'] else -1; full=F(pos); falb=F(alb[info[:,0].astype(int)]); flag=((info[:,3]>0)*1+(PART!=STILL)*2).astype(np.uint8); hold={}
L.facing.argtypes=[ctypes.c_void_p,ctypes.c_void_p,ctypes.c_int,ctypes.c_float,ctypes.c_void_p]
def scene(key=None):
    """Everything, or what is left for one piece when all other movable pieces are gone."""
    m=np.ones(len(full),bool) if key is None else (PART==STILL)|(PART==key); hold['g'],hold['a'],hold['f'],hold['p']=F(full[m]),F(falb[m]),np.ascontiguousarray(flag[m]),np.ascontiguousarray(PART[m],np.int32); L.build(P(hold['g']),int(m.sum())); L.flags(P(hold['f']),P(hold['p']))
movable=[k for k in range(len(o['parts'])) if k!=STILL]

# 1. Drop triangles that can never be seen, in no position of the movable pieces.
def seen(sel):
    c=pos[sel].reshape(-1,3,3); two=info[sel,3]>0; ok=np.zeros(len(sel),bool); fn=np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-20
    def probe(idx,q,n,rays): e=np.zeros(len(idx),np.float32); L.escape(P(F(np.hstack([q,n]))),len(idx),rays,0,P(e)); return e>0
    for w in((.34,.33,.33),(.8,.1,.1),(.1,.8,.1),(.1,.1,.8)):
        q=np.einsum('k,nkj->nj',w,c)
        for s in(1,-1):
            go=np.flatnonzero(~ok&((s>0)|two))
            if len(go): ok[go]=probe(go,q[go],fn[go]*s,200)
    # Large faces can show through a narrow gap, so probe those in many more places.
    big=np.flatnonzero(~ok&(np.linalg.norm(np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0]),axis=1)>.02)); rb=np.random.RandomState(3)
    for _ in range(90):
        if not len(big): break
        w=rb.dirichlet((1,1,1),len(big)); hit=probe(big,np.einsum('nk,nkj->nj',w,c[big]),fn[big],24); ok[big[hit]]=True; big=big[~hit]
    return ok
def visible(): scene(); return [seen(np.arange(len(pos)))]
first,=step('seen',visible); keep=first.copy()
if movable:
    for k in ([STILL] if STILL>=0 else [])+movable:
        rest=np.flatnonzero((PART==k)&~keep)
        def alone(): scene(k); return [seen(rest)]
        if len(rest): keep[rest]=step(f'seen{k}',alone)[0]
# Neighbours of what is seen stay too: in a narrow gap few probes get out, and one missing triangle is a hole you can look into.
place=np.unique((pos.reshape(-1,3)*1e4).round().astype(np.int64),axis=0,return_inverse=True)[1].reshape(-1,3)
for _ in range(2):
    near=np.zeros(place.max()+1,bool); near[place[keep]]=True; near=near[place].any(1)&(np.bincount(info[:,4].astype(int),keep)[info[:,4].astype(int)]>0); keep|=near
print('visible',first.sum(),'and behind movable pieces',(keep&~first).sum(),f'{time.time()-t0:.0f}s',flush=True); pos,nor,uv,pic,info,first,part=pos[keep],nor[keep],uv[keep],pic[keep],info[keep],first[keep],PART[keep]

# 2. Small round things (cushions, leaves, tubes, rings) are dense enough to carry the light in their own points.
# Everything with large faces is unwrapped into one atlas.
c=pos.reshape(-1,3,3); edge=np.sqrt(np.max([((c[:,a]-c[:,b])**2).sum(1) for a,b in((0,1),(1,2),(2,0))],0)); num=info[:,4].astype(int); longest=np.zeros(num.max()+1); np.maximum.at(longest,num,edge); fine=(longest<.2)[num]
key=np.hstack([pos.reshape(-1,3).round(5),nor.reshape(-1,3).round(3),uv.reshape(-1,6).round(4),np.repeat(info[:,:3],3,0).round(4),pic.reshape(-1,2).round(5)])
def shared(m): _,one,inv=np.unique(key.reshape(len(pos),3,-1)[m].reshape(-1,key.shape[1]),axis=0,return_index=True,return_inverse=True); return key.reshape(len(pos),3,-1)[m].reshape(-1,key.shape[1])[one],inv.reshape(-1,3).astype(np.uint32)
V,idx=shared(~fine); VF,ixf=shared(fine); print('light in points:',fine.sum(),'triangles, in pictures:',(~fine).sum(),flush=True)
area=np.linalg.norm(np.cross(pos[~fine][:,3:6]-pos[~fine][:,:3],pos[~fine][:,6:9]-pos[~fine][:,:3]),axis=1).sum()/2
def unwrap():
    at=xatlas.Atlas(); at.add_mesh(F(V[:,:3]),idx,F(V[:,3:6])); co=xatlas.ChartOptions(); co.max_iterations=1; co.normal_deviation_weight=1.2; po=xatlas.PackOptions(); po.padding=3; po.bilinear=True; po.rotate_charts=True; d=np.sqrt(S*S*.72/area)
    while True:                                                 # any size first, then scaled to fit
        po.texels_per_unit=float(d); at.generate(co,po); big=max(at.width,at.height)
        if at.atlas_count==1 and S*.93<big<=S: break
        d*=S/big*.985 if at.atlas_count==1 else .8
    vm,ix,luv=at[0]; return vm,ix,luv*[at.width/S,at.height/S],d,at.utilization
vm,ix,luv,d,use=step('atlas',unwrap); print(f'area {area/SC**2:.1f}, {d*SC:.0f} texels per unit, use {use:.2f}, {time.time()-t0:.0f}s',flush=True)
W=V[vm]; tp=F(W[ix][:,:,:3].reshape(-1,9)); tn=F(W[ix][:,:,3:6].reshape(-1,9)); tu=F(luv[ix].reshape(-1,6))
tx=np.zeros((S*S,6),np.float32); ids=np.zeros(S*S,np.int32); cov=np.zeros(S*S,np.float32); L.raster(P(tu),P(tp),P(tn),len(tp),S,P(tx),P(ids),P(cov)); sel=np.flatnonzero(ids>=0)

# 3. Trace. Points that look at a movable piece close by get the light they have once it is gone.
C=NL+3
def trace(name,texels,key=None):
    r=np.zeros((len(texels),C+1),np.float32); ready=[False]
    for i in range(0,len(texels),150000):
        def part():
            if not ready[0]: scene(key); ready[0]=True
            q=F(texels[i:i+150000]); o=np.zeros((len(q),C+1),np.float32); L.bake(P(q),len(q),P(hold['a']),P(lamps),NL,RAYS,24,P(o)); return [o]
        r[i:i+150000],=step(f'{name}-{i}',part)
    return r
at=np.vstack([tx[sel],VF[:,:6]]).astype(np.float32); tpart=np.concatenate([W[ix[ids[sel],0],13],VF[:,13]]).astype(int)
# Cloth, leaves and other thin things show one picture on both sides: mostly the brighter side, as light comes through.
thin=np.zeros(len(at),bool); thin[:len(sel)]=info[~fine][ids[sel],3]>0; thin[len(sel)+np.unique(ixf[info[fine][:,3]>0])]=True
def light(name,idx,key=None):
    r=trace(name,at[idx],key); t=np.flatnonzero(thin[idx])
    if len(t):
        q=at[idx[t]].copy(); q[:,3:]*=-1; b=trace(name+'-behind',q,key); g=np.where(b[:,C:]>.25,0,b[:,:C]); a=np.where(r[t,C:]>.25,0,r[t,:C]); r[t,:C]=np.maximum(a,g)*.72+np.minimum(a,g)*.28; r[t,C]=np.minimum(r[t,C],b[:,C])
    return r
r=light('light',np.arange(len(at))); print('traced',len(at),f'{time.time()-t0:.0f}s',flush=True)
if movable:
    scene(); fc=np.zeros(len(at),np.float32); L.facing(P(at),P(np.ascontiguousarray(tpart,np.int32)),len(at),.6,P(fc))
    for k in ([STILL] if STILL>=0 else [])+movable:
        mine=tpart==k; w=np.clip((fc-.15)/.45,0,1)*mine; w=np.where(mine&(r[:,C]>.2),1,w); go=np.flatnonzero(w>0)
        if not len(go): continue
        b=light(f'gone{k}',go,k); r[go]+=(b-r[go])*w[go,None]
    print('traced behind movable pieces',f'{time.time()-t0:.0f}s',flush=True)
# Points inside another part are black, and would leave a dark ring round every foot and base: leave them out, their neighbours fill in.
rf=r[len(sel):]; r=r[:len(sel)]; bad=r[:,C]>.25; ids[sel[bad]]=-1; im=np.zeros((S*S,C),np.float32); im[sel[~bad]]=r[~bad,:C]
# Lone dark specks along skirtings and feet sat just inside something: leave them out as well.
q=np.sqrt(im.sum(1)).reshape(S,S); v=(ids>=0).reshape(S,S).astype(np.float32); near=cv2.blur(q*v,(7,7))/np.maximum(cv2.blur(v,(7,7)),1e-6); dark=((q<near*.62)&(v>0)).astype(np.float32); lone=(dark>0)&(cv2.blur(dark,(7,7))/np.maximum(cv2.blur(v,(7,7)),1e-6)<.3)
ids[lone.ravel()]=-1; print('specks left out',int(lone.sum())); L.denoise(P(im),P(tx),P(ids),S,C,5,ctypes.c_float(1.5/d),RAYS)
im=im.reshape(S,S,C); m=(ids>=0).reshape(S,S)
for _ in range(16):                                             # bleed colour past chart edges and into the points left out
    k=np.ones((3,3)); w=cv2.filter2D(m.astype(np.float32),-1,k); b=np.dstack([cv2.filter2D(im[...,i]*m,-1,k) for i in range(C)])/np.maximum(w,1)[...,None]; im=np.where(m[...,None],im,b); m=m|(w>0)
r=r[~bad]
# The same for light in points: buried ones take the mean of their neighbours, and all are smoothed a little.
pairs=np.concatenate([ixf[:,[a,b]] for a,b in((0,1),(1,2),(2,0),(1,0),(2,1),(0,2))]).astype(int) if len(ixf) else np.zeros((0,2),int); good=rf[:,C]<=.25; pf=rf[:,:C].copy()
if len(pairs): pairs=pairs[(VF[pairs[:,0],3:6]*VF[pairs[:,1],3:6]).sum(1)>.6]
def mean(ok):
    n=np.zeros(len(pf)); a=np.zeros_like(pf); p=pairs[ok[pairs[:,1]]]; np.add.at(n,p[:,0],1); np.add.at(a,p[:,0],pf[p[:,1]]); return a/np.maximum(n,1)[:,None],n>0
for _ in range(12):
    if good.all() or not len(pairs): break
    a,has=mean(good); new=~good&has; pf[new]=a[new]; good|=new
for i in range(4):                                              # neighbours count as long as they differ by no more than chance would
    if not len(pairs): break
    g=np.sqrt(np.maximum(mean(good)[0],0)); tol=max(.01,.5/RAYS**.5*1.5*.7**i); w=np.exp(-(g[pairs[:,0]]-g[pairs[:,1]])**2/(2*tol*tol)); n=np.ones(pf.shape); a=pf.copy()
    for c in range(C): n[:,c]+=np.bincount(pairs[:,0],w[:,c],len(pf)); a[:,c]+=np.bincount(pairs[:,0],w[:,c]*pf[pairs[:,1],c],len(pf))
    pf=(a/n).astype(np.float32)
rs=np.random.RandomState(1); enc=lambda a:np.clip(np.sqrt(np.clip(a,0,1))*255+rs.rand(*a.shape),0,255).astype(np.uint8)
# Each lamp gets its own scale, so small bright lamps don't clip and big dim ones don't band.
every=np.vstack([r[:,:C],pf]); RANGE=[float(max(np.percentile(every[:,i][every[:,i]>0],99.5) if (every[:,i]>0).any() else 1,1e-6)) for i in range(NL)]
for i,nm in enumerate(o['names']): cv2.imwrite(f'{out}/lamp{i}.jpg',enc(im[...,i]/RANGE[i]),[cv2.IMWRITE_JPEG_QUALITY,88])
cv2.imwrite(out+'/sky.jpg',enc(im[...,[NL+2,NL+1,NL]]),[cv2.IMWRITE_JPEG_QUALITY,88,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])

# Points and unwrapped parts share one set of buffers; the fourth number of `lb` says which kind a point is.
def q8(a): return np.round(np.sqrt(np.clip(a,0,1))*255).astype(np.uint8)
la=np.zeros((len(W)+len(VF),4),np.uint8); lb=np.zeros_like(la); n0=len(W)
if len(VF): la[n0:,:NL]=q8(pf[:,:NL]/np.array(RANGE)[None]) if NL else 0; lb[n0:,:3]=q8(pf[:,NL:NL+3]); lb[n0:,3]=255
W=np.vstack([W,VF]); ix=np.vstack([ix,ixf+n0]); luv=np.vstack([luv,np.zeros((len(VF),2))])

# 4. Geometry, grouped by moving part and material.
ti=W[ix][:,0,12:15]; order=np.lexsort((ti[:,0],ti[:,1])); ix=ix[order]; ti=ti[order]; groups=[]; cut=np.flatnonzero(np.any(np.diff(ti[:,:2],axis=0)!=0,axis=1))+1
for a,b in zip([0,*cut],[*cut,len(ix)]): groups.append(dict(part=o['parts'][int(ti[a,1])],material=int(ti[a,0]),start=int(a*3),count=int((b-a)*3)))
n8=np.zeros((len(W),4),np.int8); n8[:,:3]=np.round(W[:,3:6]*127); t8=np.zeros((len(W),4),np.int8); t8[:,:3]=np.round(W[:,9:12]*127); boxes={}
def steps(n,a): lo=a.min(0); size=np.maximum(a.max(0)-lo,1e-9); boxes[n]=[lo.tolist(),size.tolist()]; return np.round((a-lo)/size*65535).astype(np.uint16)
blobs=dict(position=steps('position',W[:,:3]/SC),tpos=steps('tpos',W[:,6:9]),tnor=t8,index=ix.astype(np.uint32),pic=steps('pic',W[:,15:17]),lm=np.round(luv.clip(0,1)*65535).astype(np.uint16),normal=n8,la=la,lb=lb,tint=np.round(W[:,14]*127.5).clip(0,255).astype(np.uint8)); data=b''; meta=dict(home=o['home'],boxes=boxes,range=RANGE,lamps=o['names'],lampAt=[[q/SC for q in l[:3]] for l in lamps.reshape(-1,5).tolist()],materials=len(alb),groups=groups)
for k,a in blobs.items(): data+=b'\0'*(-len(data)%4); meta[k]=[len(data),int(a.size)]; data+=a.tobytes()
json.dump(meta,open(out+'/scene.json','w')); json.dump(dict(data=base64.b64encode(data).decode()),open(out+'/scene.bin.json','w')); print(len(W),'vertices',len(groups),'groups',f'{len(data)/1e6:.1f} MB {time.time()-t0:.0f}s')
shutil.rmtree(work,ignore_errors=True)
