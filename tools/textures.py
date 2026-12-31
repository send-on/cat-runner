"""Makes the surface library: every material as colour, normal, roughness, metalness, occlusion and height, tiling, from noise and simple weathering rules."""
import numpy as np, cv2, os, sys
from scipy.spatial import cKDTree
from concurrent.futures import ProcessPoolExecutor
R=1024; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/tex'); yy,xx=np.mgrid[0:R,0:R]/R
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def nz(seed,f0,f1=None,b=1.8,ax=1.,ay=1.):
    """tiling noise with frequencies f0..f1 (cycles per tile), 0..1"""
    r=np.random.RandomState(seed); f1=f1 or f0*2; kx=np.fft.fftfreq(R)*R*ax; ky=np.fft.fftfreq(R)[:,None]*R*ay; k=np.hypot(kx,ky); A=np.where((k>=f0*.5)&(k<=f1),1/np.maximum(k,1)**b,0)*np.exp(2j*np.pi*r.rand(R,R)); n=np.real(np.fft.ifft2(A)); n=(n-n.mean())/n.std(); return np.clip(.5+n*.22,0,1)
def fb(seed,f=3,b=1.6): return nz(seed,f,R*.45,b)
def blur(a,s): return cv2.GaussianBlur(np.tile(a,(3,3)).astype(np.float32) if s>6 else np.pad(a,32,mode='wrap').astype(np.float32),(0,0),s)[(R if s>6 else 32):(2*R if s>6 else 32+R),(R if s>6 else 32):(2*R if s>6 else 32+R)]
def vor(pts,wx=1.,wy=1.):
    P=np.concatenate([pts+[i,j] for i in(-1,0,1) for j in(-1,0,1)]); t=cKDTree(P*[wx,wy]); d,i=t.query(np.stack([xx*wx,yy*wy],-1).reshape(-1,2),k=2); return d[:,0].reshape(R,R),d[:,1].reshape(R,R),(i[:,0]%len(pts)).reshape(R,R)
def c(*v): return (np.array(v)/255.)**2.2
def mix(a,b,t): return a+(np.asarray(b)-a)*(t[...,None] if np.ndim(t)==2 else t)
def warp(a,s,amp): dx=(nz(s,4,24)-.5)*amp; dy=(nz(s+1,4,24)-.5)*amp; return cv2.remap(np.pad(a,64,mode='wrap').astype(np.float32),(xx*R+dx+64).astype(np.float32),(yy*R+dy+64).astype(np.float32),cv2.INTER_LINEAR)
def scratches(seed,n,l=.12,horiz=None):
    r=np.random.RandomState(seed); im=np.zeros((R*3,R*3),np.float32)
    for _ in range(n):
        x,y=r.rand(2)*R+R; a=r.rand()*np.pi if horiz is None else horiz+r.randn()*.15; L=r.rand()*l*R; p2=(int(x+np.cos(a)*L),int(y+np.sin(a)*L))
        for i in(-1,0,1):
            for j in(-1,0,1): cv2.line(im,(int(x)+i*R,int(y)+j*R),(p2[0]+i*R,p2[1]+j*R),float(.3+.7*r.rand()),1,cv2.LINE_AA)
    return im[R:2*R,R:2*R]
def drips(seed,n):
    r=np.random.RandomState(seed); o=np.zeros((R,R))
    for _ in range(n):
        x=r.rand(); L=.15+r.rand()*.7; y=r.rand(); w=.002+.008*r.rand()**2; dx=np.abs((xx-x-.004*np.sin(yy*22+x*9)+.5)%1-.5); dy=(yy-y)%1; o=np.maximum(o,np.exp(-(dx/w)**2)*ss(L,0,dy)*(.4+.6*r.rand()))
    return o
