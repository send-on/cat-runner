"""Builds public/cats/*.pack and coat textures: mesh, unwrap, skin weights, combed fur, guard hairs and paint."""
import sys,json,struct,numpy as np,numba as nb,xatlas,cv2,os
sys.path.insert(0,os.path.dirname(__file__)); import sculpt as sc, coat
from scipy.sparse import coo_matrix
OUT=os.path.join(os.path.dirname(__file__),'../../public/cats'); os.makedirs(OUT,exist_ok=True)

def seg(P,a,b):
    d=b-a; t=np.clip(((P-a)@d)/(d@d+1e-12),0,1); return np.linalg.norm(P-a-t[:,None]*d,axis=1),t
def adjacency(F,n):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]]); A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)).tocsr(); A.data[:]=1; d=np.asarray(A.sum(1)).ravel(); A.data/=np.repeat(d,np.diff(A.indptr)); return A
def weights(V,F,J,b):
    g=b['g']; B=sc.BONES; S=[]; j=lambda k:J[k]
    def add(n,a,c,r): S.append((n,np.array(a,float),np.array(c,float),r))
    add('root',[0,.215,-.165],[0,.225,-.105],.050); add('spine1',[0,.215,-.10],[0,.215,-.045],.055); add('spine2',[0,.21,-.04],[0,.205,.02],.055); add('chest',[0,.20,.03],[0,.205,.095],.052)
    add('neck1',[0,.222,.105],[0,.245,.130],.040); add('neck2',[0,.258,.140],[0,.275,.157],.036); add('head',[0,.300,.175],[0,.292,.225],.030); add('jaw',[0,.2735,.200],[0,.2690,.236],.007)
    for i in range(8): add(f't{i}',j(f't{i}'),j(f't{i+1}'),.016+ (b['tail']-1)*.014)
    for s in 'LR':
        e=j('ear'+s); add('ear'+s,e+[np.sign(e[0])*.004,.012,0],e+[np.sign(e[0])*.016,.044,0],.013)
        add('scap'+s,j('scap'+s),j('hum'+s)*.6+j('scap'+s)*.4,.026); add('hum'+s,j('hum'+s),j('arm'+s),.027); add('arm'+s,j('arm'+s),j('carp'+s),.018); add('carp'+s,j('carp'+s),j('toe'+s),.013); add('toe'+s,j('toe'+s),j('toe'+s)+[0,-.004,.018],.012)
        add('fem'+s,j('fem'+s)+[0,-.012,0],j('tib'+s),.034); add('tib'+s,j('tib'+s),j('met'+s),.020); add('met'+s,j('met'+s),j('htoe'+s),.013); add('htoe'+s,j('htoe'+s),j('htoe'+s)+[0,-.004,.020],.012)
    W=np.zeros((len(V),len(B)))
    for n,a,c,r in S:
        d,t=seg(V,a,c); d=np.maximum(0,d-r*.35)/r
        if n[-1] in 'LR':
            sd=1 if n[-1]=='L' else -1; d=d+np.clip(-V[:,0]*sd/.006,0,4)
            if n[:-1] in ('hum','fem','arm','tib'): d=d+np.clip((V[:,1]-(.185 if n[:-1] in('hum','arm') else .205))/.02,0,3)*.6
        if n in('head','jaw') : d=d+np.clip((.262-V[:,1]-np.clip(V[:,2]-.2,0,1)*3)/.01,0,4)
        if n=='jaw': d=d+np.clip((V[:,1]-.2755)/.0025,0,6)+np.clip((.190-V[:,2])/.01,0,4)
        if n[:3]=='ear': d=d+np.clip((sc.HEAD_C[1]+.026*b['head']-V[:,1])/.005,0,5)
        if n[0]=='t' and n[1].isdigit(): d=d+np.clip((V[:,2]+.176)/.008,0,6)
        W[:,B.index(n)]=np.exp(-d*d*2.2)
    hz=(V[:,2]>.196)&(V[:,1]>.258); keep=[B.index(k) for k in('head','jaw','earL','earR')]; M=np.zeros(len(B)); M[keep]=1; W[hz]*=M; W[hz,B.index('head')]+=.02
    W/=W.sum(1,keepdims=True)+1e-12; A=adjacency(F,len(V)); W0=W.copy()
    for _ in range(6): W=.5*W+.5*(A@W)
    W[hz]=W0[hz]; G=sc.EAR; n0=G['n0']; hd=B.index('head'); W[:n0,hd]+=W[:n0,B.index('earL')]+W[:n0,B.index('earR')]; W[:n0,[B.index('earL'),B.index('earR')]]=0; W[n0:]=0; e=ss(-.12,.30,G['t']); half=len(e)//2; W[n0:,hd]=1-e; W[n0:n0+half,B.index('earL')]=e[:half]; W[n0+half:,B.index('earR')]=e[half:]
    k=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,k,1); w/=w.sum(1,keepdims=True); return k,w
