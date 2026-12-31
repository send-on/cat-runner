import * as THREE from 'three'; import { U, SKY, FOG, pass, draw, rt } from './surface.js';
// The picture, in order: scene in high dynamic range, ambient occlusion, reflections and light shafts,
// selective bloom, depth of field, then exposure, ACES, grade, vignette and grain.
const VP = `uniform highp sampler2D uDp; uniform mat4 uPInv; vec3 vp(vec2 u){ vec4 p=uPInv*vec4(vec3(u,textureLod(uDp,u,0.).r)*2.-1.,1.); return p.xyz/p.w; }`;
const u = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])), V2 = () => new THREE.Vector2(), M4 = () => new THREE.Matrix4();
const HEXD = Array.from({ length: 32 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 32), a = i * 2.39996; return [Math.cos(a) * r, Math.sin(a) * r]; });
export class Pipeline {
  constructor(r, q) {
    this.r = r; this.q = q; this.fx = { exposure: 1, flash: 0, hurt: 0, rush: 0, fade: 0, sat: 1.04, vig: 1, focus: 3.2, blur: 1, slow: 0 };
    if (q.gtao) {
      // GTAO: for each of two slices find the horizons on either side, then integrate the visible arc
      this.mAo = pass(`${VP} uniform float uScl; uniform vec2 uPx; void main(){ float z=textureLod(uDp,vUv,0.).r; if(z>=.99999){ o=vec4(1.); return; } vec3 P=vp(vUv); vec2 e=uPx; vec3 a=vp(vUv+vec2(e.x,0.))-P,b=P-vp(vUv-vec2(e.x,0.)),c=vp(vUv+vec2(0.,e.y))-P,f=P-vp(vUv-vec2(0.,e.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(f.z)?c:f)); vec3 V=normalize(-P);
        float R=.42, sr=min(R*uScl/-P.z,.16), j=ign(gl_FragCoord.xy), s=0.; const float ST=${Math.ceil(q.gtao / 2).toFixed(1)}; for(float k=0.;k<2.;k++){ float ph=(k+j)*1.5707963; vec2 d=vec2(cos(ph),sin(ph)); vec3 D=vec3(d,0.); vec3 od=D-dot(D,V)*V; vec3 ax=normalize(cross(D,V)); vec3 pn=N-ax*dot(N,ax); float pl=length(pn); float sn=sign(dot(od,pn)); float cn=clamp(dot(pn,V)/max(pl,1e-4),0.,1.); float n=sn*acos(cn);
          vec2 h=vec2(-1.); for(float i=0.;i<ST;i++){ float t=pow((i+.4+fract(j*7.+k*.5)*.6)/ST,1.6)*sr; vec2 uvo=d*t*vec2(uPx.x/uPx.y,1.); vec3 q1=vp(clamp(vUv+uvo,.001,.999))-P,q2=vp(clamp(vUv-uvo,.001,.999))-P; float l1=length(q1),l2=length(q2); h.x=max(h.x,mix(dot(q1,V)/l1,-1.,smoothstep(R*.5,R,l1))); h.y=max(h.y,mix(dot(q2,V)/l2,-1.,smoothstep(R*.5,R,l2))); }
          float h1=n+min(acos(clamp(h.x,-1.,1.))-n,1.5708), h2=n+max(-acos(clamp(h.y,-1.,1.))-n,-1.5708); s+=pl*.25*((-cos(2.*h1-n)+cn+2.*h1*sin(n))+(-cos(2.*h2-n)+cn+2.*h2*sin(n))); }
        o=vec4(pow(clamp(s*.5,0.,1.),1.35)); }`, u({ uDp: null, uPInv: M4(), uScl: 1, uPx: V2() }));
      this.mAoB = pass(`uniform highp sampler2D uDp; uniform sampler2D uC; uniform vec2 uPx,uNF; float lz(vec2 v){ float z=textureLod(uDp,v,0.).r*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); } void main(){ float l=lz(vUv),s=0.,w=0.; for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec2 q=vUv+(vec2(x,y)+.5)*uPx; float g=exp(-abs(lz(q)-l)*14./l); s+=texture(uC,q).r*g; w+=g; } o=vec4(w>1e-3?s/w:texture(uC,vUv).r); }`, u({ uC: null, uDp: null, uPx: V2(), uNF: V2() }));
    }
    if (q.ssr) this.mSsr = pass(`${VP} ${SKY} uniform sampler2D uC; uniform mat4 uP,uVI; uniform vec3 uCam; uniform float uOrigin; void main(){ vec4 c=textureLod(uC,vUv,0.); o=vec4(0.); if(c.a>.985) return; vec3 P=vp(vUv); vec3 W=(uVI*vec4(P,1.)).xyz; vec2 g=W.xz-vec2(0.,uOrigin); float sea=step(W.y,-.3);
      vec2 rp=(vec2(vn2(g*mix(13.,3.2,sea)+uTime*vec2(.7,.9)),vn2(g*mix(13.,3.2,sea)+31.-uTime*vec2(.8,.6)))-.5)*mix(.012,.10,sea); vec3 Nw=normalize(vec3(rp.x,1.,rp.y)); vec3 N=normalize((vec4(Nw,0.)*uVI).xyz); vec3 D=reflect(normalize(P),N); if(D.z>.35) return; float far=min(-P.z*2.2+5.,34.); float j=ign(gl_FragCoord.xy); vec3 q=P+N*.012; float tp=0.,hit=0.; vec2 hu=vec2(0.); const float n=${q.ssr.toFixed(1)};
      for(float i=0.;i<n;i++){ float t=pow((i+j)/n,2.)*far+.02; vec3 s=q+D*t; if(s.z>-.05) break; vec4 k=uP*vec4(s,1.); vec2 uv=k.xy/k.w*.5+.5; if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) break; float dz=vp(uv).z-s.z; if(dz>0.&&dz<.10+(t-tp)*1.6){ float a=tp,b=t; for(int m=0;m<5;m++){ float h=.5*(a+b); s=q+D*h; k=uP*vec4(s,1.); uv=k.xy/k.w*.5+.5; if(vp(uv).z>s.z) b=h; else a=h; } hu=uv; hit=1.; break; } tp=t; }
      if(hit<.5) return; vec2 ed=smoothstep(vec2(0.),vec2(.12,.10),hu)*smoothstep(vec2(1.),vec2(.88,.94),hu); float z=textureLod(uDp,hu,0.).r; o=vec4(min(ok3(textureLod(uC,hu,0.).rgb),vec3(12.)),ed.x*ed.y*(z<.99999?1.:0.)); }`, u({ uDp: null, uPInv: M4(), uC: null, uP: M4(), uVI: M4() }));
    if (q.volumetric) { // march through the haze, asking the shadow map at each step whether the sun gets there
      this.mVol = pass(`${VP} ${SKY} ${FOG} uniform mat4 uVI; uniform vec3 uCam; uniform float uIn; uniform sampler2DShadow uSh; uniform mat4 uSM[2]; uniform vec4 uSC[2]; uniform vec2 uSz; float lit(vec3 w,float d){ for(int i=0;i<2;i++) if(d<uSC[i].y){ vec4 c=(i==0?uSM[0]:uSM[1])*vec4(w,1.); if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.; return texture(uSh,vec3(c.xy,c.z-.0012)); } return 1.; }
        void main(){ vec3 P=vp(vUv); float D=min(length(P),${(q.shadowFar - 2).toFixed(1)}); vec3 W=(uVI*vec4(normalize(P),0.)).xyz; float cz=normalize(P).z; float j=ign(gl_FragCoord.xy); const float n=${q.volumetric.toFixed(1)}; float ct=dot(W,uSun); float g=.62; float ph=(1.-g*g)/pow(1.+g*g-2.*g*ct,1.5)*.24+.10; float s=0.,tr=1.;
          for(float i=0.;i<n;i++){ float t=(i+j)/n; t=t*t*D; float dt=(2.*(i+j)/n)*D/n; vec3 w=uCam+W*t; float dn=uFog.x*(.42+2.0*uIn)*exp(-uFog.y*max(w.y,0.))*(.62+.76*vn3(w*vec3(.55,.9,.55)+vec3(uTime*.12,-uTime*.03,uTime*.07))); float a=dn*dt; s+=tr*a*lit(w,-cz*t); tr*=exp(-a); }
          o=vec4(uSunC*3.6*ph*s,1.); }`, u({ uDp: null, uPInv: M4(), uVI: M4(), uSh: null, uSM: [M4(), M4()], uSC: [new THREE.Vector4(), new THREE.Vector4()], uSz: V2() }));
      this.mVolB = pass(`uniform sampler2D uC; uniform vec2 uPx; void main(){ vec3 s=vec3(0.); for(int y=-2;y<2;y++) for(int x=-2;x<2;x++) s+=texture(uC,vUv+(vec2(x,y)+.5)*uPx).rgb; o=vec4(s/16.,1.); }`, u({ uC: null, uPx: V2() }));
    }
    this.mComp = pass(`uniform sampler2D uC,uAo,uSs,uVo; void main(){ vec4 c=textureLod(uC,vUv,0.); vec3 k=ok3(c.rgb); ${q.ssr ? 'vec4 s=texture(uSs,vUv); k=mix(k,s.rgb,clamp(s.a*(1.-c.a),0.,1.));' : ''} ${q.gtao ? 'float a=texture(uAo,vUv).r; vec3 al=clamp(k,0.,1.); k*=mix(vec3(a),vec3(1.),(1.-a)*.35*al+smoothstep(1.5,5.,max(k.r,k.g))*.8);' : ''} ${q.volumetric ? 'k+=ok3(texture(uVo,vUv).rgb);' : ''} o=vec4(ok3(k),1.); }`, u({ uC: null, uAo: null, uSs: null, uVo: null }));
    this.mDown = pass(`uniform sampler2D uC; uniform vec2 uPx; uniform float uFirst,uEx; void main(){ vec3 s=vec3(0.); float w=0.; vec2 O[5]=vec2[5](vec2(0.),vec2(-1.,-1.),vec2(1.,-1.),vec2(-1.,1.),vec2(1.,1.)); for(int i=0;i<5;i++){ vec3 c=min(ok3(texture(uC,vUv+O[i]*uPx).rgb),vec3(40.)); float m=max(c.r,max(c.g,c.b)); if(uFirst>.5) c*=smoothstep(1.35,3.6,m*uEx); float k=(i==0?.5:.125)*(uFirst>.5?1./(1.+m*.25):1.); s+=c*k; w+=k; } o=vec4(s/w,1.); }`, u({ uC: null, uPx: V2(), uFirst: 0, uEx: 1 }));
    this.mUp = pass(`uniform sampler2D uC; uniform vec2 uPx; uniform float uK; void main(){ vec3 s=texture(uC,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?float(i*2-1):0.,i<2?0.:float(i*2-5)); s+=texture(uC,vUv+d*uPx).rgb*2.; vec2 e=vec2(i&1,i>>1)*2.-1.; s+=texture(uC,vUv+e*uPx).rgb; } o=vec4(s/16.,uK); }`, u({ uC: null, uPx: V2(), uK: 0.7 }), { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    if (q.dof) { // far blur only grows with distance, so the cat and the next few obstacles stay sharp
      this.mCoc = pass(`uniform sampler2D uC; uniform highp sampler2D uDp; uniform vec2 uNF; uniform vec4 uF; void main(){ float z=textureLod(uDp,vUv,0.).r*2.-1.; float d=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); float c=smoothstep(uF.x,uF.y,d)+smoothstep(uF.z,uF.w,-d)*.8; o=vec4(min(ok3(texture(uC,vUv).rgb),vec3(18.)),clamp(c,0.,1.)); }`, u({ uC: null, uDp: null, uNF: V2(), uF: new THREE.Vector4(9, 46, -0.9, -0.3) }));
      this.mDof = pass(`uniform sampler2D uC; uniform vec2 uPx; uniform float uK; void main(){ vec4 c=texture(uC,vUv); float R=c.a*uK; vec3 s=c.rgb; float w=1.; float a=ign(gl_FragCoord.xy)*6.283; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a)); const vec2 K[${q.dof}]=vec2[${q.dof}](${HEXD.slice(0, q.dof).map(([x, y], i) => { const k = Math.sqrt(32 / q.dof); return `vec2(${(x * k).toFixed(4)},${(y * k).toFixed(4)})`; }).join(',')}); if(R>.35) for(int i=0;i<${q.dof};i++){ vec4 t=texture(uC,vUv+m*K[i]*R*uPx); float g=smoothstep(0.,.25,t.a)*(1.+dot(t.rgb,vec3(.2))); s+=t.rgb*g; w+=g; } o=vec4(s/w,c.a); }`, u({ uC: null, uPx: V2(), uK: 7 }));
    }
    if (q.exposure) {
      this.mLum = pass('uniform sampler2D uC; void main(){ vec3 c=min(ok3(textureLod(uC,vUv,0.).rgb),vec3(12.)); float l=dot(c,vec3(.25,.6,.15)); vec2 q=vUv-vec2(.5,.42); o=vec4(log(max(l,.002)),1.,0.,1.)*vec4(exp(-dot(q,q)*3.),exp(-dot(q,q)*3.),0.,1.); }', u({ uC: null }));
      this.mAdapt = pass('uniform sampler2D uC,uPrev; uniform float uDt,uSnap; void main(){ vec2 a=textureLod(uC,vec2(.5),6.).rg; float l=exp(a.r/max(a.g,1e-3)); float e=clamp(.235/max(l,.01),.62,2.3); e=pow(e,.72); float p=texture(uPrev,vec2(.5)).r; if(!(p>0.)||uSnap>.5) p=e; float k=1.-exp(-uDt*(e>p?1.5:2.6)); o=vec4(mix(p,e,k)); }', u({ uC: null, uPrev: null, uDt: 0.016, uSnap: 1 }));
      this.L = rt(64, 64, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.E = [rt(1, 1), rt(1, 1)];
    }
    this.mFinal = pass(`uniform sampler2D uC,uB,uD,uE; uniform float uEx,uFlash,uHurt,uRush,uFade,uSat,uVig,uAsp,uBl,uAuto,uBlur; uniform vec2 uPx;
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      vec3 src(vec2 v){ vec3 c=ok3(textureLod(uC,v,0.).rgb); ${q.dof ? 'vec4 d=texture(uD,v); c=mix(c,d.rgb,smoothstep(.06,.30,d.a)*uBlur);' : ''} return c; }
      float lm(vec3 c){ return sqrt(dot(min(c,vec3(4.)),vec3(.3,.6,.1))); }
      void main(){ vec2 q=(vUv-.5)*vec2(uAsp,1.)/max(1.,uAsp*.7); float r=length(q); vec3 c=src(vUv);
        ${q.fxaa ? `{ vec2 e=uPx; float m=lm(c),n=lm(src(vUv+vec2(0.,e.y))),s=lm(src(vUv-vec2(0.,e.y))),w=lm(src(vUv-vec2(e.x,0.))),ea=lm(src(vUv+vec2(e.x,0.))); float mx=max(m,max(max(n,s),max(w,ea))),mn=min(m,min(min(n,s),min(w,ea))); if(mx-mn>max(.05,mx*.12)){ vec2 d=vec2(n-s,w-ea); float l=length(d)+1e-4; d=d.yx*vec2(1.,1.)/l; d=vec2(-(n-s),(ea-w)*-1.)/l; d=clamp(d*1.2,-1.,1.); c=(c*2.+src(vUv+d*e*.55)*1.5+src(vUv-d*e*.55)*1.5)/5.; } }` : ''}
        #ifdef LENS
          { vec2 ca=(vUv-.5)*r*r*(.0030+uRush*.006); c.r=src(vUv+ca).r; c.b=src(vUv-ca).b; }
        #endif
        if(uRush>.02){ vec2 dv=(vUv-vec2(.5,.45))*smoothstep(.18,.9,r)*uRush*.075; float jt=ign(gl_FragCoord.xy); for(float i=1.;i<6.;i++) c+=src(vUv-dv*(i-jt)*.3); c/=6.; }
        c+=ok3(texture(uB,vUv).rgb)*.16*uBl; c*=uEx${q.exposure ? '*mix(1.,texture(uE,vec2(.5)).r,uAuto)' : ''}; c*=mix(1.,smoothstep(1.08,.22,r),.34*uVig); c.gb*=1.-uHurt*smoothstep(.2,.75,r)*vec2(.5,.45);
        c=aces(c*1.02); float l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,uSat); c*=mix(vec3(.93,.985,1.10),vec3(1.045,1.,.945),smoothstep(.03,.62,l));
        c=mix(12.92*c,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c)); c=mix(c,c*c*(3.-2.*c),.16); c+=(h12(gl_FragCoord.xy+fract(uTime)*61.)-.5)*mix(.017,.007,l); c=mix(c,vec3(1.,.97,.9),uFlash); o=vec4(clamp(c,0.,1.)*uFade,1.); }`,
      u({ uC: null, uB: null, uD: null, uE: null, uEx: 1, uFlash: 0, uHurt: 0, uRush: 0, uFade: 1, uSat: 1, uVig: 1, uAsp: 1, uBl: 1, uAuto: 1, uBlur: 1, uPx: V2() }), { defines: q.lens ? { LENS: 1 } : {} });
    if (q.paint) this.mFinal = pass(`uniform sampler2D uC,uB; uniform float uEx,uFlash,uHurt,uRush,uFade,uSat,uVig,uAsp,uBl; uniform vec2 uPx; vec3 src(vec2 v){ return ok3(textureLod(uC,v,0.).rgb); } float lm(vec3 c){ return sqrt(dot(min(c,vec3(2.)),vec3(.3,.6,.1))); }
      void main(){ vec2 q=(vUv-.5)*vec2(uAsp,1.)/max(1.,uAsp*.7); float r=length(q); vec3 c=src(vUv);
        ${q.fxaa ? '{ vec2 e=uPx; float m=lm(c),n=lm(src(vUv+vec2(0.,e.y))),s=lm(src(vUv-vec2(0.,e.y))),w=lm(src(vUv-vec2(e.x,0.))),ea=lm(src(vUv+vec2(e.x,0.))); float mx=max(m,max(max(n,s),max(w,ea))),mn=min(m,min(min(n,s),min(w,ea))); if(mx-mn>max(.05,mx*.12)){ vec2 d=vec2(n-s,w-ea); float l=length(d)+1e-4; d=vec2(-(n-s),(ea-w)*-1.)/l; d=clamp(d*1.2,-1.,1.); c=(c*2.+src(vUv+d*e*.55)*1.5+src(vUv-d*e*.55)*1.5)/5.; } }' : ''}
        if(uRush>.02){ vec2 dv=(vUv-vec2(.5,.45))*smoothstep(.22,.9,r)*uRush*.06; float jt=ign(gl_FragCoord.xy); for(float i=1.;i<5.;i++) c+=src(vUv-dv*(i-jt)*.3); c/=5.; }
        c+=ok3(texture(uB,vUv).rgb)*.10*uBl; c=mix(c,1.-exp(-c*1.6),smoothstep(.75,1.5,max(c.r,max(c.g,c.b)))); c.gb*=1.-uHurt*smoothstep(.2,.75,r)*vec2(.5,.45); float l=dot(c,vec3(.25,.6,.15)); c=max(mix(vec3(l),c,uSat*1.05),vec3(0.));
        c=mix(12.92*c,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c)); float pg=vn2(gl_FragCoord.xy*.55)*.5+vn2(gl_FragCoord.xy*.17)*.5-.5; c*=1.+pg*.045; c*=mix(1.,smoothstep(1.25,.35,r),.12*uVig); c=mix(c,vec3(1.,.98,.92),uFlash); o=vec4(clamp(c,0.,1.)*uFade,1.); }`,
      u({ uC: null, uB: null, uEx: 1, uFlash: 0, uHurt: 0, uRush: 0, uFade: 1, uSat: 1, uVig: 1, uAsp: 1, uBl: 1, uBlur: 1, uPx: V2() }));
    this.snap = 1; this.snapN = 0;
  }
  // Simpler ways to draw, for graphics chips that fail at the full one.
  // 1: none of the added passes or smoothing. 2: ordinary colours instead of HDR. 3: straight to the screen. 4: also plain materials.
  setSafe(n) {
    this.safe = n; if (n > 0) { this.q.gtao = this.q.ssr = this.q.volumetric = this.q.dof = 0; this.q.exposure = false; this.q.msaa = 0; this.q.lens = false; this.rebuild(); } this.type = n > 1 ? THREE.UnsignedByteType : THREE.HalfFloatType; this.direct = n > 2;
    if (this.direct) { this.r.toneMapping = this.q.paint ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.0; this.r.outputColorSpace = THREE.SRGBColorSpace; } if (this.size) { this.W = 0; this.resize(...this.size); }
  }
  rebuild() { const p = new Pipeline(this.r, this.q); for (const k of ['mAo', 'mAoB', 'mSsr', 'mVol', 'mVolB', 'mComp', 'mDown', 'mUp', 'mCoc', 'mDof', 'mLum', 'mAdapt', 'mFinal', 'L', 'E']) { if (this[k] && this[k] !== p[k]) for (const o of [this[k]].flat()) o.dispose?.(); this[k] = p[k]; } }
  // looks at a few rows of what reached the screen: true when there is a picture, false when it is black
  inspect() {
    const gl = this.r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, p = new Uint8Array(W * 4); let top = 0, sum = 0, n = 0; this.r.setRenderTarget(null); while (gl.getError()) if (++n > 9) break;
    for (const y of [0.25, 0.4, 0.5, 0.6, 0.75]) { gl.readPixels(0, (H * y) | 0, W, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); for (let i = 0; i < W; i += 7) { const v = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); top = Math.max(top, v); sum += v; } }
    const mean = sum / ((5 * W) / 7), good = top > 40 && mean > 9; this.seen = `${good ? 'ok' : 'black'} ${mean | 0}/${top}${n ? ' e' + n : ''}`; return good;
  }
  broken() { const gl = this.r.getContext(), o = []; for (const p of this.r.info.programs) if (p.program && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) o.push(`${p.name || p.type || '?'}: ${(gl.getProgramInfoLog(p.program) || '').trim().slice(0, 90)}`); return o; }
  resize(w, h, pr) {
    this.size = [w, h, pr]; const q = this.q; let k = Math.min(pr, q.pr); if (w * h * k * k > q.maxPx) k = Math.sqrt(q.maxPx / (w * h)); k *= this.scale || 1; const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); if (W === this.W && H === this.H) return; this.W = W; this.H = H;
    for (const t of [this.A, this.Cm, this.O, this.O2, this.S, this.V, this.V2, this.D1, this.D2, ...(this.bl || [])]) t?.dispose(); this.Cm = this.O = this.S = this.V = this.D1 = null; const type = this.type || THREE.HalfFloatType, post = !this.direct && (q.gtao || q.ssr || q.volumetric || q.dof);
    let depthTexture = null; if (post) { depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter; }
    this.A = rt(W, H, { type, depthBuffer: true, samples: q.msaa, depthTexture }); const h2 = [W >> 1, H >> 1], g = { type: THREE.UnsignedByteType, format: THREE.RedFormat };
    if (post) this.Cm = rt(W, H, { type }); if (q.gtao) { this.O = rt(...h2, g); this.O2 = rt(...h2, g); } if (q.ssr) this.S = rt(...h2, { type }); if (q.volumetric) { const v = [Math.ceil(W / q.volScale), Math.ceil(H / q.volScale)]; this.V = rt(...v, { type }); this.V2 = rt(...v, { type }); } if (q.dof) { this.D1 = rt(...h2, { type }); this.D2 = rt(...h2, { type }); }
    this.bl = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < q.bloom && a > 6 && b > 6; i++) { this.bl.push(rt(a, b, { type })); a >>= 1; b >>= 1; } this.r.setPixelRatio(1); this.r.setSize(W, H, false);
  }
  sun(light) { this.light = light; }
  // gives back the picture buffers while the other art style is in use
  sleep() { for (const t of [this.A, this.Cm, this.O, this.O2, this.S, this.V, this.V2, this.D1, this.D2, ...(this.bl || [])]) t?.dispose(); this.W = 0; }
  render(scene, cam, dt = 0.016) {
    const r = this.r, q = this.q, fx = this.fx, f = this.mFinal.uniforms; cam.updateMatrixWorld(); cam.getWorldPosition(U.uCam.value);
    if (this.direct) { r.setRenderTarget(null); r.toneMappingExposure = 1.0 * fx.exposure * fx.fade; r.clear(true, true, false); r.render(scene, cam); return; }
    r.setRenderTarget(this.A); r.clear(true, true, false); r.render(scene, cam); let src = this.A; const D = this.A.depthTexture, W = this.W, H = this.H, set = (m, o) => { for (const k in o) { const v = m.uniforms[k].value; if (v && v.isMatrix4) v.copy(o[k]); else if (v && v.isVector2 && Array.isArray(o[k])) v.set(...o[k]); else m.uniforms[k].value = o[k]; } };
    if (this.Cm) {
      const PI = cam.projectionMatrixInverse, VI = cam.matrixWorld, c = {}; if (this.O) { set(this.mAo, { uDp: D, uPInv: PI, uScl: 0.5 * cam.projectionMatrix.elements[5], uPx: [1 / W, 1 / H] }); draw(r, this.mAo, this.O); set(this.mAoB, { uDp: D, uC: this.O.texture, uPx: [2 / W, 2 / H], uNF: [cam.near, cam.far] }); draw(r, this.mAoB, this.O2); c.uAo = this.O2.texture; }
      if (this.S) { set(this.mSsr, { uDp: D, uPInv: PI, uC: this.A.texture, uP: cam.projectionMatrix, uVI: VI }); draw(r, this.mSsr, this.S); c.uSs = this.S.texture; }
      const s = this.light?.shadow; if (this.V && s?.map) { const v = this.mVol.uniforms; v.uSh.value = s.map.depthTexture; for (let i = 0; i < 2; i++) { v.uSM.value[i].copy(s.getMatrix ? s.getMatrix(i) : s.matrix); if (s._cascadeData) v.uSC.value[i].copy(s._cascadeData[i]); else v.uSC.value[i].set(0, 1e4, 0, 0); } set(this.mVol, { uDp: D, uPInv: PI, uVI: VI }); draw(r, this.mVol, this.V); set(this.mVolB, { uC: this.V.texture, uPx: [1 / this.V.width, 1 / this.V.height] }); draw(r, this.mVolB, this.V2); c.uVo = this.V2.texture; } else if (this.V && !s?.map) { r.setRenderTarget(this.V2); r.clear(true, false, false); c.uVo = this.V2.texture; }
      c.uC = this.A.texture; set(this.mComp, c); draw(r, this.mComp, this.Cm); src = this.Cm;
    }
    const scn = src; if (this.L && this.mLum) { this.mLum.uniforms.uC.value = src.texture; draw(r, this.mLum, this.L); const [a, b] = this.E; set(this.mAdapt, { uC: this.L.texture, uPrev: a.texture, uDt: dt, uSnap: this.snapN++ < 3 || this.snap ? 1 : 0 }); this.snap = 0; draw(r, this.mAdapt, b); this.E = [b, a]; f.uE.value = b.texture; }
    this.bl.forEach((t, i) => { set(this.mDown, { uC: src.texture, uPx: [1 / src.width, 1 / src.height], uFirst: i ? 0 : 1, uEx: q.paint ? 1.3 : fx.exposure }); draw(r, this.mDown, t); src = t; }); for (let i = this.bl.length - 1; i > 0; i--) { set(this.mUp, { uC: this.bl[i].texture, uPx: [1 / this.bl[i].width, 1 / this.bl[i].height], uK: 0.8 }); draw(r, this.mUp, this.bl[i - 1]); }
    if (this.D1) { set(this.mCoc, { uC: scn.texture, uDp: D, uNF: [cam.near, cam.far] }); this.mCoc.uniforms.uF.value.set(fx.focus + 5, fx.focus + 44, -fx.focus * 0.35, -fx.focus * 0.12); draw(r, this.mCoc, this.D1); set(this.mDof, { uC: this.D1.texture, uPx: [1 / this.D1.width, 1 / this.D1.height], uK: (H / 1080) * 4.6 }); draw(r, this.mDof, this.D2); f.uD.value = this.D2.texture; }
    set(this.mFinal, { uC: scn.texture, uB: this.bl[0].texture, uEx: fx.exposure, uFlash: fx.flash, uHurt: fx.hurt, uRush: fx.rush, uFade: fx.fade, uSat: fx.sat, uVig: fx.vig, uAsp: W / H, uBlur: fx.blur, uPx: [1 / W, 1 / H] }); draw(r, this.mFinal, null); r.setRenderTarget(null);
  }
}
