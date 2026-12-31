# The hand-painted look: brush-filtered surfaces, simple coats, leaves, and one long painted sky with far hills. Writes public/paint.
import sys, numpy as np, cv2
from concurrent.futures import ProcessPoolExecutor
O='public/paint/'; rng=np.random.RandomState
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def mix(a,b,t): return a+(b-a)*(t[...,None] if np.ndim(t)==2 and np.ndim(a+b)!=2 else t)
def C(h): return np.array([(h>>16)&255,(h>>8)&255,h&255],np.float32)/255
def noise(seed,h,w,ny,nx,oct=4,g=.55):   # smooth noise that repeats at the edges
    r=rng(seed); s=np.zeros((h,w),np.float32); a=1;t=0
    for o in range(oct):
        y,x=max(2,int(ny*2**o)),max(2,int(nx*2**o)); n=r.rand(y,x).astype(np.float32); p=np.pad(n,2,mode='wrap'); m=np.float32([[w/x,0,-2*w/x+w/x/2-.5],[0,h/y,-2*h/y+h/y/2-.5]]); s+=a*cv2.warpAffine(p,m,(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); t+=a; a*=g
    return s/t
def kuw(im,r,wrap=True,q=8):   # each pixel takes the calmest of eight wedges around it, which leaves flat dabs with firm edges
    n=2*r+1; yy,xx=np.mgrid[-r:r+1,-r:r+1].astype(np.float32); d=np.hypot(xx,yy); a=np.arctan2(yy,xx); W=0; S=0; B=cv2.BORDER_WRAP if wrap else cv2.BORDER_REFLECT
    if wrap: im=np.pad(im,((n,n),(n,n),(0,0)),mode='wrap')
    for k in range(8):
        da=np.abs((a-k*np.pi/4+np.pi)%(2*np.pi)-np.pi); w=np.exp(-d*d/(2*(r*.5)**2))*np.clip(1.25-da/(np.pi/8)*.75,0,1)*(d<=r+.5); w[r,r]=.02; w/=w.sum(); m=cv2.filter2D(im,-1,w,borderType=cv2.BORDER_REFLECT); v=np.maximum(cv2.filter2D(im*im,-1,w,borderType=cv2.BORDER_REFLECT)-m*m,0).sum(-1); g=1/(1+(np.sqrt(v)*60)**q); W=W+g; S=S+m*g[...,None]
    o=S/W[...,None]; return o[n:-n,n:-n] if wrap else o
def save(n,rgb,q=88): cv2.imwrite(O+n+'.webp',(np.clip(rgb,0,1)*255+.5).astype(np.uint8)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,q])
def strokes(seed,h,w,n,L,W,ang=0,spread=.5):   # a field of soft brush marks, -1 to 1
    r=rng(seed); f=np.zeros((h,w),np.float32)
    for i in range(n):
        x,y=r.rand()*w,r.rand()*h; a=ang+(r.rand()-.5)*spread; l=L*(.5+r.rand()); v=r.rand()*2-1
        for ox in (-w,0,w):
            for oy in (-h,0,h):
                if -l<x+ox<w+l and -l<y+oy<h+l: cv2.line(f,(int(x+ox-np.cos(a)*l/2),int(y+oy-np.sin(a)*l/2)),(int(x+ox+np.cos(a)*l/2),int(y+oy+np.sin(a)*l/2)),float(v),max(1,int(W*(.5+r.rand()))),cv2.LINE_AA)
    k=np.pad(f,8,mode='wrap'); return cv2.GaussianBlur(k,(0,0),1.6)[8:-8,8:-8]