def out(name,col,h,rough,metal=None,amp=2.,ao=None,alpha=None):
    """h in 0..1; amp is how deep that is in texels/100"""
    h=h.astype(np.float32); k=amp*R/100; gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k*.5; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k*.5; n=np.stack([-gx,gy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    if ao is None: ao=np.clip(1-(np.maximum(0,blur(h,5)-h)*1.3+np.maximum(0,blur(h,18)-h)*1.2)*min(2.,amp*.6),.15,1)
    if alpha is not None: ao=alpha
    m=np.zeros((R,R)) if metal is None else metal; A=np.clip(col,0,1)**(1/2.2); B=np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,np.broadcast_to(np.clip(rough,.03,1),(R,R))],-1); C=np.stack([np.broadcast_to(ao,(R,R)),m,h],-1)
    im=(np.concatenate([A,B,C],0)*255+.5).astype(np.uint8)[...,::-1]; os.makedirs(OUT,exist_ok=True)
    cv2.imwrite(f'{OUT}/{name}.webp',im,[cv2.IMWRITE_WEBP_QUALITY,74]); cv2.imwrite(f'{OUT}/{name}-s.webp',cv2.resize(im,(512,1536),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,78]); return im

def setts():   # worn granite blocks in rows, mortar of grit and moss
    r=np.random.RandomState(3); rows=10; n=7; row=yy*rows+(nz(5,2,6)-.5)*.35; ri=np.floor(row).astype(int)%rows; fy=row-np.floor(row); w=np.zeros((rows,n)); 
    for i in range(rows): q=.75+.5*r.rand(n); w[i]=np.cumsum(q/q.sum())
    off=r.rand(rows); x=(xx+off[ri]+(nz(6,3,8)-.5)*.012)%1; e=np.concatenate([np.zeros((rows,1)),w],1); k=(x[...,None]>=w[ri]).sum(-1).clip(0,n-1); a=e[ri,k]; b=e[ri,k+1]; u=(x-a)/(b-a); wd=(b-a); id_=ri*n+k
    dx=np.minimum(u,1-u)*wd*rows; dy=np.minimum(fy,1-fy); rr=.17; q=np.hypot(np.maximum(rr-dx,0),np.maximum(rr-dy,0)); ed=np.where((dx<rr)&(dy<rr),rr-q,np.minimum(dx,dy)); ed=ed+(nz(8,20,90)-.5)*.06
    dome=ss(.03,.24,ed); tl=r.rand(rows*n)[id_]; tx=(r.rand(rows*n)[id_]-.5); ty=(r.rand(rows*n)[id_]-.5); g=fb(9,30,1.1); f2=nz(10,120,400,1.); h=dome*(.62+.20*tl+(u-.5)*tx*.22+(fy-.5)*ty*.22)+(g-.5)*.16*dome+(f2-.5)*.05
    grit=nz(11,150,480,.6); h=np.where(dome<.12,h*.6+grit*.09,h); pal=np.array([c(122,116,110),c(104,101,100),c(138,128,116),c(112,102,96),c(128,124,122)]); col=pal[(r.rand(rows*n)*5).astype(int)][id_]*(.78+.45*r.rand(rows*n)[id_])[...,None]
    sp=nz(12,170,500,.3); col=col*(.72+.55*g)[...,None]*(1+(sp-.5)*.75)[...,None]; mort=c(64,55,46)*(.6+.8*grit)[...,None]; moss=mix(mort,c(70,70,46)*(.6+.8*grit)[...,None],ss(.52,.66,fb(13,4))*.8); col=mix(moss,col,ss(.05,.17,ed)); col=mix(col,col*.62,ss(.55,.75,fb(14,3))*.5)
    top=ss(.55,.95,h); out('setts',col,h,.80-.26*top*ss(.35,.6,fb(15,4))+(sp-.5)*.12,amp=5.5)
def concrete():
    g=fb(20,2,1.5); f=nz(21,60,400,.9); pits=ss(.76,.80,nz(22,60,160,1.)); cr=np.abs(warp(nz(23,3,20,1.6),24,90)-.5); crack=ss(.010,.002,cr)*ss(.55,.62,fb(25,3)); h=.6+(g-.5)*.22+(f-.5)*.07-pits*.25-crack*.4; tr=blur(scratches(26,240,.5,.02),1.2)
    col=c(138,133,126)*(.62+.72*g)[...,None]*(1+(f-.5)*.35)[...,None]; st=ss(.5,.72,fb(27,2)); col=mix(col,c(84,78,70)*(.7+.6*f)[...,None],st*.65); col=mix(col,c(112,82,54),ss(.66,.8,fb(28,3))*.35); col*=(1-crack*.7-pits*.45)[...,None]; col=mix(col,col*1.25,np.clip(tr,0,1)*.4)
    out('concrete',col,h,.86-.36*st+(f-.5)*.15,amp=2.2)
