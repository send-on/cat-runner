import * as THREE from 'three'; import { lit, U, NOISE, SKY, FOG } from '../gfx/surface.js';
// Strands of fur as a small repeating 3D texture: r how close to a strand's middle, g its own random number, b clumping.
let strandTex = null;
export function strands() {
  if (strandTex) return strandTex; const N = 64, C = 20, a = new Uint8Array(N * N * N * 4), h = (x, y, z, s) => { let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(s, 2654435761); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const pt = new Float32Array(C * C * C * 4); for (let z = 0; z < C; z++) for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const i = (x + C * (y + C * z)) * 4; for (let s = 0; s < 4; s++) pt[i + s] = h(x, y, z, s); }
  const lat = (x, y, z, m) => { const f = (v) => ((v % m) + m) % m, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, s = (t) => t * t * (3 - 2 * t), g = (i, j, k) => h(f(X + i), f(Y + j), f(Z + k), 9), L = (p, q, t) => p + (q - p) * t; return L(L(L(g(0, 0, 0), g(1, 0, 0), s(u)), L(g(0, 1, 0), g(1, 1, 0), s(u)), s(v)), L(L(g(0, 0, 1), g(1, 0, 1), s(u)), L(g(0, 1, 1), g(1, 1, 1), s(u)), s(v)), s(w)); };
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = (x / N) * C, Y = (y / N) * C, Z = (z / N) * C, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); let d = 9, r = 0; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const q = (((i + e + C) % C) + C * (((j + b + C) % C) + C * ((k + c + C) % C))) * 4, dx = i + e + pt[q] - X, dy = j + b + pt[q + 1] - Y, dz = k + c + pt[q + 2] - Z, l = dx * dx + dy * dy + dz * dz; if (l < d) { d = l; r = pt[q + 3]; } } const o = (x + N * (y + N * z)) * 4; a[o] = Math.max(0, 1 - Math.sqrt(d) / 0.95) * 255; a[o + 1] = r * 255; a[o + 2] = lat((x / N) * 5, (y / N) * 5, (z / N) * 5, 5) * 255; a[o + 3] = 255; }
  const t = (strandTex = new THREE.Data3DTexture(a, N, N, N)); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// Light on hair: soft wrap, two sheens along the strand and a glow when the sun is behind it.
const HAIRLIGHT = /* glsl */`
varying vec3 vComb; uniform float uGlow; float fTip=1., fSkin=0.; vec3 fT=vec3(0.,1.,0.);
void RE_Direct_Fur(const in IncidentLight dl,const in vec3 gp,const in vec3 N,const in vec3 V,const in vec3 cN,const in PhysicalMaterial m,inout ReflectedLight r){
  vec3 L=dl.direction; float nl=dot(N,L), w=clamp((nl+.32)/1.32,0.,1.); float tl=dot(fT,L), sl=sqrt(max(0.,1.-tl*tl)); vec3 H=normalize(L+V); float th=dot(fT,H), sh=sqrt(max(0.,1.-th*th));
  float th2=dot(normalize(fT+N*.18),H), sh2=sqrt(max(0.,1.-th2*th2));
  r.directDiffuse+=dl.color*w*mix(1.,sl,.55)*m.diffuseColor*RECIPROCAL_PI*mix(vec3(1.),vec3(1.04,1.,.96),1.-w);
  float vis=smoothstep(-.15,.45,nl); r.directSpecular+=dl.color*vis*(pow(sh,90.)*.030+pow(sh2,16.)*.075*m.diffuseColor)*fTip*(1.-fSkin);
  float back=pow(clamp(dot(V,-L)*.5+.5,0.,1.),4.), rim=pow(1.-clamp(dot(N,V),0.,1.),2.2); r.directDiffuse+=dl.color*back*rim*(m.diffuseColor*.75+.05)*uGlow*mix(.35,1.,fTip)*(1.-fSkin*.6);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Fur`;
