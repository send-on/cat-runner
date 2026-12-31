"""Paints each cat's coat onto its unwrapped skin: markings from the photos, combed hair streaks, skin on nose, lids and ears."""
import numpy as np, numba as nb
from sculpt import HEAD_C

@nb.njit(fastmath=True)
def h3(i,j,k):
    n=(i*73856093)^(j*19349663)^(k*83492791); n=(n^(n>>13))*1274126177; n=n^(n>>16); return (n&0xffffff)/16777215.
@nb.njit(fastmath=True)
def vn(x,y,z):
    i,j,k=int(np.floor(x)),int(np.floor(y)),int(np.floor(z)); u,v,w=x-i,y-j,z-k; u,v,w=u*u*(3-2*u),v*v*(3-2*v),w*w*(3-2*w)
    a=h3(i,j,k)*(1-u)+h3(i+1,j,k)*u; b=h3(i,j+1,k)*(1-u)+h3(i+1,j+1,k)*u; c=h3(i,j,k+1)*(1-u)+h3(i+1,j,k+1)*u; d=h3(i,j+1,k+1)*(1-u)+h3(i+1,j+1,k+1)*u
    return (a*(1-v)+b*v)*(1-w)+(c*(1-v)+d*v)*w
@nb.njit(parallel=True,fastmath=True)
def noise(P,f,o):
    r=np.empty(len(P),np.float32)
    for i in nb.prange(len(P)): r[i]=vn(P[i,0]*f+o,P[i,1]*f+o*1.7,P[i,2]*f+o*2.3)
    return r
@nb.njit(parallel=True,fastmath=True)
def streaks(P,C,f,L,n,o):
    """noise smeared along the way the hair lies"""
    r=np.empty(len(P),np.float32)
    for i in nb.prange(len(P)):
        s=0.
        for k in range(n):
            t=(k/(n-1)-.5)*L[i]; s+=vn((P[i,0]+C[i,0]*t)*f+o,(P[i,1]+C[i,1]*t)*f+o,(P[i,2]+C[i,2]*t)*f+o)
        r[i]=s/n
    return r
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def srgb(*c): c=np.array(c)/255.; return c**2.2
def mix(a,b,t): return a+(np.asarray(b)-a)*t[:,None]

def opening(P,E):
    d=np.stack([np.abs(P[:,0])-E[0],P[:,1]-E[1],P[:,2]-E[2]],1); r=np.linalg.norm(d,axis=1)+1e-9
    u=d@E[3:6]/r; v=d@E[6:9]/r; w=d@E[9:12]/r; ct,st=E[13],E[14]; u,v=u*ct+v*st,-u*st+v*ct; R=E[12]
    up=np.hypot(u-.01,v+.36*R)-1.03*R; lo=np.hypot(u+.01,v-.34*R)-1.02*R
    return np.where((w>.15)&(r<.022),np.maximum(up,lo),9.),u,v