# layer: average colour, contrast kept, radius of the dabs, saturation, brush marks (count, length, width, angle)
T={'setts':(0xd8ccb2,.62,6,.9,(500,34,9,0)),'concrete':(0xe6dcc4,.5,8,.8,(300,70,14,.1)),'planks':(0xd6b083,.72,5,1.0,(420,120,6,1.571)),'brick':(0xd99c7c,.62,5,.95,(500,30,8,0)),'paintwood':(0xf6f3ea,.36,7,.5,(260,120,12,1.571)),'corrugated':(0xeeeee4,.45,6,.5,(200,90,8,1.571)),
 'rust':(0xb58666,.5,7,1.,(300,40,10,.6)),'steel':(0xd2d9da,.6,7,.6,(200,60,8,.3)),'plastic':(0xf6f3ec,.45,8,.4,(160,60,12,.4)),'rope':(0xdcc08c,.95,4,1.,(100,20,5,.7)),'canvas':(0xf6f0e2,.5,6,.5,(300,50,8,1.5)),'ice':(0xe4f3f7,.6,7,.8,(200,30,10,.5)),'rubber':(0x62606a,.8,6,.6,(200,40,8,.2)),
 'net':(0x7fbcae,.45,2,.9,(100,20,4,.7)),'slate':(0xcc7c5c,.85,5,.8,(500,34,7,1.571)),'plaster':(0xf6ead0,.6,9,.9,(300,70,16,.3)),'pine':(0xd9a56c,.9,5,1.05,(400,120,6,1.571)),'enamel':(0xf6f4ec,.32,8,.4,(200,70,12,.4)),'decals':(None,1.,3,1.15,(120,40,8,.2))}
def surf(n):
    if n=='gravel': return meadow()
    t,k,r,sat,(cn,cl,cw,ca)=T[n]; im=cv2.imread(f'public/tex/{n}.webp',-1)[...,:3][...,::-1].astype(np.float32)/255; h=im.shape[1]; al=cv2.resize(im[h:,:,0],(512,512),interpolation=cv2.INTER_AREA) if n=='net' else None; a=cv2.resize(im[:h],(512,512),interpolation=cv2.INTER_AREA)
    if t is not None:
        l=a.mean(-1,keepdims=True); a=l+(a-l)*sat; m=a.mean((0,1)); big=cv2.GaussianBlur(np.pad(a,((128,128),(128,128),(0,0)),mode='wrap'),(0,0),60)[128:-128,128:-128]; a=a*(m/np.maximum(big,.03))**.7; a=C(t)*(1+(a/np.maximum(a.mean((0,1)),.02)-1)*k*np.array([.92,.96,1.0]))
    else: a=np.clip((a-.5)*1.05+.56,0,1); l=a.mean(-1,keepdims=True); a=l+(a-l)*sat
    a=np.clip(a,.02,1.); a=kuw(a.astype(np.float32),r); s=strokes(hash(n)%999 if False else sum(map(ord,n)),512,512,cn,cl,cw,ca); g=noise(sum(map(ord,n)),512,512,3,3)
    a=a*(1+s[...,None]*np.array([.055,.045,.03]))*(1+(g[...,None]-.5)*np.array([.10,.14,.24])); a=np.clip(a,0,1)
    if al is not None: a=np.vstack([a,np.repeat(al[...,None],3,-1)])
    save(n,a,84); return n
def meadow():   # short grass with clover and small flowers, for all open ground
    r=rng(5); g=noise(6,512,512,3,3); a=mix(C(0x5d9440),C(0x9cc35a),ss(.3,.7,g)); a=mix(a,C(0x79aa46),ss(.5,.62,noise(7,512,512,7,7))*.7)
    pal=[C(h) for h in (0x4c8539,0x6fa544,0x8dbb50,0xb4d068,0x3f7737)]
    for i in range(5200):
        x,y=r.randint(512),r.randint(512); l=8+r.rand()*13; an=-1.57+(r.rand()-.5)*1.5; c=pal[r.randint(5)]*(.9+.2*r.rand())
        for ox in(-512,0,512):
            for oy in(-512,0,512):
                if -20<x+ox<532 and -20<y+oy<532: cv2.line(a,(x+ox,y+oy),(int(x+ox+np.cos(an)*l),int(y+oy+np.sin(an)*l)),c.tolist(),1+r.randint(2),cv2.LINE_AA)
    a=kuw(a.astype(np.float32),3)
    for i in range(46):
        x,y=r.randint(12,500,2); c=[C(0xfffdf2),C(0xfff3b8),C(0xf7c9d6)][r.randint(3)]
        for k in range(5): b=k*1.257+r.rand(); cv2.circle(a,(int(x+np.cos(b)*3.6),int(y+np.sin(b)*3.6)),3,c.tolist(),-1,cv2.LINE_AA)
        cv2.circle(a,(x,y),2,C(0xf0b83a).tolist(),-1,cv2.LINE_AA)
    save('gravel',a,86); return 'gravel'