def ss(a,b,x): return coat.ss(a,b,x)
def fur(name,V,N,F,b,E):
    h=b['head']; X=V[:,0]/h*100; Y=(V[:,1]-.300)/h*100; Z=(V[:,2]-.203)/h*100; a=np.abs(X); x,y,z=V.T; fl=b['fluff']; mz=4*b['muz']
    head=ss(.150,.185,z+(y-.29)*.5)*ss(.235,.262,y); tail=ss(-.176,-.200,z-(y-.23)*.4); low=ss(.155,.090,y)*(1-tail)
    C=np.stack([x*1.2,-.30-1.2*ss(.23,.13,y),-np.ones_like(x)],1); C[:]=C+np.stack([0*x,-1.6*ss(.05,.10,z)*ss(.235,.15,y),1.1*ss(.05,.10,z)*ss(.235,.15,y)*.7],1)
    C=C*(1-low)[:,None]+np.array([0,-1,-.12])*low[:,None]*1.2
    nz=np.array([0,-1.2,mz+1.0]); r=np.stack([X,Y,Z],1)-nz; r/=np.linalg.norm(r,axis=1,keepdims=True)+1e-9; C=C*(1-head)[:,None]+r*head[:,None]*1.2
    ear=ss(2.5,3.3,Y+a*.18-.25)*head*ss(3.,1.5,Z); C=C*(1-ear)[:,None]+np.stack([np.sign(x)*.35,np.ones_like(x),-.1*np.ones_like(x)],1)*ear[:,None]
    C=C*(1-tail)[:,None]+np.array([0,-.12,-1])*tail[:,None]
    A=adjacency(F,len(V))
    for _ in range(4): C=.4*C+.6*(A@C)
    wob=np.stack([coat.noise(V.astype(np.float32),42,k*5.1)-.5 for k in range(3)],1); C=C/ (np.linalg.norm(C,axis=1,keepdims=True)+1e-9)+wob*(.75 if not fl else .9)*(1-head)[:,None]+wob*.25*head[:,None]
    C-=N*np.einsum('ij,ij->i',C,N)[:,None]; C/=np.linalg.norm(C,axis=1,keepdims=True)+1e-9
    face=head*ss(-2.2,1.2,Z); muzz=head*ss(1.8,3.0,Z)*ss(.2,-.9,Y)
    S=.0165*(1-.0*low); S=S*(1-low)+.0092*low; S=S*(1-ss(.045,.02,y)*(1-tail))+.0042*ss(.045,.02,y)*(1-tail); S=S*(1-tail)+.0095*tail; S+=.004*ss(.15,.13,y)*(1-low)*(1-tail)*(1-head)+.003*ss(.09,.12,z)*(1-head)
    S=S*(1-head)+head*(.0150*(1-face)+.0086*face); S=S*(1-muzz)+.0024*muzz
    if fl:
        S*=1+1.15*(1-low*.55)*(1-head*.75); ruff=np.exp(-(((z-.135)/.045)**2+((y-.225)/.055)**2)); S+=.020*ruff*(1-face); S+=.013*np.exp(-(((a-3.6)/1.4)**2+((Y+1.7)/1.8)**2))*head*ss(2.,.3,Z); S+=.016*tail; S+=.012*ss(.17,.14,y)*(1-low)*(1-head)*(1-tail); S+=.012*np.exp(-(((z+.17)/.03)**2+((y-.16)/.045)**2))
    o,_,_=coat.opening(V,E); S*=1-.72*ss(.42,.10,o); S+=.0045*np.exp(-(((a-3.3)/1.1)**2+((Y+1.5)/1.5)**2))*head*(1-fl)
    nose=ss(.62,.50,np.hypot(a/.64,(Y+1.42)/.46)*.62)*ss(mz+.0,mz+.35,Z); S*=1-nose
    # ears: short velvet outside, combed to the tip; bare inside but for a fringe along the inner edge
    G=sc.EAR; n0=G['n0']; u=G['up']; u=u-N[n0:]*np.einsum('ij,ij->i',u,N[n0:])[:,None]; C[n0:]=u/(np.linalg.norm(u,axis=1,keepdims=True)+1e-9)
    out=.0058*(1-ss(0,.45,G['t']))+.0030*ss(0,.45,G['t'])-.0010*ss(.7,1,G['t']); out*=1.9 if fl else 1.35; S[n0:]=out*(1-.55*G['rim'])*(1-G['inn'])+G['inn']*.0003
    return C,S,head
