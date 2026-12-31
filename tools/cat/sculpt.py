"""Sculpts a cat as a smooth distance field, at life size in metres. Facing +z, y up.
Proportions follow a real domestic cat: 46 cm nose to rump, 25 cm at the withers."""
import numpy as np, numba as nb
from skimage.measure import marching_cubes
import fast_simplification, trimesh

BUILDS = {
 # big ginger tom: deep chest, broad cheeks, short dense coat, large round-tipped ears
 'bowser': dict(g=1.22, belly=1.22, leg=1.08, head=1.09, cheek=1.24, neck=1.52, ear=.74, earw=1.02, eart=1.6, tail=1.08, tl=.92, fluff=0.0, muz=.86, eye=1.12, big=1.30, leg0=.84),
 # small-boned under a great deal of hair
 'reggie': dict(g=1.12, belly=1.15, leg=1.06, head=1.08, cheek=1.20, neck=1.50, ear=.68, earw=1.0, eart=1.05, tail=1.75, tl=.95, fluff=1.0, muz=.80, eye=1.15, big=1.32, leg0=.82),
 # lithe tabby
 'freya': dict(g=1.15, belly=1.18, leg=1.02, head=1.05, cheek=1.20, neck=1.38, ear=.73, earw=1.02, eart=1.05, tail=1.0, tl=1.0, fluff=0.0, muz=.84, eye=1.15, big=1.30, leg0=.84),
}
BONES = ['root','spine1','spine2','chest','neck1','neck2','head','jaw','earL','earR',
 't0','t1','t2','t3','t4','t5','t6','t7',
 'scapL','humL','armL','carpL','toeL','scapR','humR','armR','carpR','toeR',
 'femL','tibL','metL','htoeL','femR','tibR','metR','htoeR']
PARENT = {'root':None,'spine1':'root','spine2':'spine1','chest':'spine2','neck1':'chest','neck2':'neck1','head':'neck2','jaw':'head','earL':'head','earR':'head',
 't0':'root',**{f't{i}':f't{i-1}' for i in range(1,8)}}
for s in 'LR':
    PARENT.update({f'scap{s}':'chest',f'hum{s}':f'scap{s}',f'arm{s}':f'hum{s}',f'carp{s}':f'arm{s}',f'toe{s}':f'carp{s}',f'fem{s}':'root',f'tib{s}':f'fem{s}',f'met{s}':f'tib{s}',f'htoe{s}':f'met{s}'})
HEAD_C = np.array([0,.300,.203])

def joints(b):
    g=b['g']; w=.036+.010*g; J={
     'root':[0,.224,-.135],'spine1':[0,.232,-.075],'spine2':[0,.230,-.005],'chest':[0,.222,.055],'neck1':[0,.238,.108],'neck2':[0,.262,.140],'head':[0,.288,.168],'jaw':[0,.283,.19]}
    h=b['head']
    J['earL']=[.026*h,HEAD_C[1]+.024*h,HEAD_C[2]-.008*h]
    F={'scap':[w*.72,.238,.078],'hum':[w*.95,.168,.116],'arm':[w*.98,.132,.058],'carp':[w*.86,.046,.074],'toe':[w*.86,.014,.092],
       'fem':[w*.86,.200,-.135],'tib':[w*1.06,.134,-.086],'met':[w*.92,.068,-.172],'htoe':[w*.92,.014,-.150]}
    for k,v in F.items():
        J[k+'L']=v; J[k+'R']=[-v[0],v[1],v[2]]
    J['earR']=[-J['earL'][0],J['earL'][1],J['earL'][2]]
    y,z=.232,-.182; L=.037*b['tl']
    for i in range(9):
        J[f't{i}']=[0,y,z]; a=[-.55,-.5,-.4,-.25,-.1,0,.1,.2,.2][i]; y+=np.sin(a)*L; z-=np.cos(a)*L
    return {k:np.array(v,float) for k,v in J.items()}

@nb.njit(fastmath=True)
def smin(a,b,k):
    h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*h*k/6.
@nb.njit(fastmath=True)
def cone(px,py,pz,a,b,r1,r2):
    bx,by,bz=b[0]-a[0],b[1]-a[1],b[2]-a[2]; qx,qy,qz=px-a[0],py-a[1],pz-a[2]
    h=min(1.,max(0.,(qx*bx+qy*by+qz*bz)/(bx*bx+by*by+bz*bz+1e-12)))
    return np.sqrt((qx-bx*h)**2+(qy-by*h)**2+(qz-bz*h)**2)-(r1+(r2-r1)*h)