def planks(name,cols,n,seed,weather,amp=3.2,nail=True):   # boards running along y
    r=np.random.RandomState(seed); w=.85+.3*r.rand(n); w=np.cumsum(w/w.sum()); e=np.concatenate([[0],w]); k=(xx[...,None]>=w).sum(-1).clip(0,n-1); u=(xx-e[k])/(e[k+1]-e[k]); wd=(e[k+1]-e[k]); off=r.rand(n)*7
    phase=(yy+r.rand(n)[k])%1; gx=u*wd*46+off[k]*13; wob=(nz(seed+1,2,14,1.6,1.,2.2)-.5)*9; rings=.5+.5*np.sin((gx+wob)*3.4+(nz(seed+2,3,40,1.3,.4,3.)-.5)*5); fine=nz(seed+3,60,480,.4,1.,16.)
    kn=np.zeros((R,R))
    for _ in range(int(n*1.6)):
        i=r.randint(n); cx=e[i]+(e[i+1]-e[i])*(.25+.5*r.rand()); cy=r.rand(); d=np.hypot((xx-cx)*1.,((yy-cy+.5)%1-.5)*.62)/.016; kn=np.maximum(kn,np.exp(-d*d)*(k==i)); 
    ed=np.minimum(u,1-u)*wd*n; gap=ss(.015,.055,ed+(fine-.5)*.02); joint=np.ones((R,R)); jd=np.abs(phase-.5); joint=ss(.0012,.0035,jd)
    base=np.array(cols)[(r.rand(n)*len(cols)).astype(int)][k]*(.75+.5*r.rand(n)[k])[...,None]; col=base*(.62+.42*rings+.36*(fine-.3))[...,None]; col=mix(col,c(58,38,24),kn*.75); g=fb(seed+5,3); col=mix(col,np.array(weather)*(.6+.9*fine)[...,None],ss(.35,.7,g)*.72); split=ss(.80,.90,nz(seed+6,24,160,.9,1.,22.)); 
    h=gap*joint*(.70+.10*rings+.16*(fine-.5)+(r.rand(n)[k]-.5)*.16+ss(0,.25,ed)*.08)-split*.22-kn*.05; rough=.82-.12*rings+.1*fine
    m=np.zeros((R,R))
    if nail:
        for i in range(n):
            for cy in(.03,.53):
                for q in(.22,.78):
                    py=(cy-r.rand(1)[0]*0-(0)); d=np.hypot(xx-(e[i]+(e[i+1]-e[i])*q),((yy-py+.5)%1-.5)); t=ss(.0052,.0038,d); col=mix(col,c(70,52,42),t); h=h-ss(.009,.004,d)*.06+t*.05; col=mix(col,col*.6,ss(.03,.004,np.abs(xx-(e[i]+(e[i+1]-e[i])*q)))*ss(.09,0,(yy-py)%1)*.5*(k==i)); m=np.maximum(m,t*.6)
    col=col*(.25+.75*gap*joint)[...,None]*(1-split*.5)[...,None]; out(name,col,h,rough,m,amp=amp)