export function furMaterial(u, shells) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, transparent: !!shells, depthWrite: true, envMapIntensity: 1 }); if (shells) { m.alphaTest = 0; }
  return lit(m, { key: 'fur' + (shells ? 's' : 'b'), uniforms: u,
    vPars: `attribute vec4 fur; attribute float cao; varying vec2 vU; varying vec4 vF; varying vec3 vR; varying vec3 vComb; uniform vec3 uFlow; uniform float uLen; ${shells ? 'attribute float shell; varying float vS;' : ''}`,
    vert: `vU=uv; vR=position; vF=vec4(cao,fur.w*.06*uLen,0.,0.); ${shells ? `vS=shell; { float L=fur.w*.06*uLen, h=shell; float lay=mix(.80,.54,smoothstep(.003,.010,L))+.14*h; vec3 dir=normalize(objectNormal*(1.-lay*.72)+fur.xyz*lay+uFlow*(h*h)*.9*smoothstep(.002,.02,L)); transformed+=dir*min(L,.011+(L-.011)*.55)*h; }` : 'transformed-=objectNormal*.0004;'} vec3 cb=fur.xyz;`,
    raw: (s) => { s.vertexShader = s.vertexShader.replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nvComb=(modelViewMatrix*vec4((skinMatrix*vec4(fur.xyz,0.)).xyz,0.)).xyz;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>`); },
    fPars: HAIRLIGHT,
    first: `vec4 ct=texture2D(tCoat,vU); ct.a=clamp(ct.a*2.-1.,0.,1.); float sk=smoothstep(.0068,.0050,vF.y); float dn=uDens*(sk>.5?2.3:1.); vec3 fibre=texture(tStrand,vR*dn).rgb; ${shells ? `float L=vF.y; if(L<.0006||ct.a<.12) discard; vec3 f2=texture(tStrand,vR*dn*.43+.37).rgb; float rnd=fibre.g; float len=mix(.62,1.,rnd)*mix(.70,1.,f2.b); float s=max(fibre.r,(f2.r-.12)*.9); float h=vS/len; float th=mix(.16,.62,h*h*.6+h*.4); float al=smoothstep(th-.10,th+.16,s)*step(h,1.); al*=mix(1.,smoothstep(1.02,.55,h),.75); if(al<.04) discard; diffuseColor.a=al;` : 'float h=0.;'}`,
    albedo: `{ vec3 c=ct.rgb*ct.rgb*(ct.rgb*.305+.682)+ct.rgb*.0125; ${shells ? 'float v=.80+.34*fibre.g+(f2.b-.5)*.34; c*=v*mix(mix(.92,uRoot,smoothstep(.002,.009,L)),1.10,smoothstep(0.,.85,h)); fTip=smoothstep(.1,.9,h); c=mix(c,c*vec3(1.10,1.05,.98)+.01,fTip*.35);' : 'float fk=smoothstep(.0015,.010,vF.y)*ct.a; c*=mix(1.,.66,fk); fTip=.3; fSkin=1.-ct.a;'} diffuseColor.rgb=c; }`,
    rough: `roughnessFactor=mix(.42,.86,${shells ? '1.' : 'ct.a'}); fT=normalize(vComb+vec3(1e-4,2e-4,1e-4));`,
    ao: `{ float a=vF.x*mix(.72,1.,${shells ? 'smoothstep(0.,.7,h)' : '1.'}); reflectedLight.indirectDiffuse*=a*mix(1.14,2.1,uIn); reflectedLight.indirectSpecular*=a*mix(.8,.22,${shells ? '1.' : 'ct.a'}); reflectedLight.directDiffuse*=mix(1.,a,.45); }
      { vec3 Vw=normalize(uCam-vW); vec3 Nw=normalize(geometryNormal*mat3(viewMatrix)); float fr=pow(1.-clamp(dot(Nw,Vw),0.,1.),3.); reflectedLight.indirectDiffuse+=diffuseColor.rgb*fr*skyBase(vec3(Nw.x,abs(Nw.y),Nw.z))*.28*(1.-.7*uIn); }`,
    after: 'outgoingLight=mix(outgoingLight,uTintC,uTint*(.35+.65*pow(1.-abs(dot(normal,geometryViewDir)),1.5)));' });
}
furMaterial.uniforms = (tex, id) => ({ tCoat: { value: tex }, tStrand: { value: strands() }, uDens: { value: id === 'reggie' ? 36 : 46 }, uLen: { value: 1 }, uRoot: { value: { bowser: 0.62, reggie: 0.72, freya: 0.55 }[id] }, uGlow: { value: 1.5 }, uFlow: { value: new THREE.Vector3() }, uTintC: { value: new THREE.Color() }, uTint: { value: 0 } });
const DECL = 'uniform sampler2D tCoat; uniform highp sampler3D tStrand; uniform float uDens,uRoot,uTint; uniform vec3 uTintC; varying vec2 vU; varying vec4 vF; varying vec3 vR; varying float vS;\n';
{ const o = furMaterial; const wrap = (m, sh) => { const b = m.onBeforeCompile; m.onBeforeCompile = (s) => { b(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (sh ? DECL : DECL.replace(' varying float vS;', ''))); }; return m; }; furMaterial.make = (u, n) => wrap(o(u, n), n); }
// Loose hairs and whiskers: ribbons that always face the camera and never get thinner than a pixel.
export function hairMaterial(u, whisk, id) {
  const un = { tCoat: u.tCoat, uFlow: u.uFlow, uLen: u.uLen, uRes: hairMaterial.res, uGlow: u.uGlow, uTint: u.uTint, uTintC: u.uTintC, uWh: { value: new THREE.Color(id === 'freya' ? 0xe8e2da : 0xfaf6ef) } };
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, lights: false, uniforms: { ...U, ...un, uK: { value: 1 }, tEnvD: { value: new THREE.Color(0.5, 0.5, 0.55) } },
    vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nattribute vec3 hp; ${whisk ? 'attribute vec4 hd; attribute vec2 hw;' : 'attribute vec3 hn; attribute vec4 hc; attribute vec2 huv;'} varying vec2 vU; varying float vA,vT; varying vec3 vN,vW,vTn; uniform vec3 uFlow; uniform float uLen,uTime; uniform vec2 uRes;
      vec3 at(float t){ ${whisk ? 'vec3 p=hp+hd.xyz*hd.w*t; p.y-=hw.x*hd.w*t*t; p+=uFlow*hd.w*t*t*.5; p.x+=sin(uTime*23.+hp.y*900.)*hd.w*t*t*.012; return p;' : 'float L=hc.w*.06*uLen; vec3 d=normalize(hn*(.62-.34*t)+hc.xyz*(.52+.30*t)+uFlow*t*t*1.1*smoothstep(.002,.02,L)); return hp+d*L*t;'} }
      void main(){ float t=position.y; vT=t;
#include <skinbase_vertex>
        mat4 sk=skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW; vec4 a=viewMatrix*modelMatrix*(sk*vec4(at(t),1.)), b=viewMatrix*modelMatrix*(sk*vec4(at(t+.05),1.)); vec3 T=normalize(b.xyz-a.xyz); vec3 S=normalize(cross(T,normalize(-a.xyz)));
        float w=${whisk ? 'hw.y*(1.-.8*t)' : '.00030*(1.-.85*t)'}; float px=-a.z*2./(projectionMatrix[1][1]*uRes.y); float wv=max(w,px*.62); vA=clamp(w/wv,0.,1.); a.xyz+=S*position.x*wv; vW=(modelMatrix*(sk*vec4(at(t),1.))).xyz; vTn=(vec4(T,0.)*viewMatrix).xyz; vN=normalize(mat3(modelMatrix)*mat3(sk)*${whisk ? 'normalize(hd.xyz+vec3(0.,.4,.3))' : 'hn'}); vU=${whisk ? 'vec2(0.)' : 'huv'}; gl_Position=projectionMatrix*a; }`,
    fragmentShader: `varying vec2 vU; varying float vA,vT; varying vec3 vN,vW,vTn; uniform sampler2D tCoat; uniform vec3 uCam,uWh,uTintC,tEnvD; uniform float uTime,uGlow,uIn,uTint; ${NOISE}${SKY}${FOG}
      void main(){ ${whisk ? 'vec3 c=uWh*uWh*.9;' : 'vec4 q=texture2D(tCoat,vU); if(q.a<.75) discard; vec3 c=pow(q.rgb,vec3(2.2))*mix(.8,1.25,vT);'} vec3 V=normalize(uCam-vW),N=normalize(vN),L=uSun; float tl=dot(vTn,L); float sl=sqrt(max(0.,1.-tl*tl)); float w=clamp((dot(N,L)+.35)/1.35,0.,1.); vec3 H=normalize(L+V); float th=dot(vTn,H);
        vec3 amb=mix(vec3(.30,.24,.19),mix(vec3(dot(skyBase(vec3(N.x,abs(N.y)*.7+.3,N.z)),vec3(.3,.5,.2))),skyBase(vec3(N.x,abs(N.y)*.7+.3,N.z)),${whisk ? '.25' : '.7'}),clamp(N.y*.5+.5,0.,1.))*mix(${whisk ? '1.9' : '1.45'},.45,uIn); float sun=mix(1.,.12,uIn); vec3 o=c*(amb+uSunC*3.4*sun*w*sl/3.14159*1.15); o+=uSunC*sun*pow(max(0.,1.-th*th),40.)*.10*w; o+=uSunC*sun*c*pow(clamp(dot(V,-L)*.5+.5,0.,1.),5.)*uGlow*${whisk ? '1.2' : '.40'}; o=mix(o,uTintC,uTint*.8); o=mix(o,hazeCol(-V),fogAmt(uCam,vW));
        gl_FragColor=vec4(ok3(o),vA*${whisk ? '.92*(1.-.35*vT)' : '(1.-vT*.6)*.75'}); }` });
}
hairMaterial.res = { value: new THREE.Vector2(1280, 720) };
// Eyes: a clear dome over an iris set deeper inside, so the iris shifts as you move around it.
export function eyeMaterial(eu, fu, side) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.04, metalness: 0, clearcoat: 0, ior: 1.38, envMapIntensity: 1.25, color: 0xffffff });
  return lit(m, { key: 'eye', uniforms: { ...eu, uSide: { value: side } }, vPars: 'varying vec3 vL; varying vec3 vEo; ', vert: 'vL=position; vEo=(inverse(modelMatrix)*vec4(uCam,1.)).xyz;',
    first: `vec3 en=normalize(vL); vec3 ed=normalize(vL-vEo); float R=length(vL); vec3 rf=refract(ed,en,.735); float tt=(R*.62-vL.z)/min(rf.z,-.05); vec2 ip=(vL+rf*tt).xy/(R*.80); ip.x*=uSide; ip.x+=.02;`,
    albedo: `{ float r=length(ip), a=atan(ip.y,ip.x); float pw=uPupil*mix(1.,.72,0.); float pu=smoothstep(.0,.055,length(vec2(ip.x/max(pw,.03),ip.y/.60)) *1. -1.+.0); pu=smoothstep(-.10,.12,length(vec2(ip.x/max(pw,.05),ip.y/mix(.60,.70,pw)))-1.);
      float fb=vn2(vec2(a*17.,r*3.))*.55+vn2(vec2(a*43.,r*5.+4.))*.45; float fb2=vn2(vec2(a*9.+2.,r*9.)); vec3 c=mix(cIn,cOut,smoothstep(.22,.92,r+(fb-.5)*.28)); c*=.42+1.0*fb*fb*1.35+.12*fb2; c=mix(c,cIn*1.25,smoothstep(.62,.8,fb2)*.45*(1.-smoothstep(.6,1.,r))); c=mix(c,cRing,smoothstep(.80,1.02,r)); c*=mix(1.,.55,smoothstep(.15,.75,ip.y)); c+=cIn*.35*smoothstep(.1,-.8,ip.y)*smoothstep(1.,.5,r);
      c=mix(vec3(.004,.004,.005),c,pu); c=mix(c,cWhite*.35,smoothstep(1.02,1.14,r)); float ld=vL.y/R; float up=mix(1.1,-.55,uLid); float lk=smoothstep(up-.03,up+.03,ld-abs(vL.x/R)*.12*(1.-uLid)); lidK=lk; c=mix(c,cLid*(.75+.35*vn2(vL.xy*2600.)),lk); c*=mix(1.,.35,smoothstep(up-.34,up,ld)*(1.-lk)); diffuseColor.rgb=c; }`,
    rough: 'roughnessFactor=mix(.035,.8,lidK);', ao: 'reflectedLight.indirectDiffuse*=.85; reflectedLight.indirectSpecular*=mix(1.,.15,lidK); reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(14.))*(1.-lidK*.9);', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.05*(1.-lidK);' , fPars: '' });
}
{ const o = eyeMaterial; eyeMaterial.make = (a, b, c) => { const m = o(a, b, c), f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vEo; uniform float uPupil,uLid,uSide; uniform vec3 cIn,cOut,cRing,cWhite,cLid; float lidK=0.;\n'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n'); }; return m; }; }
eyeMaterial.uniforms = (id) => { const c = { bowser: [0x8c9a7c, 0x55706a, 0x151a14, 0xe8d6c4], reggie: [0x5d83b4, 0x2f558c, 0x0e1626, 0xf0e6dc], freya: [0x587ca6, 0x2d5080, 0x0d1524, 0xd8ccc0] }[id], L = { bowser: 0xd8b48c, reggie: 0x9a8c86, freya: 0xb0a296 }[id], C = (h) => ({ value: new THREE.Color(h) }); return { cIn: C(c[0]), cOut: C(c[1]), cRing: C(c[2]), cWhite: C(c[3]), cLid: C(L), uPupil: { value: 0.46 }, uLid: { value: 0 } }; };