def leaves():   # four cards: leaf clump, grass, wild flowers, ivy. Upper half is shade (red), kind (green); lower half the cut-out
    N=1024; q=N//2; sh=np.full((N,N,3),.5,np.float32); al=np.zeros((N,N),np.float32); r=rng(9)
    def leaf(cx,cy,l,w,a,v,k): 
        t=np.linspace(0,1,9); u=np.concatenate([np.stack([t*l,np.sin(t*np.pi)**.8*w],1),np.stack([t[::-1]*l,-np.sin(t[::-1]*np.pi)**.8*w],1)]); R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]); p=((u@R+[cx,cy])*16).astype(np.int32); cv2.fillPoly(sh,[p],(v,k,0),cv2.LINE_AA,4); cv2.fillPoly(al,[p],1.,cv2.LINE_AA,4)
    for i in np.argsort(-r.rand(560)):   # clump, dark at the back and light on top
        a=r.rand()*6.283; d=np.sqrt(r.rand())*.40*q; x,y=q/2+np.cos(a)*d,q/2+np.sin(a)*d; t=1-(y/q); leaf(x,y,24+r.rand()*22,8+r.rand()*6,r.rand()*6.283,np.clip(.25+.5*t+.35*(r.rand()-.5),0,1),0)
    for i in range(80):
        x=q+q*(.14+.72*r.rand()); h=q*(.45+.5*r.rand())*(1-abs((x-q)/q-.5)*.9); b=(x-q*1.5)*.35+(r.rand()-.5)*70; w=5+r.rand()*5; t=np.linspace(0,1,10); cx=x+b*t*t; cy=q-2-h*t; ww=w*(1-t)**.7; p=np.concatenate([np.stack([cx-ww,cy],1),np.stack([cx+ww,cy],1)[::-1]]); v=.3+.6*r.rand(); cv2.fillPoly(sh,[(p*16).astype(np.int32)],(v,0,0),cv2.LINE_AA,4); cv2.fillPoly(al,[(p*16).astype(np.int32)],1.,cv2.LINE_AA,4)
    for i in range(26):
        x=q*(.15+.7*r.rand()); y0=N-2; h=q*(.4+.48*r.rand()); tx=x+(x-q/2)*.3; ty=y0-h; v=.3+.4*r.rand(); cv2.line(sh,(int(x),y0),(int(tx),int(ty)),(v,0,0),5,cv2.LINE_AA); cv2.line(al,(int(x),y0),(int(tx),int(ty)),1.,5,cv2.LINE_AA); leaf(x+(tx-x)*.4,y0-h*.4,34,8,-.6 if r.rand()<.5 else 3.7,v+.1,0)
        if i>5:
            for k in range(6): a=k*1.047+r.rand()*.4; c=(int(tx+np.cos(a)*15),int(ty+np.sin(a)*13)); cv2.circle(sh,c,12,(.75+.25*r.rand(),1,0),-1,cv2.LINE_AA); cv2.circle(al,c,12,1.,-1,cv2.LINE_AA)
            cv2.circle(sh,(int(tx),int(ty)),8,(1,.5,0),-1,cv2.LINE_AA)
    for i in np.argsort(r.rand(300)):
        x=q+q*(.08+.84*r.rand()); y=q+q*(.06+.88*r.rand()); 
        if noise_iv[int(y-q)%q,int(x-q)%q]<.44: continue
        s=16+r.rand()*12; v=np.clip(.35+.5*r.rand(),0,1)
        for a in(-2.6,-1.57,-.54): leaf(x,y,s,s*.42,a+1.57*2+(r.rand()-.5)*.5,v,0)
    k=cv2.dilate(al,np.ones((9,9))); bl=cv2.GaussianBlur(sh*al[...,None],(0,0),6)/np.maximum(cv2.GaussianBlur(al,(0,0),6),.02)[...,None]; sh=np.where(al[...,None]>.5,sh,bl); im=np.vstack([sh,np.repeat(al[...,None],3,-1)]); im=cv2.resize(im,(512,1024),interpolation=cv2.INTER_AREA); save('leaves',im,90); return 'leaves'