def brick():
    r=np.random.RandomState(31); rows=12; n=6; wob=(nz(32,8,40)-.5)*.10; row=yy*rows+wob; ri=np.floor(row).astype(int)%rows; fy=row-np.floor(row); x=(xx*n+(ri%2)*.5+(nz(33,8,40)-.5)*.08)%n; k=np.floor(x).astype(int)%n; u=x-np.floor(x); id_=ri*n+k; dx=np.minimum(u,1-u)*2.; dy=np.minimum(fy,1-fy); ed=np.minimum(dx,dy)+(nz(34,24,140)-.5)*.10; m=ss(.055,.12,ed); g=fb(35,24,1.1); f=nz(36,140,460,.6)
    pal=np.array([c(134,80,62),c(118,68,54),c(146,96,74),c(104,64,54),c(130,90,74),c(88,60,54)]); col=pal[(r.rand(rows*n)*6).astype(int)][id_]*(.72+.5*r.rand(rows*n)[id_])[...,None]*(.68+.62*g)[...,None]*(1+(f-.5)*.4)[...,None]; mort=c(150,140,126)*(.6+.6*f)[...,None]; col=mix(mort,col,m); soot=ss(.42,.75,fb(37,2)); col=mix(col,col*.42,soot*.62); salt=ss(.64,.82,fb(38,3)); col=mix(col,c(188,180,170)*(.7+.5*f)[...,None],salt*.38); dr=drips(39,26); col=mix(col,col*.5,dr*.5)
    h=m*(.72+.14*(r.rand(rows*n)[id_]-.5)+(g-.5)*.22)+(1-m)*(.34+(f-.5)*.14)+(f-.5)*.05; out('brick',col,h,.86-.08*soot+(f-.5)*.12,amp=3.6)
def paintwood():   # painted boards, flaking to grey timber (paint left near white so it can be tinted)
    n=6; r=np.random.RandomState(41); k=np.floor(xx*n).astype(int); u=xx*n-k; ed=np.minimum(u,1-u); fine=nz(42,60,480,.4,1.,18.); g=fb(43,3); gap=ss(.012,.05,ed); peel=ss(.60,.64,fb(44,5,1.25)*.62+fine*.22+(1-ss(0,.2,ed))*.22); paint=np.ones((R,R,3))*(.80+.10*(r.rand(n)[k]-.5))[...,None]*(.86+.22*g)[...,None]; wood=c(126,108,90)*(.5+.95*fine)[...,None]; brush=nz(45,80,400,.6,1.,30.); col=mix(paint*(1+(brush-.5)*.12)[...,None],wood,peel); rim=np.clip(blur(peel,2.2)-peel,0,1)*1.4; col=mix(col,col*.55,rim); grime=drips(46,40)*.6+ss(.55,.8,fb(47,2))*.5; col=mix(col,col*np.array([.55,.5,.43]),np.clip(grime,0,1)*.6); col*=(.22+.78*gap)[...,None]
    h=gap*(.72+(brush-.5)*.05*(1-peel)-peel*(.12-.12*(fine-.5))); out('paintwood',col,h,.46+.38*peel+.16*grime+(fine-.5)*.08,amp=2.6)
def corrugated():
    n=14; w=.5+.5*np.cos(xx*n*2*np.pi); w=ss(.12,.88,w); g=fb(51,2); f=nz(52,80,460,.7); ru=ss(.60,.72,fb(53,4,1.35)*.8+drips(54,46)*.28+(nz(55,1,4)-.5)*.2); seam=ss(.006,.002,np.abs((yy*2)%1-.5)*.5); paint=np.ones((R,R,3))*(.74+.26*g)[...,None]*(1+(f-.5)*.08)[...,None]; rust=mix(c(112,56,28),c(70,38,26),f)*(.7+.7*nz(56,20,120))[...,None]; col=mix(paint,rust,ru); col=mix(col,col*np.array([.62,.48,.38]),np.clip(drips(57,60)*.75,0,1)*(1-ru)); col*=(1-.5*seam)[...,None]*(.72+.28*w)[...,None]
    h=w*.9-seam*.08+(f-.5)*.03*(1+3*ru); out('corrugated',col,h,.42+.42*ru+.12*(f-.5)+.12*g,.35*(1-ru),amp=5.2)
def rust():
    g=fb(61,3,1.4); f=nz(62,60,480,.7); p=ss(.4,.65,fb(63,6,1.2)); col=mix(c(98,50,28),c(142,84,44),g)*(.55+.9*f)[...,None]; col=mix(col,c(52,38,34)*(.6+.8*f)[...,None],p*.75); out('rust',col,.5+(g-.5)*.4+(f-.5)*.25-p*.1,.88-.25*p,.25+.35*p,amp=2.4)