@nb.njit(fastmath=True)
def ell(px,py,pz,cx,cy,cz,rx,ry,rz):
    x,y,z=(px-cx)/rx,(py-cy)/ry,(pz-cz)/rz; k0=np.sqrt(x*x+y*y+z*z); k1=np.sqrt((x/rx)**2+(y/ry)**2+(z/rz)**2)
    return k0*(k0-1.)/k1 if k1>1e-9 else -min(rx,ry,rz)

@nb.njit(fastmath=True)
def body(x,y,z,P,J,T):
    g,belly,leg,neck,fluff=P[0],P[1],P[2],P[3],P[4]; ax=abs(x)
    # trunk: ribcage, loin, belly, pelvis
    d=ell(x,y,z,0,.190,.050,.045*g,.060*(.55+.45*g),.082)
    d=smin(d,ell(x,y,z,0,.214,.040,.033*g,.036,.095),.03)
    d=smin(d,ell(x,y,z,0,.187-.003*belly,-.040,.045*g*(.4+.6*belly),.049*belly,.090),.045)
    d=smin(d,cone(x,y,z,(0.,.226,.06),(0.,.224,-.12),.026*g,.030*g),.03)
    d=smin(d,ell(x,y,z,0,.198,-.128,.041*g,.049,.058),.04)
    # breastbone, shoulder blades and the muscle over them
    d=smin(d,ell(x,y,z,0,.172,.108,.030*g,.036,.034),.03)
    S,H,A,C,F=J[0],J[1],J[2],J[3],J[4]
    d=smin(d,cone(ax,y,z,(S[0],S[1]-.004,S[2]),(H[0]*.98,H[1]+.008,H[2]-.008),.016*g,.0175*g),.030)
    d=smin(d,ell(ax,y,z,H[0]*.70,.172,.066,.018*g*leg,.034,.036),.034)
    d=smin(d,ell(x,y,z,0,.158,.074,.030*g,.028,.046),.035)
    # neck and nape
    d=smin(d,cone(x,y,z,(0.,.206,.090),(0.,.274,.158),.040*neck,.0265*neck),.045)
    d=smin(d,cone(x,y,z,(0.,.236,.080),(0.,.292,.156),.024*neck,.021*neck),.03)
    if fluff>0:
        d=smin(d,ell(x,y,z,0,.212,.128,.052,.056,.034),.04)
        d=smin(d,ell(ax,y,z,.030,.268,.166,.026,.034,.026),.03)
        d=smin(d,ell(x,y,z,0,.160,-.03,.040*g,.034,.12),.04)
        d=smin(d,ell(ax,y,z,.040,.165,-.150,.026,.052,.042),.03)
    # forelegs
    l=cone(ax,y,z,(H[0],H[1],H[2]),(A[0],A[1],A[2]),.0225*leg,.0215*leg)
    m=cone(ax,y,z,(A[0],A[1]+.004,A[2]+.002),(C[0],C[1],C[2]),.0212*leg,.0110*leg)
    m=smin(m,ell(ax,y,z,A[0]*.99,.108,.067,.0150*leg,.030,.0165*leg),.012)
    l=smin(l,m,.014)
    m=cone(ax,y,z,(C[0],C[1],C[2]),(F[0],.020,F[2]-.008),.0110*leg,.0125*leg); l=smin(l,m,.008)
    p=ell(ax,y,z,F[0],.0125,F[2]-.001,.0165*leg,.0125,.018)
    for i in range(4):
        o=(i-1.5); tz=F[2]+.0135-abs(o)*.0036
        p=smin(p,ell(ax,y,z,F[0]+o*.0082*leg,.0095,tz,.0056*leg,.0088,.0105),.0032)
    l=smin(l,p,.010)
    # hind legs: heavy thigh, thin hock, long foot
    Q,K,M,N=J[5],J[6],J[7],J[8]
    h=ell(ax,y,z,Q[0]*.98,.172,-.122,.023*g*(.5+.5*leg),.054,.048)
    h=smin(h,cone(ax,y,z,(Q[0],Q[1],Q[2]),(K[0],K[1],K[2]),.029*leg,.020*leg),.02)
    h=smin(h,cone(ax,y,z,(K[0],K[1]-.002,K[2]-.004),(M[0],M[1]+.004,M[2]+.002),.0195*leg,.0092*leg),.016)
    h=smin(h,cone(ax,y,z,(K[0],K[1]-.004,K[2]-.034),(M[0],M[1]+.012,M[2]-.001),.0135*leg,.0062*leg),.012)
    h=smin(h,cone(ax,y,z,(M[0],M[1],M[2]),(N[0],.022,N[2]-.003),.0098*leg,.0112*leg),.007)
    p=ell(ax,y,z,N[0],.0125,N[2]-.001,.0155*leg,.0122,.020)
    for i in range(4):
        o=(i-1.5); tz=N[2]+.0165-abs(o)*.0032
        p=smin(p,ell(ax,y,z,N[0]+o*.0077*leg,.0092,tz,.0053*leg,.0085,.0105),.003)
    h=smin(h,p,.010)
    d=smin(d,l,.036); d=smin(d,h,.022)
    # tail
    t=1e3
    for i in range(8):
        t=min(t,cone(x,y,z,(T[i,0],T[i,1],T[i,2]),(T[i+1,0],T[i+1,1],T[i+1,2]),T[i,3],T[i+1,3]))
    return smin(d,t,.022)