noise_iv=noise(11,512,512,4,4)
def coat(id):   # the cat's markings, simplified to a few flat washes
    a=cv2.imread(f'public/cats/{id}.webp',-1).astype(np.float32)/255; al=a[...,3:]; a=cv2.resize(a[...,:3][...,::-1],(1024,1024),interpolation=cv2.INTER_AREA); al=cv2.resize(al,(1024,1024),interpolation=cv2.INTER_AREA); a=kuw(a,9,False); a=kuw(a,7,False); im=np.dstack([a[...,::-1],al]); cv2.imwrite(O+id+'.png',(np.clip(im,0,1)*255+.5).astype(np.uint8)); cv2.imwrite(O+id+'.webp',(np.clip(im,0,1)*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,90]); return id
def sky():
    W,H=4096,1024; r=rng(21); D=W/180.; y=np.arange(H)[:,None]; e=(H-1-y)/D   # degrees above the horizon
    g=np.zeros((H,W,3),np.float32); st=[(0,0xd9efe9),(4,0xb5e0ec),(12,0x7cc4e8),(24,0x4a9fdc),(46,0x2f7cc6)]
    for (a,c0),(b,c1) in zip(st,st[1:]): m=(e>=a)&(e<=b+.01); t=(e-a)/(b-a); g=np.where(m[...,None],C(c0)+(C(c1)-C(c0))*t[...,None],g)
    g=np.broadcast_to(g,(H,W,3)).copy()*(1+(noise(22,H,W,6,14)-.5)*.05)[...,None]
    YY,XX=np.mgrid[0:H,0:W].astype(np.float32); B=lambda m,k:cv2.GaussianBlur(m,(0,0),k)
    def cloud(cx,base,w,h,seed,far=0.):   # heaps of round puffs as a height map, then lit from the upper right like a solid thing
        q=rng(seed); n=int(q.randint(3,6)); hs=[(q.rand()*2-1)*.7 for _ in range(n)]; hh=[.40+.5*q.rand() for _ in range(n)]; hh[0]=1; hs[0]*=.35; sg=[.13+.12*q.rand() for _ in range(n)]
        env=lambda u:max(max(a*np.exp(-np.abs((u-c)/s*.72)**2.6) for c,a,s in zip(hs,hh,sg)),.24*max(0,1-u*u))
        M=60; cw,ch=int(w)+2*M,int(h*1.25)+2*M; Z=np.zeros((ch,cw),np.float32); by=ch-M; ys,xs=np.mgrid[0:ch,0:cw].astype(np.float32)
        def dab(x,y,R,z):
            x0,x1,y0,y1=max(0,int(x-R)),min(cw,int(x+R+2)),max(0,int(y-R)),min(ch,int(y+R+2)); 
            if x1<=x0 or y1<=y0: return
            X,Y=xs[y0:y1,x0:x1]-x,ys[y0:y1,x0:x1]-y; d2=R*R-X*X-Y*Y; k=np.where(d2>0,z+np.sqrt(np.maximum(d2,0)),0); Z[y0:y1,x0:x1]=np.maximum(Z[y0:y1,x0:x1],k)
        for i in range(int(70+w*.10)): u=(q.rand()*2-1)*.96; E=env(u)*h; t=q.rand()**.8; dab(M+(u+1)*w/2,by-t*E*.86,h*(.10+.10*q.rand())*(.55+.6*env(u)),(1-t)*h*.30*q.rand()+2)   # the big forms
        for i in range(int(260+w*.7)): u=(q.rand()*2-1)*.98; E=env(u)*h; t=1-.5*q.rand()**2 if q.rand()<.6 else q.rand(); dab(M+(u+1)*w/2,by-t*E*.97,h*(.025+.055*q.rand()*q.rand())+3,(1-t)*h*.26*q.rand()+h*.03)
        a=(Z>0).astype(np.float32); S=B(Z,max(1.2,h*.006)); S2=B(Z,h*.035); gy,gx=np.gradient(S*.55+S2*.75); nz=1/np.sqrt(gx*gx+gy*gy+1); l=(-gx*.50+gy*.62+.62)*nz; ao=(S-B(Z,h*.05))/(h*.055); v=np.clip((by-ys)/h,0,1); k=l*.9+ao*.22+.20*v+.06*(noise(seed,ch,cw,5,7)-.5)
        top=mix(C(0xfffdf3),C(0xeaf4f3),far); wm=mix(C(0xf6eede),C(0xdfedf0),far); mid=mix(C(0xc3d9eb),C(0xc2dfea),far); low=mix(C(0x8fb4d6),C(0xa6d0e4),far)
        c=mix(mix(mix(low,mid,ss(.12,.34,k)),wm,ss(.40,.50,k)),top,ss(.56,.68,k)); al=np.clip(B(a,1.)*1.4-.2,0,1)*ss(-.02,.10,v-.0+.05*(noise(seed+7,ch,cw,3,9)-.5))
        x0=int(cx-w/2-M); y0=int(base-by); Y0,Y1=max(0,y0),min(H,y0+ch); ix=(np.arange(cw)+x0)%W; sl=slice(Y0-y0,Y1-y0); s=g[Y0:Y1][:,ix]; g[Y0:Y1,ix]=s+(c[sl]-s)*al[sl][...,None]
    hz=H-1
    for i in range(16): cloud(r.rand()*W,hz-D*(1.2+1.6*r.rand()),260+r.rand()*340,50+r.rand()*70,100+i,.8)
    for cx,b,w,h,s in((2330,1.6,1100,520,31),(1250,1.6,900,360,32),(3380,1.4,1000,420,33),(250,1.6,860,320,34),(1790,1.4,520,190,35),(2930,1.3,560,220,36)): cloud(cx,hz-D*b,w,h,s,.12)
    for i in range(7): cloud((i+.5+.5*r.rand())*W/7,hz-D*(23+9*r.rand()),200+r.rand()*300,60+r.rand()*50,200+i,.2)
    for i in range(14):   # wind-drawn wisps
        x,yy=r.rand()*W,hz-D*(20+22*r.rand()); L=200+r.rand()*500; t=np.linspace(0,1,40); m=np.zeros((H,W),np.uint8); pts=np.stack([x+t*L-L/2,yy-t*26+5*np.sin(t*7)],1); lay=np.zeros((160,int(L)+80),np.float32); p=pts-[x-L/2-40,yy-90]; cv2.polylines(lay,[(p*8).astype(np.int32)],False,1.,int(6+r.rand()*14),cv2.LINE_AA,3); lay=cv2.GaussianBlur(lay,(0,0),sigmaX=30,sigmaY=5)*.42; yy0=int(yy-90); xx0=int(x-L/2-40); ys=slice(max(0,yy0),min(H,yy0+160)); lay=lay[ys.start-yy0:ys.stop-yy0]; ix=(np.arange(lay.shape[1])+xx0)%W; g[ys.start:ys.stop,ix]+= (C(0xf6fbfa)-g[ys.start:ys.stop,ix])*lay[...,None]
    g=np.concatenate([g[:,-64:],g,g[:,:64]],1); g=kuw(g.astype(np.float32),5,False)[:,64:-64]
    # land: ridges from far to near, on the left and ahead. Sea is on the right.
    az=(np.arange(W)/D)-90; win=lambda a,b,f=8:ss(a-f,a,az)*(1-ss(b,b+f,az))
    def ridge(seed,h,a,b,cols,tree,f=8):
        q=rng(seed); n=noise(seed,2,W,2,6,5,.5)[0]; top=h*D*(.45+1.05*n)*win(a,b,f); 
        if tree: top=top+win(a,b,f)*D*(.16*np.abs(noise(seed+1,2,W,2,170,2)[0]-.5)*2+.10*noise(seed+2,2,W,2,420,1)[0])*tree
        yt=hz-top; m=np.clip(YY-yt[None],0,1)*(top[None]>1.2); d=np.clip((YY-yt[None])/np.maximum(top[None],1),0,1); c=mix(cols[0],cols[1],ss(0.,.9,d)); s=noise(seed+3,H,W,60,90,3); c=mix(c,cols[2],ss(.50,.62,s)*.6); c=mix(c,cols[3],ss(.60,.70,noise(seed+4,H,W,70,60,2))*.5); g[:]=g+(c-g)*m[...,None]; return yt
    ridge(50,5.4,-72,30,[C(0x9cc6d6),C(0xaed5d8),C(0x8fbccf),C(0xb4d9da)],0,16); ridge(55,4.0,-90,16,[C(0x7eb29c),C(0x98c7a6),C(0x6da38f),C(0xacd2a8)],.8,14); y3=ridge(60,2.6,-90,4,[C(0x5f9a5a),C(0x8cbb66),C(0x4a8450),C(0xb2d078)],1.6,10); ridge(66,1.1,20,64,[C(0x8dbcab),C(0xa3ccb4),C(0x7eae9e),C(0xb4d6b8)],.8,12)
    q=rng(70)
    for i in range(34):   # a village on the near slope
        a=-52+44*q.rand(); x=int((a+90)*D); yb=int(y3[x]+D*(.3+.9*q.rand())); w=int(9+q.rand()*9); h=int(8+q.rand()*7); 
        if yb>hz-6: continue
        cv2.rectangle(g,(x,yb-h),(x+w,yb),C([0xfbf3df,0xf4e6c8,0xf7ead8][q.randint(3)]).tolist(),-1,cv2.LINE_AA); cv2.rectangle(g,(x+w*2//3,yb-h),(x+w,yb),C(0xc9cdd2).tolist(),-1,cv2.LINE_AA); cv2.fillPoly(g,[np.array([[x-2,yb-h],[x+w//2,yb-h-7],[x+w+2,yb-h]])],C([0xc8593f,0xd4704c,0x5f86a0][q.randint(3)]).tolist(),cv2.LINE_AA); cv2.rectangle(g,(x+3,yb-h+3),(x+5,yb-h+6),C(0x5a7f92).tolist(),-1)
    g[:]=g+(C(0xdcefe6)-g)*(ss(.9,-.1,e+0*XX[:1])*.45)[...,None] if False else g+(C(0xdcefe6)-g)*np.broadcast_to(ss(1.0,0.,e)*.4,(H,W))[...,None]
    save('sky',g,86); save('sky-s',cv2.resize(g,(2048,512),interpolation=cv2.INTER_AREA),86); return 'sky'
if __name__=='__main__':
    J=[(surf,n) for n in list(T)+['gravel']]+[(coat,i) for i in('bowser','reggie','freya')]+[(leaves,),(sky,)]; w=sys.argv[1:]
    if w: J=[j for j in J if (j[1] if len(j)>1 else j[0].__name__) in w]
    with ProcessPoolExecutor(4) as p: print([f.result() for f in [p.submit(*j) for j in J]])