def steel():   # galvanised and brushed, handled a lot
    d,d2,i=vor(np.random.RandomState(70).rand(110,2)); r=np.random.RandomState(71); sp=(.78+.30*r.rand(110))[i]; br=nz(72,60,500,.3,1.,40.); g=fb(73,2); s=np.clip(scratches(74,260,.35),0,1); col=c(172,174,176)*(sp*(.82+.25*br))[...,None]; gr=ss(.5,.75,g); col=mix(col,c(96,88,80),gr*.45); col=mix(col,c(120,70,42),ss(.78,.86,fb(75,6))*.7); out('steel',col,.5+(br-.5)*.10-s*.12+(g-.5)*.1,.34+.12*(r.rand(110)[i])+.26*gr+.10*(br-.5)-.1*s,1-.6*gr,amp=1.1)
def plastic():
    g=fb(81,3); f=nz(82,120,480,.5); s=np.clip(blur(scratches(83,700,.18),.6)*1.3,0,1); col=np.ones((R,R,3))*.80*(.80+.30*g)[...,None]; col=mix(col,np.ones(3)*.98,s*.35); d=ss(.48,.75,fb(84,2)); col=mix(col,c(110,98,82),d*.32); out('plastic',col,.5+(f-.5)*.10-s*.14+(g-.5)*.1,.42+.22*d+.18*s+(f-.5)*.12,amp=1.3)
def rope():   # three-strand rope: u around, v along
    t=(xx*1+yy*4)%1*3; k=np.floor(t); u=t-k; w=np.sin(np.pi*u)**.6; fb2=.5+.5*np.sin((u*9+yy*150)*2*np.pi+(nz(91,20,200)-.5)*7); f=nz(92,100,500,.4); col=mix(c(116,92,62),c(188,162,120),w*.6+fb2*.4)*(.7+.6*f)[...,None]; col*=(.3+.7*w)[...,None]; out('rope',col,w*.8+fb2*.14,.92-.05*f,amp=4.)
def canvas():
    a=.5+.5*np.sin(xx*150*2*np.pi); b=.5+.5*np.sin(yy*150*2*np.pi); ch=(np.floor(xx*150)+np.floor(yy*150))%2; w=np.where(ch>0,a,b); g=fb(101,2); f=nz(102,60,400,.8); fold=np.abs(warp(nz(103,3,12,1.8),104,60)-.5); fo=ss(.03,.0,fold); col=np.ones((R,R,3))*.72*(.72+.45*g)[...,None]*(.80+.28*w)[...,None]*(1+(f-.5)*.2)[...,None]; col=mix(col,c(120,104,82),ss(.55,.8,fb(105,3))*.35); out('canvas',col,.5+(w-.5)*.16+(g-.5)*.8-fo*.10,.86,amp=2.6)
def ice():
    r=np.random.RandomState(111); d,d2,i=vor(r.rand(1500,2)); e=d2-d; t=r.rand(1500)[i]; nx=(r.rand(1500)-.5)[i]; h=ss(0,.016,e)*(.5+.4*t)+nx*(d*18); col=mix(c(150,176,192),c(236,244,248),t*.6+ss(0,.02,e)*.4); col*=(.62+.38*ss(0,.012,e))[...,None]; out('ice',col,h,.12+.35*r.rand(1500)[i],amp=4.5)
def rubber():
    f=nz(121,60,460,.7); g=fb(122,3); s=np.clip(blur(scratches(123,240,.12),.8),0,1); col=c(38,37,37)*(.7+.6*g)[...,None]; col=mix(col,c(112,102,90),ss(.5,.85,fb(124,2))*.35); out('rubber',col,.5+(f-.5)*.2-s*.1,.80-.12*g+(f-.5)*.1,amp=1.5)
