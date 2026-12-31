import * as THREE from 'three'; import { U, NOISE } from './surface.js'; import { LAYERS } from '../world/kit.js';
// The hand-painted style: flat washes of light with a brushed edge, cool shade, pale distance and one long painted sky.
// Colours here are what reaches the screen, so there is no film curve over them.
export const PAINT_Q = { paint: true, gtao: 0, ssr: 0, volumetric: 0, dof: 0, exposure: false, lens: false, bloom: 3, physical: false };
// what the shared uniforms hold in each style
export const LOOKS = {
  realistic: { uSun: [0.52, 0.3, -0.8], uSunC: [1, 0.72, 0.46], uFogA: [0.44, 0.5, 0.6], uFogB: [1.5, 0.92, 0.55], uZen: [0.12, 0.25, 0.52], uPaint: 0, light: 4.4 },
  painted: { uSun: [0.6, 0.74, 0.2], uSunC: [1, 0.96, 0.86], uFogA: [0.6, 0.79, 0.88], uFogB: [0.75, 0.88, 0.9], uZen: [0.05, 0.22, 0.6], uPaint: 1, light: 1 },
};
export const TONE = /* glsl */`
uniform float uPaintIn;
vec3 wash(vec3 c, float k, float ao, float up){ vec3 lit=vec3(1.10,1.04,.92), sh=mix(vec3(.47,.55,.76),vec3(.55,.66,.82),up); sh=mix(sh,vec3(.58,.53,.53),uPaintIn); return c*mix(sh*mix(vec3(.66,.60,.74),vec3(1.),ao),lit*mix(vec3(.86,.82,.88),vec3(1.),ao),k); }
vec3 veil(vec3 c, float d){ float f=1.-exp(-max(0.,d-10.)*.0085); return mix(c,vec3(.60,.80,.90),min(f,.80)*(1.-.6*uPaintIn)); }
float okp(float c){ return (c>=0.&&c<50.)?c:0.; }`;
const IN = U.uIn;
// Lights a material in flat washes. The sun arrives as 0 or 1 after the shadow map; lamps are added as soft pools.
export function toon(m, o = {}) {
  const { vPars = '', vert = '', vEnd = '', fPars = '', first = '', albedo = '', normal = '', final = '', uniforms = {}, key = '', soft = 0.12, bias = 0.02 } = o;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uPaintIn: IN }, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; uniform vec3 uCam;\n${vPars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`)
      .replace('#include <project_vertex>', `${vEnd}\n#include <project_vertex>\n{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\nvW=(modelMatrix*w4).xyz; }`);
    const L = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); gK=1.;').replace('getSunLightInfo( sunLight, directLight );', 'getSunLightInfo( sunLight, directLight ); gK=1.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime,uOrigin,uNear; uniform vec3 uCam,uSun; float gK=0.,gS=0.,gN=0.; vec3 gP=vec3(0.);\n${NOISE}${TONE}`)
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>\n${fPars}\n#undef RE_Direct\n#define RE_Direct(a,b,c,d,e,f,g) { float nl=dot(c,a.direction); if(gK>.5){ gS=a.color.r; gN=nl; } else gP+=a.color*max(0.,nl*.6+.4); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nfloat aoK=1.,glow=0.;\n${first}`).replace('#include <color_fragment>', `#include <color_fragment>\n${albedo}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <lights_fragment_begin>', L)
      .replace('#include <opaque_fragment>', `{ vec3 Nw=normalize(geometryNormal*mat3(viewMatrix)); float br=(vn3((vW+vec3(0.,0.,-uOrigin))*vec3(3.1,3.1,2.3))-.5); float k=smoothstep(${bias.toFixed(3)},${(bias + soft).toFixed(3)},gN+br*.10)*smoothstep(.30,.62,gS+br*.22); outgoingLight=wash(diffuseColor.rgb,k,aoK,clamp(Nw.y,0.,1.))+diffuseColor.rgb*(min(gP*.22,vec3(.7))+glow);\n${final} outgoingLight=veil(outgoingLight,length(vW-uCam)); outgoingLight=vec3(okp(outgoingLight.r),okp(outgoingLight.g),okp(outgoingLight.b)); }\n#include <opaque_fragment>`);
    o.raw?.(s);
  };
  const k = 'pt|' + key + '|' + [vPars, vert, vEnd, fPars, first, albedo, normal, final].map((x) => x.length).join(',') + soft + bias; m.customProgramCacheKey = () => k; return m;
}
export async function loadPaint(r, q, pixels, onStep) {
  const S = 512, n = LAYERS.length, A = new Uint8Array(S * S * 4 * n); let done = 0; const all = n + 2, step = () => onStep?.(++done / all), P = S * S * 4;
  const [, lv, sk] = await Promise.all([Promise.all(LAYERS.map(async (name, i) => { const d = (await pixels(`paint/${name}.webp`)).data; A.set(d.subarray(0, P), i * P); if (d.length > P) for (let k = 0; k < P; k += 4) A[i * P + k + 3] = d[P + k]; step(); })), pixels('paint/leaves.webp').then((d) => { const o = new Uint8Array(P); for (let k = 0; k < P; k += 4) { o[k] = d.data[k]; o[k + 1] = d.data[k + 1]; o[k + 3] = d.data[P + k]; } step(); return o; }), pixels(q.tex < 1 ? 'paint/sky-s.webp' : 'paint/sky.webp').then((d) => { step(); return d; })]);
  const cap = r.capabilities.getMaxAnisotropy(), fin = (t, a = 1) => { t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(a, cap); t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; if (t.isDataArrayTexture) t.image.data = null; }; return t; };
  const ta = new THREE.DataArrayTexture(A, S, S, n); ta.colorSpace = THREE.SRGBColorSpace; ta.wrapS = ta.wrapT = THREE.RepeatWrapping; ta.generateMipmaps = true; ta.minFilter = THREE.LinearMipmapLinearFilter; fin(ta, q.aniso);
  const tl = new THREE.DataTexture(lv, S, S); tl.generateMipmaps = true; tl.minFilter = THREE.LinearMipmapLinearFilter; fin(tl, 2); const ts = new THREE.DataTexture(new Uint8Array(sk.data.buffer, sk.data.byteOffset, sk.data.length), sk.width, sk.height); ts.colorSpace = THREE.SRGBColorSpace; ts.wrapS = THREE.RepeatWrapping; ts.minFilter = THREE.LinearFilter; fin(ts);
  return { tP: { value: ta }, tLeaf: { value: tl }, tSky: { value: ts } };
}
export const lambert = (o = {}) => { const m = new THREE.MeshLambertMaterial(o); m.shadowSide = THREE.FrontSide; return m; };
// The one material of the harbor, painted: a brushed layer, its tint made fresher, and dapples of leaf shade on open ground.
export function paintedSurface(tex) {
  return toon(lambert(), { key: 'surf', uniforms: { tP: tex.tP }, vPars: 'attribute vec4 tint,surf; varying vec2 vU; varying vec4 vT; varying vec3 vS; flat varying int vL; varying float vNr;',
    vert: 'vU=uv; vS=surf.yzw; vL=int(surf.x*255.+.5); { vec3 t=pow(tint.rgb,vec3(.80)); float l=dot(t,vec3(.3,.5,.2)); vT=vec4(clamp(mix(vec3(l),t,1.22),0.,1.),tint.a); } vNr=0.;\n#ifdef USE_INSTANCING\nvNr=1.;\n#endif\n',
    fPars: '', first: `if(vNr>.5&&uNear>0.&&abs(vW.x-uCam.x)<.85&&vW.y>.14){ float nd=distance(vW,uCam); if(smoothstep(uNear-.75,uNear-.15,nd)<=ign(gl_FragCoord.xy)*.98+.01) discard; } vec4 a4=texture(tP,vec3(vU,float(vL))); if(vL==13&&a4.a<.45) discard; aoK=vT.a; glow=max(0.,vS.z*2.-1.)*1.6;`,
    albedo: `{ vec3 gp=vW-vec3(0.,0.,uOrigin); vec3 t=vL==18?vec3(1.):vT.rgb; if(vL==14||vL==3||vL==0) t=mix(t,vec3(1.),.5); vec3 c=a4.rgb*t; float big=vn2(gp.xz*.42+gp.y*.5)*.6+vn2(gp.xz*1.5+gp.y*1.7+7.)*.4; c*=mix(vec3(.90,.92,.98),vec3(1.09,1.05,.98),smoothstep(.25,.75,big)); c=mix(c,c*vec3(.86,.90,.80),smoothstep(.35,.0,vW.y+.2*big)*step(.02,vW.y)*.6); diffuseColor.rgb=c; }`,
    final: 'if(vS.x>.15){ float h=dot(Nw,normalize(uSun+normalize(uCam-vW))); outgoingLight+=vec3(.30,.30,.26)*smoothstep(.962,.972,h+br*.01)*vS.x*gS; } if(Nw.y>.8&&vW.y<.02&&vL!=2){ float dp=smoothstep(.55,.66,vn2(vec2(vW.x,vW.z-uOrigin)*1.35+vec2(sin(uTime*.6)*.06,0.))*.6+vn2(vec2(vW.x,vW.z-uOrigin)*3.4)*.4)*smoothstep(.50,.70,vn2(vec2(vW.x,vW.z-uOrigin)*.16+3.)); outgoingLight=mix(outgoingLight,wash(diffuseColor.rgb,0.,1.,1.),dp*.55*(1.-uPaintIn)); }',
    raw: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tP; varying float vNr; varying vec2 vU; varying vec4 vT; varying vec3 vS; flat varying int vL;\n'); } });
}
const flats = new Map(); export const flat = (hex) => { if (!flats.has(hex)) flats.set(hex, toon(lambert({ color: hex, side: THREE.DoubleSide }), { key: 'flat' })); return flats.get(hex); };
export const paintedGlass = () => toon(lambert(), { key: 'glass', albedo: 'float a=vW.y*.8-(vW.z-uOrigin)*1.1+vW.x; float st=smoothstep(.06,.09,abs(fract(a*.55)-.5))*1.; float st2=smoothstep(.02,.04,abs(fract(a*.55+.2)-.5)); diffuseColor.rgb=mix(vec3(.80,.93,.98),mix(vec3(.13,.34,.48),vec3(.24,.52,.64),smoothstep(-.5,1.4,vW.y*.4+vn2(vW.zy*1.3)-.6)),min(st,st2));' });
export function paintedFish() { // clean silver and blue with inked edges, so a line of them reads from far off
  return toon(lambert({ side: THREE.DoubleSide }), { key: 'fish', soft: 0.2, bias: -0.2, vPars: 'varying vec2 vU;', vert: 'vU=uv; { float ph=uTime*13.+float(gl_InstanceID)*2.1; float tl=smoothstep(.06,-.2,position.z); transformed.x+=sin(ph+position.z*16.)*.022*tl; }', raw: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;'); },
    albedo: 'float t=vU.x,b=vU.y; vec3 c; if(b>1.5) c=vec3(.10,.38,.58); else { float bk=smoothstep(.50,.54,b+.02*sin(t*40.)); float bar=smoothstep(.45,.55,sin(t*62.)*.5+.5); c=mix(mix(vec3(.96,.97,.93),vec3(.72,.88,.95),smoothstep(.30,.48,b)),mix(vec3(.10,.46,.72),vec3(.03,.20,.42),bar),bk); vec2 e=vec2((t-.085)*2.6,(b-.56)*.75); float r=length(e); c=mix(c,vec3(1.),smoothstep(.050,.044,r)); c=mix(c,vec3(.02,.03,.06),smoothstep(.028,.023,r)); }  diffuseColor.rgb=c;',
    final: '{ float nv=abs(dot(geometryNormal,geometryViewDir)); outgoingLight=mix(vec3(.03,.10,.22),outgoingLight,smoothstep(.10,.30,nv)); outgoingLight+=diffuseColor.rgb*.16; }' });
}
const SKYT = /* glsl */`uniform sampler2D tSky; uniform float uSkyA; vec3 skyAt(vec3 d,float hz){ float e=asin(clamp(d.y,-1.,1.))*57.29578, a=atan(d.x,-d.z)*57.29578; vec3 c=textureLod(tSky,vec2(a/180.+.5,1.-clamp(e,hz,44.8)/45.),0.).rgb; return mix(c,vec3(.028,.196,.564),smoothstep(38.,60.,e)); }`;
export function paintedSky(tex) { // follows the camera like the other sky
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, tSky: tex.tSky }, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; gl_Position.z=p.w*.99999; }',
    fragmentShader: `varying vec3 vD; ${SKYT} void main(){ gl_FragColor=vec4(skyAt(normalize(vD),.05),1.); }` });
}
export function paintedWater(tex) { // blue-green bands, the clouds upside down in long strokes, white crests and a line of foam at the wall
  return new THREE.ShaderMaterial({ uniforms: { ...U, uPaintIn: IN, tSky: tex.tSky }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform float uTime,uOrigin; uniform vec3 uCam; ${NOISE}${TONE}${SKYT}
      void main(){ vec2 p=vW.xz-vec2(0.,uOrigin); vec3 V=vW-uCam; float d=length(V); vec3 D=V/d; float lod=clamp(8./d,.05,1.); vec2 q=p*vec2(.55,1.5)*max(lod,.12);
        float a=vn2(q+vec2(uTime*.10,uTime*.16)), b=vn2(q*2.7+vec2(-uTime*.22,uTime*.18)+a); float w=a*.6+b*.4; vec3 deep=vec3(.030,.26,.42), mid=vec3(.055,.43,.55), lite=vec3(.17,.64,.68); vec3 c=mix(deep,mid,smoothstep(.36,.44,w)); c=mix(c,lite,smoothstep(.60,.66,w)*.75); float sh=smoothstep(9.,2.8,p.x)*step(2.,p.x); c=mix(c,vec3(.22,.70,.66),sh*.45);
        vec3 R=vec3(D.x,abs(D.y)+.015+(w-.5)*.10,D.z); float F=pow(1.-clamp(-D.y,0.,1.),4.); c=mix(c,skyAt(normalize(R),1.6)*vec3(.80,.94,1.),F*.62);
        float cr=smoothstep(.030,.0,abs(b-.62-.05*sin(p.x*.7)))*smoothstep(.52,.62,a); c=mix(c,vec3(.93,.99,1.),cr*.85*smoothstep(160.,20.,d)); float sp=step(.988,h12(floor(p*vec2(2.2,5.)*max(lod,.1)+vec2(0.,floor(uTime*1.7)))))*smoothstep(14.,60.,d)*smoothstep(400.,120.,d); c=mix(c,vec3(1.),sp*.7);
        float e=2.96+.10*sin(p.y*1.7+uTime*1.1)+.08*sin(p.y*4.1-uTime*.8); c=mix(c,vec3(.95,1.,.98),max(smoothstep(.12,.06,abs(p.x-e)),smoothstep(.05,.02,abs(p.x-e-.34-.12*vn2(vec2(p.y*2.,uTime*.4))))*.7));
        c=veil(c,d*.55); gl_FragColor=vec4(c*mix(1.,.75,uPaintIn),1.); }` });
}
// Leaves, grass and flowers: small cards that turn to the camera but take their light from the round shape they belong to.
export function leafMaterial(tex) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uPaintIn: IN, tLeaf: tex.tLeaf }, vertexShader: `attribute vec4 card,tone; varying vec2 vU; varying vec4 vC; varying vec3 vN,vW; flat varying int vH; uniform float uTime,uOrigin; ${NOISE}
      void main(){ vec3 w=(modelMatrix*vec4(position,1.)).xyz; float kind=floor(card.z+.01); vec2 cn=card.xy; vec3 N=normal; vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); if(kind>.5&&kind<2.5){ X=normalize(vec3(X.x,0.,X.z)); Y=vec3(0.,1.,0.); } if(kind>2.5){ X=normalize(cross(vec3(0.,1.,0.),N)); Y=cross(N,X); }
        vec2 ps=vec2(w.x,w.z-uOrigin); float gust=vn2(ps*.22+vec2(uTime*.55,uTime*.2)); float sw=(sin(uTime*2.1+ps.x*1.3+ps.y*.9+card.w*20.)*.5+gust*1.6-.4)*tone.z; float tp=kind>.5&&kind<2.5?max(0.,cn.y):1.; w+=X*cn.x+Y*cn.y; w.x+=sw*tp; w.y-=abs(sw)*tp*.2; vec2 s=sign(cn); if(kind>.5&&kind<2.5) s=vec2(sign(cn.x),cn.y>.001?1.:-1.); vec2 cell=vec2(mod(kind,2.),floor(kind/2.)); float fl=fract(card.w*7.)>.5?-1.:1.; vU=(cell+vec2(s.x*fl*.485+.5,.5-s.y*.485))*.5; vC=vec4(tone.x,tone.w,fract(card.w*13.),0.); vH=int(tone.y+.5); vN=N; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying vec3 vN,vW; flat varying int vH; uniform sampler2D tLeaf; uniform vec3 uSun,uCam; ${NOISE}${TONE}
      void main(){ vec4 t=texture2D(tLeaf,vU); float d=length(vW-uCam); if(t.a<mix(.5,.32,smoothstep(8.,40.,d))) discard; float k=dot(normalize(vN),uSun)*.5+.5; k=k*.62+t.r*.42+vC.x*.22-.16+(vC.z-.5)*.10; int g=vH-(vH/4)*4;
        vec3 a,b,c; if(g==0){ a=vec3(.035,.17,.10); b=vec3(.11,.36,.10); c=vec3(.42,.63,.13); } else if(g==1){ a=vec3(.02,.13,.11); b=vec3(.055,.27,.13); c=vec3(.23,.48,.17); } else if(g==2){ a=vec3(.08,.24,.08); b=vec3(.24,.47,.09); c=vec3(.62,.75,.20); } else { a=vec3(.26,.08,.12); b=vec3(.80,.34,.42); c=vec3(1.,.72,.74); }
        vec3 o=mix(a,b,smoothstep(.34,.44,k)); o=mix(o,c,smoothstep(.62,.74,k)); if(t.g>.35){ int f=vH/4; vec3 p=f==0?vec3(.92,.10,.07):f==1?vec3(1.,.72,.06):f==2?vec3(.98,.97,.90):f==3?vec3(.95,.42,.55):vec3(.28,.36,.88); o=t.g>.75?p*mix(vec3(.62,.60,.80),vec3(1.),smoothstep(.72,.86,t.r)):vec3(1.,.80,.20); } o*=mix(vec3(.45,.55,.66),vec3(1.06,1.02,.94),vC.y); o*=mix(1.,.72,uPaintIn); gl_FragColor=vec4(veil(o,d),1.); }` });
}