@nb.njit(fastmath=True)
def almond(px,py,pz,E):
    """angle-space eye opening. returns (signed opening, distance from eye centre, forward)"""
    dx,dy,dz=px-E[0],py-E[1],pz-E[2]; r=np.sqrt(dx*dx+dy*dy+dz*dz)+1e-9
    u=(dx*E[3]+dy*E[4]+dz*E[5])/r; v=(dx*E[6]+dy*E[7]+dz*E[8])/r; w=(dx*E[9]+dy*E[10]+dz*E[11])/r
    u,v=u*E[13]+v*E[14],-u*E[14]+v*E[13]      # tilt
    # upper lid is flatter towards the nose, lower lid rounder
    R=E[12]; up=np.sqrt((u-.01)**2+(v+.36*R)**2)-1.03*R; lo=np.sqrt((u+.01)**2+(v-.34*R)**2)-1.02*R
    return max(up,lo),r,w

@nb.njit(fastmath=True)
def head(x,y,z,P,E):
    h,cheek,muz,fluff,earh,earw,eart=P[5],P[6],P[7],P[4],P[8],P[9],P[10]
    X,Y,Z=x/h*100,(y-.300)/h*100,(z-.203)/h*100; a=abs(X)      # centimetres
    d=ell(X,Y,Z,0,.80,-.70,3.25*(.5+.5*cheek),2.95,3.45)
    d=smin(d,ell(X,Y,Z,0,1.55,.9,2.2,1.55,1.9),1.0)
    d=smin(d,ell(a,Y,Z,2.20*cheek,-.95,-.05,1.50,1.85,2.0),1.3)                # cheekbone
    d=smin(d,ell(a,Y,Z,1.60*cheek,-2.10,.25,1.30,1.30,2.0),1.1)               # jaw
    d=smin(d,cone(a,Y,Z,(.35,-1.05,1.9),(.18,-1.85,4.0*muz),1.55,.98),.9)       # muzzle
    d=smin(d,cone(X,Y,Z,(0.,1.25,2.35),(0.,-1.18,4.45*muz),.90,.50),1.15)       # bridge, with the stop between the eyes
    d=smin(d,ell(a,Y,Z,1.62,1.45,1.25,1.60,.80,1.20),1.5)                        # brow
    d=smin(d,ell(a,Y,Z,2.35,.25,1.0,1.0,1.4,1.35),1.0)                         # temple
    d=smin(d,ell(a,Y,Z,1.60,-1.45,2.15,1.25,1.05,1.35),1.1)                        # under the eye
    # lids: a skin over the eyeball
    e=np.sqrt((abs(x)-E[0])**2+(y-E[1])**2+(z-E[2])**2)/h*100
    d=smin(d,e-1.225*E[15],.55)
    # whisker pads, chin, nose
    mz=4.0*muz
    d=smin(d,ell(a,Y,Z,.76,-2.14,mz-.06,1.04,.82,1.00),.40)
    d=smin(d,ell(X,Y,Z,0,-2.98,mz-.52,.86,.56,.88),.30)
    d=smin(d,ell(a,Y,Z,.70,-2.66,2.2,1.0,.80,1.5),.9)
    d=smin(d,ell(X,Y,Z,0,-1.48,mz+.62,.48,.34,.36),.28)
    d=smin(d,ell(a,Y,Z,.33,-1.60,mz+.54,.22,.21,.26),.14)
    # nostrils, philtrum, mouth line
    n=np.sqrt(((a-.29)/.13)**2+((Y+1.70)/.08)**2+((Z-(mz+.92))/.22)**2); d+=.16*np.exp(-n*n)
    if Z>mz+.2: d+=.075*np.exp(-(X/.055)**2)*min(1.,max(0.,(-1.80-Y)/.1))*min(1.,max(0.,(Y+2.62)/.1))
    ly=-2.50-.22*min(1.,max(0.,(a-.03)/.62))+.12*max(0.,a-.85)
    if Z>2.: d+=.065*np.exp(-((Y-ly)/.085)**2)*min(1.,max(0.,(1.50-a)/.5))*min(1.,(Z-2.)/.6)
    # the opening between the lids
    o,r,w=almond(abs(x),y,z,E)
    if w>.2:
        c=max(o*1.1,(.90*E[15]-e)); d=-smin(-d,c,.07)
    # the mound each ear stands on; the ear itself is its own surface, see ears()
    ox,oy,oz=a-2.42*(.4+.6*cheek),Y-1.95,Z+.75
    d=smin(d,ell(ox,oy,oz,.0,-1.05,-.35,1.70*earw,1.15,1.35),1.5)
    if fluff>0:
        d=smin(d,ell(a,Y,Z,2.75,-1.9,-.5,1.35,1.9,1.7),1.0)
    return d*h*.01