def net():   # diamond mesh with knots; occlusion channel holds the holes
    n=10; a=(xx+yy)*n; b=(xx-yy)*n; w1=(nz(131,4,16)-.5)*.16; da=np.abs((a+w1+.5)%1-.5); db=np.abs((b-w1+.5)%1-.5); th=.062; l=np.minimum(da,db); kn=np.hypot(da,db); m=np.maximum(ss(th+.02,th-.02,l),ss(.17,.12,kn)); f=nz(132,100,500,.4); col=c(40,92,92)*(.6+.9*f)[...,None]; col=mix(col,c(120,140,120),ss(.6,.8,fb(133,3))*.5); out('net',col,np.clip(1-l/th*.5,0,1)*.6+ss(.17,.05,kn)*.4,.85,amp=3.,alpha=m)
def slate():
    r=np.random.RandomState(141); rows=9; n=7; row=yy*rows; ri=np.floor(row).astype(int); fy=row-ri; x=(xx*n+(ri%2)*.5+r.rand(rows)[ri]*.15)%n; k=np.floor(x).astype(int)%n; u=x-np.floor(x); id_=ri*n+k; g=fb(142,8,1.3); f=nz(143,80,460,.7,1.,3.); chip=(nz(144,20,90)-.5)*.10; low=ss(.985,.94,fy+chip); side=ss(.012,.045,np.minimum(u,1-u)+chip*.2); tone=r.rand(rows*n)[id_]; col=mix(c(70,72,78),c(104,102,104),tone)*(.62+.7*g)[...,None]*(1+(f-.5)*.3)[...,None]; col=mix(col,c(126,122,70)*(.7+.6*f)[...,None],ss(.72,.84,fb(145,6))*.45); h=(.45+.45*fy+.10*tone)*low*side+(f-.5)*.06; col*=(.25+.75*low*side)[...,None]; out('slate',col,h,.68+(f-.5)*.2,amp=4.)
def plaster():
    g=fb(151,2,1.6); f=nz(152,40,420,1.); cr=np.abs(warp(nz(153,3,26,1.5),154,90)-.5); crack=ss(.007,.001,cr)*ss(.48,.6,fb(155,2)); fall=ss(.70,.73,fb(156,3,1.4)); col=np.ones((R,R,3))*c(226,214,196)*(.72+.36*g)[...,None]*(1+(f-.5)*.12)[...,None]; dr=drips(157,44); col=mix(col,c(128,116,98),np.clip(dr*.6+ss(.55,.8,fb(158,2))*.4,0,1)*.6); col=mix(col,c(132,104,82)*(.6+.8*f)[...,None],fall); col*=(1-crack*.6)[...,None]; out('plaster',col,.6+(f-.5)*.18+(g-.5)*.12-crack*.3-fall*.25,.88,amp=2.4)
def carpaint():   # enamel on steel: chips at random, fine scratches, dirt
    g=fb(161,2); f=nz(162,120,480,.5); s=np.clip(scratches(163,420,.22),0,1); chip=ss(.80,.815,fb(164,7,1.15)); col=np.ones((R,R,3))*.82*(.90+.14*g)[...,None]; col=mix(col,np.ones(3)*.55,s*.35); col=mix(col,mix(c(66,42,34),c(128,72,40),f),chip); rim=np.clip(blur(chip,3.)-chip,0,1); col=mix(col,c(150,96,60),rim*.8); d=ss(.52,.8,fb(165,2)); col=mix(col,c(92,80,66),d*.38); out('enamel',col,.6-chip*.22-s*.05+(g-.5)*.05+(f-.5)*.02,.20+.62*chip+.34*d+.2*s+(f-.5)*.05,chip*.4,amp=1.5)
def gravel():
    r=np.random.RandomState(171); h=np.zeros((R,R)); col=np.ones((R,R,3))*c(88,76,62)*(.6+.8*nz(172,60,480,.7))[...,None]; h=(fb(173,3)-.5)*.3+.15
    for n,s in((420,1.),(1500,.55)):
        d,d2,i=vor(r.rand(n,2)); rad=.5/np.sqrt(n); on=(r.rand(n)<.66)[i]; dd=d/rad*(1+.35*(nz(174+n,30,120)-.5)); b=np.sqrt(np.clip(1-(dd/.92)**2,0,1))*on; t=r.rand(n)[i]; pc=mix(c(112,104,96),c(168,154,136),t)*(.75+.5*nz(175,80,400,.6))[...,None]; top=b*.5*s+.22; k=(top>h)&(b>.05); h=np.where(k,top,h); col=np.where(k[...,None],pc*(.45+.55*b)[...,None],col)
    out('gravel',col,h,.88-.1*(h>.4),amp=5.)