@nb.njit(parallel=True)
def ao(V,N,P,J,T,E):
    r=np.empty(len(V))
    for i in nb.prange(len(V)):
        s=0.; 
        for k in range(1,7):
            d=.006*k; s+=max(0.,d-sc.field(V[i,0]+N[i,0]*d,V[i,1]+N[i,1]*d,V[i,2]+N[i,2]*d,P,J,T,E))/d*(1.25/(1+k*.35))
        r[i]=min(1.,max(0.,1-s*.42))
    return r
@nb.njit
def raster(UV,F,R):
    """for every texel: which triangle and where in it"""
    T=-np.ones((R,R),np.int32); B=np.zeros((R,R,2),np.float32)
    for f in range(len(F)):
        a,b,c=UV[F[f,0]]*R-.5,UV[F[f,1]]*R-.5,UV[F[f,2]]*R-.5; d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-12: continue
        x0,x1=max(0,int(np.floor(min(a[0],b[0],c[0])))-1),min(R-1,int(np.ceil(max(a[0],b[0],c[0])))+1); y0,y1=max(0,int(np.floor(min(a[1],b[1],c[1])))-1),min(R-1,int(np.ceil(max(a[1],b[1],c[1])))+1)
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                v=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/d; w=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/d; u=1-v-w
                if u>=-1e-4 and v>=-1e-4 and w>=-1e-4: T[y,x]=f; B[y,x,0]=v; B[y,x,1]=w
    return T,B
def pack(path,items):
    head={}; off=0; body=b''
    for k,a in items.items():
        d=a.tobytes(); head[k]=[{'float32':'Float32Array','uint8':'Uint8Array','int8':'Int8Array','uint16':'Uint16Array','int16':'Int16Array'}[a.dtype.name],off,a.size]; d+=b'\0'*((-len(d))%4); body+=d; off+=len(d)
    h=json.dumps(head).encode(); h+=b' '*((-len(h))%4); open(path,'wb').write(struct.pack('<I',len(h))+h+body)
def q(a,s,t): i=np.iinfo(t); return np.clip(np.round(a*s),i.min,i.max).astype(t)