def paint(name,P,N,C,L,E,b,ein):
    h=b['head']; X=P[:,0]/h*100; Y=(P[:,1]-.300)/h*100; Z=(P[:,2]-.203)/h*100; a=np.abs(X); mz=4.0*b['muz']
    x,y,z=P.T; hd=np.sqrt(X**2+Y**2+(Z*.85)**2); head=ss(.150,.185,z+(y-.29)*.5)*ss(.235,.262,y); ear=ss(2.6,3.6,Y+a*.18-.25)*head*ss(3.0,1.5,Z)
    n1=noise(P,28,3.1); n2=noise(P,75,9.7); n3=noise(P,210,4.4); w=(n1-.5)*.030+(n2-.5)*.010   # wobble in metres
    wc=w*100
    S=streaks(P,C,1500,np.clip(L*1.4,.0025,.020),11,2.2); S=(S-.5)*2.6; S2=streaks(P,C,520,np.clip(L*1.6,.004,.026),9,7.7); S2=(S2-.5)*2.4
    tail=ss(-.178,-.196,z-(y-.23)*.4); tz=-z-.185; low=ss(.150,.095,y)*(1-tail); foot=ss(.045,.020,y)
    hind=ss(-.05,-.08,z); back=ss(.190,.250,y+w*.8)*(1-head)
    o,eu,ev=opening(P,E); f=ss(.0,1.6,Z)*head
    # a stripe helper: soft-edged bands from a phase, broken up by the hair
    band=lambda ph,wd: ss(1-wd,1-wd+.35,np.sin(ph)*.5+.5+S*.10+S2*.10)
    whisk=np.zeros(len(P)); 
    for r,yy in enumerate([-1.62,-1.92,-2.22]):
        for k in range(4):
            whisk=np.maximum(whisk,ss(.085,.03,np.hypot(a-(.62+k*.26+r*.05),Y-(yy-.05*k))))
    whisk*=ss(2.6,3.2,Z)
    blazeW=.35+.30*ss(1.5,-1.2,Y)
    if name=='bowser':
        c=np.tile(srgb(212,170,122),(len(P),1)); c=mix(c,srgb(186,136,84),ss(.150,.245,y+w)*(1-head)); c=mix(c,srgb(174,122,72),ss(.225,.262,y+w*1.3)*(1-head)*.6)
        c=mix(c,srgb(222,190,152),low*.75); c=mix(c,srgb(228,204,176),ss(.165,.13,y+w)*(1-low)*(1-tail)*.8*(1-head))
        chest=ss(.095,.13,z+(.2-y)*.15+w)*ss(.05,.02,np.abs(x)+w)*(1-head); c=mix(c,srgb(232,212,188),chest*.75)
        c=mix(c,srgb(214,176,136),head); c=mix(c,srgb(196,150,106),head*ss(.4,2.2,Y+wc)*ss(-3.5,.5,Z+Y)*.75)
        # ghost of a tabby: broad faint bars on flank, foreleg and tail
        g=band((z*1.0-y*.35+w*1.2)*165,.45)*ss(.15,.2,y)*(1-head)*(1-tail)*.20; g=np.maximum(g,band((y+w*.6)*230+x*20,.42)*low*(1-foot)*.38); g=np.maximum(g,band(tz*150+n1*2,.45)*tail*.32); c=mix(c,srgb(160,104,58),g)
        m=band(a*5.2+Z*.5+(n2-.5)*1.5+.6,.42)*ss(1.3,2.0,Y)*ss(2.4,1.2,a)*ss(-1.5,.5,Z)*head; c=mix(c,srgb(168,116,72),m*.42)
        ck=np.maximum(ss(.20,.06,np.abs(Y-.10+(a-2.6)*.42+wc*.3))*ss(2.5,2.9,a)*ss(4.6,3.6,a+0*Z),ss(.22,.07,np.abs(Y+1.15+(a-2.4)*.30+wc*.3))*ss(2.1,2.6,a))*head; c=mix(c,srgb(168,112,70),ck*.50)
        pale=np.maximum(np.maximum(ss(.20,.02,np.abs(X-.34-.10*Y+wc*.9+S2*.10)),ss(.15,.02,np.abs(X-.02+.05*Y+wc*.8+S2*.10))*.6)*ss(.9,1.7,Y+S2*.2)*ss(3.4,2.1,Y+S2*.3)*.62,ss(.42,.12,np.hypot((a-.98)*1.4,(Y-.05)*.55)))*f; pale=np.maximum(pale,ss(.30,.12,np.abs(o-.16))*(o<1)*.5); c=mix(c,srgb(236,218,196),pale*.8)
        wh=ss(.25,-.25,Y+1.05+a*.55-(Z-3.0)*.35+wc*.6+S2*.15)*ss(1.0,2.4,Z)*head; br=ss(.22,-.18,a-blazeW*.95+wc*.5+S2*.2)*ss(.3,-.7,Y)*ss(1.8,2.8,Z)*head; jaw=ss(-1.9,-2.7,Y+wc*.5)*ss(-1.,.8,Z)*head
        wh=np.maximum(np.maximum(wh,br),jaw); wh=np.maximum(wh,ss(.052,.028,y+w*.8)*(1-tail)); wh=np.maximum(wh,ss(.24,.28,tz+w)*.7*tail); wh=np.maximum(wh,ss(.138,.125,y+w)*(1-low)*(1-tail)*.6*(1-head)); c=mix(c,srgb(240,231,221),wh)
        c=mix(c,srgb(206,150,112),ear*.45); nose=srgb(188,130,114); rim=srgb(110,72,60); inner=srgb(226,178,162); dark=srgb(120,70,45); root=.60
    elif name=='freya':
        c=np.tile(srgb(178,164,150),(len(P),1)); c=mix(c,srgb(122,110,102),ss(.185,.255,y+w*1.2)*(1-head)); c=mix(c,srgb(206,195,181),ss(.175,.135,y+w)*(1-head)*(1-tail))
        chest=ss(.09,.13,z+(.2-y)*.15+w)*(1-head); c=mix(c,srgb(202,190,176),chest*.75)
        # points: cooler and darker on the legs, tail and face
        c=mix(c,srgb(150,138,128),np.maximum(low*.55,tail*.85)); c=mix(c,srgb(158,146,135),head*.9)
        st=band((z*1.0-y*.30+w*1.5)*205+n1*1.4,.42)*ss(.15,.185,y+w)*(1-head)*(1-tail)*.62; st=np.maximum(st,ss(.012,.005,np.abs(x)+w*.4)*ss(.235,.25,y)*(1-head)*(1-tail)*.8)
        st=np.maximum(st,band((y+w*.5)*300+z*30,.46)*ss(.165,.13,y)*ss(.024,.034,y)*(1-tail)*.80*(1-ss(.145,.13,y)*(1-low)))
        st=np.maximum(st,band(tz*175+n1*1.5,.50)*tail*.80); st=np.maximum(st,ss(.225,.245,tz+w)*tail)
        c=mix(c,srgb(72,62,57),np.clip(st*(.66+.22*S2+.16*S),0,1))
        m=band(a*9.2+Z*.45+(n2-.5)*2.6+(n3-.5)*1.2+1.0,.55)*ss(.9,1.9,Y+S*.2)*ss(1.9,1.0,a)*ss(-2.5,.3,Z)*head
        ln=lambda y0,sl,x0,wd: ss(wd,wd*.35,np.abs(Y-y0+(a-x0)*sl+wc*.35))*ss(x0-.1,x0+.35,a)
        ck=np.maximum(np.maximum(ln(.22,.30,2.65,.20),ln(-.55,.10,2.5,.17)*.8),np.maximum(ln(-1.25,-.05,2.0,.19),ln(-1.95,-.20,1.7,.16)*.6))*head
        c=mix(c,srgb(58,49,45),np.clip(np.maximum(m*.70,ck*.50)*(1+.35*S2+.25*S),0,1)); c=mix(c,srgb(112,99,92),ss(1.05,.15,a+wc*.4)*ss(-1.7,-.9,Y)*ss(2.4,.6,Y)*f*.72); c=mix(c,srgb(126,113,104),ss(1.6,.4,np.hypot(a-2.7,(Y+.7)*1.1))*f*.5)
        pale=np.maximum(ss(.26,.10,np.abs(o-.19))*(o<1)*.62,ss(.5,.15,np.hypot((a-1.05)*1.5,(Y-.15)*.8))*f*.35); c=mix(c,srgb(206,194,180),pale*.75)
        wh=ss(.25,-.25,Y+1.45+a*.30-(Z-3.0)*.25+wc*.5+S2*.15)*ss(1.4,2.6,Z)*head; jaw=ss(-2.0,-2.8,Y+wc*.5)*ss(-1.,.8,Z)*head; c=mix(c,srgb(222,212,200),np.maximum(wh*.9,jaw))
        c=mix(c,srgb(70,58,54),whisk*.75); c=mix(c,srgb(196,184,170),foot*.45); c=mix(c,srgb(84,74,69),ear*.80); nose=srgb(62,42,40); rim=srgb(38,30,29); inner=srgb(158,132,124); dark=srgb(40,33,31); root=.50
    else:
        c=np.tile(srgb(224,208,186),(len(P),1)); c=mix(c,srgb(198,172,142),ss(.17,.25,y+w*1.4)*(1-head)*.9); c=mix(c,srgb(170,146,122),ss(.21,.265,y+w*1.6)*ss(.05,-.12,z)*(1-head)*.55); c=mix(c,srgb(168,150,134),band((z-y*.3+w*2)*95,.4)*ss(.16,.2,y)*(1-head)*(1-tail)*.28)
        c=mix(c,srgb(132,118,110),tail*ss(.0,.04,tz+w)*.88)
        bib=np.maximum(ss(.075,.125,z+(.2-y)*.18+w*1.2),0)*(1-head); c=mix(c,srgb(243,239,233),bib); c=mix(c,srgb(240,235,228),np.maximum(ss(.165,.13,y+w*1.3)*(1-tail)*(1-head),low))
        mask=srgb(146,133,128); mk=head*ss(-2.4,-1.2,Y+wc*.6+S2*.2)*ss(-4.0,-2.6,Z); c=mix(c,srgb(236,230,223),head); c=mix(c,mask,mk*.88)
        m=band(a*5.6+Z*.4+(n2-.5)*1.6,.45)*ss(.9,1.6,Y)*ss(2.6,1.2,a)*head; c=mix(c,srgb(104,92,88),m*.55); c=mix(c,srgb(92,82,80),ss(.95,.05,np.abs(o-.10)+wc*.25+S2*.08)*(o<1.4)*.55*head)
        ck=ss(.25,.07,np.abs(Y+.35+(a-2.5)*.35+wc*.4))*ss(2.4,2.9,a)*head; c=mix(c,srgb(108,96,92),ck*.5)
        v=ss(.30,-.24,a-(.16+.64*ss(2.4,-1.2,Y))+wc*.6+S2*.26)*ss(3.3,2.0,Y)*ss(.5,1.8,Z+Y*.4)*head; wh=ss(.3,-.3,Y+1.05+a*.35-(Z-2.6)*.35+wc*.6)*ss(.6,2.0,Z)*head; c=mix(c,srgb(245,241,236),np.maximum(v,wh))
        c=mix(c,srgb(88,78,76),ear*.86); nose=srgb(204,146,140); rim=srgb(86,64,62); inner=srgb(206,166,156); dark=srgb(70,58,56); root=.66
    # hair: each lock a little lighter or darker, ticked ends
    k=1+.20*S+.17*S2+(n3-.5)*.10; c=c*np.clip(k,.45,1.5)[:,None]; c=mix(c,c*np.array([1.05,.98,.90]),np.clip(S2,0,1)*.5)
    # skin: nose leather, lips, lids, the inside of the ears, toe beans
    skin=np.zeros(len(P))
    ns=ss(.10,-.05,np.hypot(a/.64,(Y+1.42+.26*ss(.22,.65,a))/.46)*.62-.50)*ss(mz+.12,mz+.42,Z+.2)*ss(-1.98,-1.86,Y+a*.12)
    c=mix(c,nose*1.0,ns); nos=np.exp(-(((a-.29)/.09)**2+((Y+1.70)/.05)**2)**1.0)*(Z>mz+.3); c=mix(c,nose*.12,np.clip(nos*1.3,0,1)); skin=np.maximum(skin,ns)
    if name=='freya': c=mix(c,srgb(34,26,26),ss(.10,.02,np.abs(ns-.45))*.7)
    ly=-2.50-.22*np.clip((a-.03)/.62,0,1)+.12*np.maximum(0,a-.85); lip=ss(.10,.02,np.abs(Y-ly))*ss(1.5,.9,a)*ss(2.0,2.6,Z); ph=ss(.055,.015,a)*(Y<-1.8)*(Y>-2.55)*(Z>mz+.2); lp=np.maximum(lip*.75,ph)*.8; c=mix(c,nose*.35 if name!='bowser' else nose*.5,lp); skin=np.maximum(skin,lp*.8)
    rm=ss(.115,.055,o); c=mix(c,rim*.75,rm); skin=np.maximum(skin,rm)
    # which side of the ear: its open face looks forward and outward
    fx=np.sign(X)*.50; inn=ein; fuzz=ss(.9,.2,np.abs(a-1.75-(Y-2.2)*.18)+S2*.2)*.75
    c=mix(c,inner*(.80+.25*n1[:,None]),inn*(1-fuzz*.55)); c=mix(c,inner*np.array([.50,.36,.36]),inn*ss(3.0,2.0,Y)*ss(3.3,2.4,a)*.6); skin=np.maximum(skin,inn*(1-fuzz*.7))
    bean=ss(-.55,-.8,N[:,1])*ss(.012,.006,y); c=mix(c,nose*.9 if name!='freya' else srgb(80,58,56),bean); skin=np.maximum(skin,bean)
    return np.clip(c,0,1),np.clip(1-skin,0,1)