def decals():   # painted signs and safety stripes on worn steel, a 4 by 4 sheet
    im=np.ones((R,R,3),np.float32)*.85; q=R//4; blk=np.array([.03,.03,.035]); yel=c(232,176,30)[::1]; 
    def cell(i,j): return slice(j*q,(j+1)*q),slice(i*q,(i+1)*q)
    st=((xx+yy)*16)%1<.5; s=cell(0,0); im[s]=np.where(st[s][...,None],blk,yel); s=cell(1,0); im[s]=np.where((((xx-yy)*16)%1<.5)[s][...,None],c(190,34,26),np.array([.86,.86,.84]))
    def txt(i,j,t,fg,bg,sc=2.,th=5):
        a=np.zeros((q,q),np.uint8); cv2.rectangle(a,(10,10),(q-11,q-11),255,5,cv2.LINE_AA); L=t.split('/')
        for n,l in enumerate(L): (w,h),_=cv2.getTextSize(l,cv2.FONT_HERSHEY_DUPLEX,sc,th); cv2.putText(a,l,((q-w)//2,int(q*(n+1)/(len(L)+1)+h/2)),cv2.FONT_HERSHEY_DUPLEX,sc,255,th,cv2.LINE_AA)
        a=a.astype(np.float32)/255; a=np.array(bg,np.float32)*(1-a[...,None])+np.array(fg,np.float32)*a[...,None]
        im[cell(i,j)]=a
    W=[.88,.87,.84]; txt(2,0,'QUAY/9',W,c(24,58,96)); txt(3,0,'ICE/HOUSE',W,c(30,84,92),1.7); txt(0,1,'MIND/THE/CARTS',blk,yel,1.5,4); txt(1,1,'14',W,c(140,34,28),4.5,12); txt(2,1,'07',blk,W,4.5,12); txt(3,1,'NETS',W,c(38,66,52),2.); txt(0,2,'LOT/312',blk,c(214,206,188),1.9); txt(1,2,'NO/SWIM',c(170,30,24),W,1.9); txt(2,2,'SALT',W,c(92,52,36),2.2); txt(3,2,'FRESH/TODAY',W,c(28,70,110),1.3,4); txt(0,3,'BERTH/3',W,c(54,58,62),1.7); txt(1,3,'21',W,c(28,82,64),4.5,12); txt(2,3,'EST/1887',c(210,176,110),c(34,38,40),1.7); im[cell(3,3)]=np.array(yel)
    f=nz(181,60,460,.7); g=fb(182,3); w=ss(.66,.72,fb(183,10,1.1)); col=im*(.78+.30*g)[...,None]; col=mix(col,mix(c(84,46,30),c(126,82,54),f),w); col=mix(col,col*.55,drips(184,40)*.45); out('decals',col,.55-w*.15+(f-.5)*.06,.38+.45*w+.2*g,w*.3,amp=1.4)
J={'setts':setts,'concrete':concrete,'planks':lambda:planks('planks',[c(132,116,98),c(118,104,90),c(146,128,106)],7,200,c(128,126,122)),'brick':brick,'paintwood':paintwood,'corrugated':corrugated,'rust':rust,'steel':steel,'plastic':plastic,'rope':rope,'canvas':canvas,'ice':ice,'rubber':rubber,'net':net,'slate':slate,'plaster':plaster,'pine':lambda:planks('pine',[c(188,150,104),c(172,132,88),c(200,166,118)],5,230,c(140,116,88),2.2),'enamel':carpaint,'gravel':gravel,'decals':decals}
def go(n): J[n](); return n
if __name__=='__main__':
    L=sys.argv[1:] or list(J)
    with ProcessPoolExecutor(4) as p: print(list(p.map(go,L)))