@nb.njit(parallel=True,fastmath=True)
def grid(XS,YS,ZS,P,J,T,E):
    D=np.empty((len(XS),len(YS),len(ZS)),np.float32)
    for i in nb.prange(len(XS)):
        for j in range(len(YS)):
            for k in range(len(ZS)):
                D[i,j,k]=field(XS[i],YS[j],ZS[k],P,J,T,E)
    return D
@nb.njit(fastmath=True)
def field(x,y,z,P,J,T,E):
    if z>.10 and y>.2:
        hd=head(x,y,z,P,E)
        if z>.235: return hd
        return smin(body(x,y,z,P,J,T),hd,.022)
    return body(x,y,z,P,J,T)
@nb.njit(parallel=True)
def grads(V,P,J,T,E,e):
    N=np.empty_like(V)
    for i in nb.prange(len(V)):
        x,y,z=V[i]
        a=field(x+e,y,z,P,J,T,E)-field(x-e,y,z,P,J,T,E); b=field(x,y+e,z,P,J,T,E)-field(x,y-e,z,P,J,T,E); c=field(x,y,z+e,P,J,T,E)-field(x,y,z-e,P,J,T,E)
        l=np.sqrt(a*a+b*b+c*c)+1e-12; N[i,0]=a/l; N[i,1]=b/l; N[i,2]=c/l
    return N

def tailr(b,t):
    base=.0125*(1-.42*t); plume=(b['tail']-1)*.020*np.sin(min(1,t*1.15+.12)*np.pi*.66)
    r=base*(.8+.2*min(b['tail'],1.2))+max(0,plume); return r*(.55 if t>=1 else 1)

def eye_params(b):
    h=b['head']; s=b['eye']; c=HEAD_C+np.array([1.70,-.14,2.26])*h*.01
    yaw,pitch=.40,.10; f=np.array([np.sin(yaw)*np.cos(pitch),np.sin(pitch),np.cos(yaw)*np.cos(pitch)])
    u=np.cross([0,1,0],f); u/=np.linalg.norm(u); v=np.cross(f,u); tilt=.06
    return np.array([*c,*u,*v,*f,.745,np.cos(tilt),np.sin(tilt),s])

def params(b):
    J=joints(b); P=np.array([b['g'],b['belly'],b['leg'],b['neck'],b['fluff'],b['head'],b['cheek'],b['muz'],b['ear'],b['earw'],b['eart']])
    JJ=np.array([J[k+'L'] for k in ['scap','hum','arm','carp','toe','fem','tib','met','htoe']])
    T=np.array([[*J[f't{i}'],tailr(b,i/8)] for i in range(9)]); return J,P,JJ,T,eye_params(b)