def bake(name,R=2048):
    b=sc.BUILDS[name]; V,N,F,J,E=sc.sculpt(name); _,P,JJ,T,_=sc.params(b)
    SI,SW=weights(V,F,J,b); C,L,hd=fur(name,V,N,F,b,E); O=ao(V,N,P,JJ,T,E)
    G=sc.EAR; n0=G['n0']; ei=np.zeros(len(V)); ei[n0:]=G['inn']; O[n0:]=(1-G['inn'])*(.80+.20*ss(0,.3,G['t']))+G['inn']*(.16+.62*ss(-.05,.85,G['t'])+.25*np.abs(G['x'])**3)
    q0=((V[:n0]-sc.HEAD_C)/b['head']*100); q0[:,0]=np.abs(q0[:,0]); q0=(q0-[2.42*(.4+.6*b['cheek']),1.95,-.75])@G['M'].T; O[:n0]*=1-.55*(ss(1.05,.75,np.abs(q0[:,0])/G['W'])*ss(-.1,.4,q0[:,2])*ss(G['W']*1.2,G['W']*.7,q0[:,2])*ss(-1.2,-.3,q0[:,1]))
    sV=V.copy(); k=1+.75*hd; sV=sc.HEAD_C+(V-sc.HEAD_C)*k[:,None]            # more texture for the face
    at=xatlas.Atlas(); at.add_mesh(sV.astype(np.float32),F.astype(np.uint32),N.astype(np.float32)); co=xatlas.ChartOptions(); co.max_iterations=3; co.max_cost=5; co.normal_deviation_weight=1.2; po=xatlas.PackOptions(); po.resolution=1024; po.padding=5; po.bilinear=True; at.generate(co,po)
    vm,X,UV=at[0]; X=X.astype(np.int64); V,N,C,L,O,SI,SW=V[vm],N[vm],C[vm],L[vm],O[vm],SI[vm],SW[vm]; ei=ei[vm]
    print(name,'unwrapped',len(V),'util',round(at.utilization,2),'charts',at.chart_count,at.width,at.height)
    Ti,Bc=raster(UV.astype(np.float64),X,R); m=Ti>=0; f=X[Ti[m]]; v,w=Bc[m].T; bc=np.stack([1-v-w,v,w],1); I=lambda A:np.einsum('ij,ij...->i...',bc,A[f])
    p,n,c,l=I(V),I(N),I(C),I(L); ein=I(ei); n/=np.linalg.norm(n,axis=1,keepdims=True); c/=np.linalg.norm(c,axis=1,keepdims=True)+1e-9
    col,fm=coat.paint(name,p.astype(np.float64),n,c,l,E,b,ein); img=np.zeros((R,R,4),np.float32); img[m,:3]=col; img[m,3]=fm
    # bleed past the seams
    mk=m.astype(np.float32); acc=img.copy()
    for s in (3,7,17,41):
        g=cv2.blur(img*mk[...,None],(s,s)); gw=cv2.blur(mk,(s,s)); fill=(~m)&(gw>1e-4)&(acc[...,:3].sum(-1)==0); acc[fill]=(g/np.maximum(gw,1e-6)[...,None])[fill]
    acc[acc[...,:3].sum(-1)==0]=[*col.mean(0),1]
    # alpha stays above a half so nothing is lost when a browser premultiplies it
    out=np.concatenate([np.clip(acc[...,:3],0,1)**(1/2.2),.5+.5*acc[...,3:]],-1); im=(out[...,[2,1,0,3]]*255+.5).astype(np.uint8)
    for r,s,ql in((2048,'',86),(1024,'-s',84)): cv2.imwrite(f'{OUT}/{name}{s}.webp',cv2.resize(im,(r,r),interpolation=cv2.INTER_AREA) if r!=R else im,[cv2.IMWRITE_WEBP_QUALITY,ql])
    # guard hairs: scattered evenly over the coat, more where it is long
    rs=np.random.RandomState(5); A=np.linalg.norm(np.cross(V[X[:,1]]-V[X[:,0]],V[X[:,2]]-V[X[:,0]]),axis=1)*(L[X].mean(1)>.0042)*(1-(hd[vm]*np.maximum(ss(-1.6,.2,(V[:,2]-.203)*100),ss(.2,1.6,(V[:,1]-.300)*100)))[X].mean(1))*ss(.030,.050,V[:,1])[X].mean(1)*(L[X].mean(1)**.6); H=20000 if b['fluff'] else 15000; tri=rs.choice(len(X),H,p=A/A.sum()); u,v=rs.rand(2,H); fl=u+v>1; u[fl],v[fl]=1-u[fl],1-v[fl]; bc=np.stack([1-u-v,u,v],1); I=lambda A:np.einsum('ij,ij...->i...',bc,A[X[tri]])
    hp,hn,hc,hl,huv=I(V),I(N),I(C),I(L),I(UV); hn/=np.linalg.norm(hn,axis=1,keepdims=True); hc/=np.linalg.norm(hc,axis=1,keepdims=True)+1e-9; near=X[tri,np.argmax(bc,1)]; hl=hl*(1.05+.85*rs.rand(H)**1.6)
    # whiskers, brow hairs and ear tufts: x,y,z, dx,dy,dz, length, droop, width, bone
    W=[]; G=sc.EAR; hh=b['head']; mz=4*b['muz']; hb=sc.BONES.index('head')
    def loc(X,Y,Z): return sc.HEAD_C+np.array([X,Y,Z])*hh*.01
    for sd in(1,-1):
        for r,yy in enumerate([-1.62,-1.92,-2.22]):
            for k in range(4):
                z=mz+.50-.26*k-.10*r; d=np.array([sd*(.85+.25*rs.rand()),.10-.22*r+.12*rs.randn(),-.10-.22*k*rs.rand()+.25*(k==0)]); d/=np.linalg.norm(d); W.append([*loc(sd*(.72+k*.24+r*.05),yy-.05*k,z),*d,(.038+.032*rs.rand())*(.75+.12*k),.30+.25*rs.rand(),.00034,hb])
        for k in range(4): d=np.array([sd*(.25+.25*rs.rand()),1,.25-.2*k]); d/=np.linalg.norm(d); W.append([*loc(sd*(1.45+.22*k),1.35,2.25-.2*k),*d,.022+.016*rs.rand(),.35,.00024,hb])
        eb=sc.BONES.index('earL' if sd>0 else 'earR')
        half=len(G['t'])//2; o=0 if sd>0 else half; sl=np.arange(o,o+half); pool=sl[(G['inn'][sl]>.5)&(G['x'][sl]<-.12)&(G['x'][sl]>-.97)&(G['t'][sl]>.02)&(G['t'][sl]<.62)]
        for i in rs.choice(pool,120 if b['fluff'] else 84):
            t=G['t'][i]; d=G['up'][i]*(.55+.5*rs.rand())+G['N'][i]*(.35+.25*rs.rand())+np.array([sd*(.35+.45*rs.rand()),0,.25*rs.rand()]); d/=np.linalg.norm(d); W.append([*(G['P'][i]+rs.randn(3)*.0006),*d,(.010+.012*rs.rand())*(1.6 if b['fluff'] else 1)*(1.15-.7*t),.25,.00026,eb])
    W=np.array(W,np.float32); wp,wk=sc.warp(b,W[:,:3]); W[:,:3]=wp; W[:,6]*=wk**.7; W[:,8]*=wk**.5
    ec,ek=sc.warp(b,E[:3]); V,_=sc.warp(b,V); hp,hk=sc.warp(b,hp); J={k:sc.warp(b,v)[0] for k,v in J.items()}
    pack(f'{OUT}/{name}.pack',dict(pos=q(V,60000,np.int16),nrm=q(N,127,np.int8),uv=q(UV,65535,np.uint16),si=SI.astype(np.uint8),sw=q(SW,255,np.uint8),fur=q(np.concatenate([C,(L/.06*1.0)[:,None]],1),127,np.int8),ao=q(O,255,np.uint8),idx=X.astype(np.uint16).ravel(),
      hp=q(hp,60000,np.int16),hn=q(hn,127,np.int8),hc=q(np.concatenate([hc,np.minimum(1,hl/.06)[:,None]],1),127,np.int8),huv=q(huv,65535,np.uint16),hsi=SI[near].astype(np.uint8),hsw=q(SW[near],255,np.uint8),
      wh=W.ravel(),joints=np.array([J[k] for k in sc.BONES],np.float32).ravel(),eye=np.array([*ec,*E[3:12],.0110*hh*E[15]*ek[0],*[E[12],E[13],E[14]]],np.float32)))
    print(name,'done',os.path.getsize(f'{OUT}/{name}.pack')//1024,'KB',[os.path.getsize(f'{OUT}/{name}{s}.webp')//1024 for s in('','-s')])
if __name__=='__main__':
    json.dump(dict(bones=sc.BONES,parent=[-1 if sc.PARENT.get(k) is None else sc.BONES.index(sc.PARENT[k]) for k in sc.BONES]),open(OUT+'/rig.json','w'))
    for n in sys.argv[1:] or sc.BUILDS: bake(n)
    import subprocess; subprocess.run(['node',os.path.dirname(os.path.abspath(__file__))+'/lod.mjs',*(sys.argv[1:] or sc.BUILDS)],check=True)