def axis(pts):
    o=[]
    for (a,s),(e,_) in zip(pts[:-1],pts[1:]):
        n=max(1,round((e-a)/s)); o+=[a+(e-a)*i/n for i in range(n)]
    return np.array(o+[pts[-1][0]])

def sculpt(name,verts=10800,verbose=True):
    b=BUILDS[name]; J,P,JJ,T,E=params(b); f=.0007
    zt=T[:,2].min()-.05
    XS=axis([(-.115,.0026),(-.054,f),(.054,.0026),(.115,0)]); YS=axis([(-.004,.0014),(.03,.0024),(.238,f),(.385,0)]); ZS=axis([(zt,.003),(.13,f),(.268,0)])
    D=grid(XS,YS,ZS,P,JJ,T,E); v,fc,_,_=marching_cubes(D,0.)
    V=np.stack([np.interp(v[:,i],np.arange(len(A)),A) for i,A in enumerate((XS,YS,ZS))],1)
    m=trimesh.Trimesh(V,fc,process=True); parts=m.split(only_watertight=False); m=max(parts,key=lambda q:len(q.vertices))
    # feet flat on the ground: keep what is above it
    V=np.array(m.vertices); F=np.array(m.faces)
    # finer on the face: scale it up while simplifying
    hc=HEAD_C; w=np.clip((V[:,2]-.150)/.03,0,1)*np.clip((V[:,1]-.245)/.02,0,1); face=np.clip((V[:,2]-.215)/.012,0,1)*w
    VV,FF=fast_simplification.simplify(V.astype(np.float32),F.astype(np.int32),target_count=160000,agg=3)
    m=trimesh.Trimesh(VV,FF,process=True); V,F=np.array(m.vertices),np.array(m.faces)
    V,F=remesh(V,F,verts)
    for _ in range(3):   # pull stray points back onto the surface
        d=np.array([field(*v,P,JJ,T,E) for v in V]); bad=np.abs(d)>.0007; G=grads(V,P,JJ,T,E,.0009); V=V-G*np.clip(d,-.004,.004)[:,None]*bad[:,None]
    N=grads(V,P,JJ,T,E,.0009)
    if (np.einsum('ij,ij->i',np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),N[F[:,0]])).mean()<0: F=F[:,::-1]
    V,N,F=ears(b,V,N,F)
    if verbose: print(name,len(V),'verts',len(F),'tris',V.min(0),V.max(0))
    return V,N,F,J,E
EAR={}
def warp(b,V):
    """Last change to the proportions, after everything is painted and weighted: a rounder, larger head on shorter legs. Returns points and how much each grew."""
    V=np.array(V,float); sh=V.shape; V=V.reshape(-1,3); y,z=V[:,1],V[:,2]; t=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
    w=t(.140,.180,z+(y-.29)*.5)*t(.232,.262,y+.4*np.maximum(0,z-.2)); k=1+(b['big']-1)*w; c=np.array([0,.284,.166]); V=c+(V-c)*k[:,None]
    l,Y=b['leg0'],.150; y=V[:,1]; V[:,1]=np.where(y<Y,y*l,y-(1-l)*Y); return V.reshape(sh),k
def ears(b,V,N,F,rows=24,half=17):
    """Each ear is one closed skin: a cupped, tapering leaf with a rounded rim, standing in the fur of the head."""
    h,w,tp=b['ear'],b['earw'],b['eart']; hh=b['head']
    def Rz(c,s): return np.array([[c,-s,0],[s,c,0],[0,0,1.]])
    def Rx(c,s): return np.array([[1.,0,0],[0,c,s],[0,-s,c]])
    def Ry(c,s): return np.array([[c,0,-s],[0,1.,0],[s,0,c]])
    M=Ry(.848,.530)@Rx(.990,.139)@Rz(.965,.262)
    t=np.concatenate([[-.34,-.22,-.11],np.sin(np.linspace(0,1,rows-3)*np.pi/2*.985)]); tt=np.clip(t,0,1)
    lo=.90+.10*np.clip((t+.34)/.62,0,1); W=lo*1.72*w*np.maximum(0,1-tt**(1.55*tp))**(.62/tp**.3)*(1+.12*np.sin(np.clip(tt*1.6,0,1)*np.pi))+.05*(1-tt**6)
    al=1.42-.55*tt; th=(.155-.07*tt)*np.sqrt(np.maximum(0,1-tt**14)); fi=np.sin(np.linspace(-1,1,half+1)*np.pi/2)
    ph=np.concatenate([fi,fi[::-1][1:-1]]); side=np.concatenate([np.ones(half+1),-np.ones(half-1)]); n=len(ph)
    P=np.empty((rows,n,3)); inn=np.empty((rows,n)); rim=np.empty((rows,n))
    for r in range(rows):
        A=ph*al[r]; Wd=W[r]*(1+.07*ph*np.sin(tt[r]*np.pi)); R=Wd/np.sin(al[r]); e=np.sqrt(np.maximum(0,1-np.abs(ph)**7))*side*th[r]
        P[r,:,0]=R*np.sin(A)+np.sin(A)*e; P[r,:,2]=R*(1-np.cos(A))-np.cos(A)*e+(-.10*W[0]-.25*tt[r]+.35*tt[r]**3); P[r,:,1]=t[r]*4.55*h; P[r,:,0]+=.10*tt[r]**2-.42*(1-min(1,(t[r]+.34)/.50))
        inn[r]=(side<0)*np.clip((1-np.abs(ph))/.05,0,1); rim[r]=np.clip(1-(1-np.abs(ph))/.10,0,1)
    p=P.reshape(-1,3); f=[]
    for r in range(rows-1):
        for k in range(n):
            a,c=r*n+k,r*n+(k+1)%n; f+=[[a,c,a+n],[c,c+n,a+n]]
    top=len(p); p=np.vstack([p,P[-1].mean(0)+[0,.012,0]]); f+=[[(rows-1)*n+k,(rows-1)*n+(k+1)%n,top] for k in range(n)]; f=np.array(f)
    inn=np.append(inn.ravel(),0); rim=np.append(rim.ravel(),1); ty=np.append(np.repeat(t,n),1); fx=np.append(np.tile(ph,rows),0)
    m=trimesh.Trimesh(p,f,process=False); nn=np.array(m.vertex_normals)
    if (nn[(side>0).nonzero()[0]+8*n][:,2]).mean()>0: f=f[:,::-1]; nn=-nn
    n0=len(V); q=p@M+np.array([2.42*(.4+.6*b['cheek']),1.95,-.75]); nq=nn@M; g=np.stack([0*ty,np.ones_like(ty),-.35*ty],1)@M; O=[]
    for s in (1,-1):
        S=np.array([s,1,1]); F=np.vstack([F,(f if s>0 else f[:,::-1])+len(V)]); V=np.vstack([V,q*S*hh*.01+HEAD_C]); N=np.vstack([N,nq*S]); O.append(g*S)
    EAR.clear(); EAR.update(n0=n0,inn=np.tile(inn,2),rim=np.tile(rim,2),t=np.tile(ty,2),x=np.tile(fx,2),up=np.vstack(O),W=W[0],M=M,P=V[n0:].copy(),N=N[n0:].copy()); return V,N,F
def remesh(V,F,target):
    """even triangles, small on the face and ears, larger on the trunk"""
    import pymeshlab as ml
    q=np.clip((V[:,2]-.165)/.03,0,1)*np.clip((V[:,1]-.25)/.02,0,1); fr=np.clip((V[:,2]-.225)/.02,0,1)*q; paw=np.clip((.03-V[:,1])/.01,0,1)
    ey=np.clip(1-np.abs(np.hypot(np.abs(V[:,0])-.0195,V[:,1]-.300)-.009)/.006,0,1)*fr
    size=1+5*q+14*fr+50*ey+4*paw
    ms=ml.MeshSet(verbose=False); ms.add_mesh(ml.Mesh(V,F,v_scalar_array=size))
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=target*2,qualitythr=.6,preservenormal=True,qualityweight=True,optimalplacement=True,planarquadric=True,planarweight=.002)
    m=ms.current_mesh(); return np.array(m.vertex_matrix()),np.array(m.face_matrix())

if __name__=='__main__':
    import sys,time
    for n in sys.argv[1:] or BUILDS:
        t=time.time(); V,N,F,J,E=sculpt(n); print(round(time.time()-t,1),'s'); np.savez(f'/tmp/{n}.npz',V=V,N=N,F=F)
