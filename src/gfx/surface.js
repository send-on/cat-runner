import * as THREE from 'three';

// Values every material and pass shares.
export const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
  uSun: { value: new THREE.Vector3(0.52, 0.3, -0.8).normalize() }, uSunC: { value: new THREE.Color(1, 0.72, 0.46) },
  // haze: density at sea level, how fast it thins with height, sun glow in it, base height
  uNear: { value: 0 }, // obstacles closer than this fade out, so none blocks the view of the cat
  uFog: { value: new THREE.Vector4(0.0095, 0.13, 1.0, 0) },
  uFogA: { value: new THREE.Color(0.44, 0.5, 0.6) }, uFogB: { value: new THREE.Color(1.5, 0.92, 0.55) },
  uZen: { value: new THREE.Color(0.12, 0.25, 0.52) },
  uFar: { value: 40 }, // where the shadow map ends
  uPaint: { value: 0 }, // 1 in the hand-painted style
  uIn: { value: 0 }, // how far the cat is under a roof
  uOrigin: { value: 0 }, // distance already run when the world was last re-centred
};
const ROOF0 = { value: 0 };
export const NOISE = /* glsl */`
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float ok1(float c){ return (c>=0.&&c<5000.)?min(c,90.):0.; } vec3 ok3(vec3 c){ return vec3(ok1(c.r),ok1(c.g),ok1(c.b)); }
`;
// Sunrise sky without clouds, shared by the dome, the haze and the light probe.
export const SKY = /* glsl */`
uniform vec3 uSun,uSunC,uFogA,uFogB,uZen;
vec3 skyBase(vec3 d){
  float s=max(dot(d,uSun),0.), y=max(d.y,0.); float hz=exp(-y*5.5);
  vec3 c=mix(uZen,uFogA*1.18,hz); c=mix(c,vec3(.98,.62,.42),exp(-y*9.)*(.28+.5*pow(s,2.)));
  c+=uFogB*(pow(s,6.)*.32+pow(s,48.)*.55)*(.35+.65*hz); return c; }
vec3 hazeCol(vec3 d){ float s=max(dot(d,uSun),0.); return mix(uFogA,uFogB,pow(s,5.)*.62+.08*s); }`;
export const FOG = /* glsl */`
uniform vec4 uFog;
// exponential height fog, integrated along the view ray
float fogAmt(vec3 a, vec3 b){ vec3 d=b-a; float l=length(d), k=uFog.y, ya=max(a.y-uFog.w,-.5); float t=k*d.y; float f=abs(t)>1e-3?(1.-exp(-t))/t:1.; return 1.-exp(-uFog.x*exp(-k*ya)*f*l); }`;

// Extends a three.js material with the shared haze, finer light and my own surface code.
export function lit(mat, o = {}) {
  const { vPars = '', vert = '', vEnd = '', fPars = '', first = '', albedo = '', rough = '', normal = '', emissive = '', light = '', after = '', ao = '', uniforms = {}, key = '', fog = true } = o;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uRoof: ROOF0 }, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; uniform vec3 uCam;\n${vPars}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`)
      .replace('#include <project_vertex>', `${vEnd}\n#include <project_vertex>\n{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\nvW=(modelMatrix*w4).xyz; }`);
    let L = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunK();').replace('getSunLightInfo( sunLight, directLight );', 'getSunLightInfo( sunLight, directLight ); directLight.color*=sunK();'); if (light) L = light + '\n' + L;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime,uIn,uFar,uRoof; uniform vec3 uCam;\n${NOISE}${SKY}${FOG}
float sunK(){ float d=length(vW-uCam); return mix(1.,.06,max(uRoof,uIn)*smoothstep(uFar*.62,uFar*.92,d))*(.80+.20*smoothstep(.35,.6,vn2(vW.xz*.045+uTime*.02))); }`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${fPars}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nfloat wet=0.,refl=0.;\n${first}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${albedo}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.metal || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`)
      .replace('#include <lights_fragment_begin>', L)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${ao}`)
      .replace('#include <opaque_fragment>', `${after}\n#include <opaque_fragment>\n${fog ? '{ vec3 vd=vW-uCam; float fa=fogAmt(uCam,vW); gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeCol(normalize(vd))*mix(1.,.45,uIn),fa); refl*=1.-fa; }' : ''} gl_FragColor.rgb=ok3(gl_FragColor.rgb);\n#ifdef OPAQUE\ngl_FragColor.a=1.-clamp(refl,0.,.98);\n#endif`);
    if (o.raw) o.raw(s);
  };
  const k = 'mr|' + key + '|' + [vPars, vert, vEnd, fPars, first, albedo, rough, normal, emissive, light, after, ao, o.metal || '', o.vNormal || ''].map((x) => x.length).join(',') + fog;
  mat.customProgramCacheKey = () => k; return mat;
}
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null); quad.frustumCulled = false;
const qs = new THREE.Scene(), qc = new THREE.Camera(); qs.add(quad); qs.matrixWorldAutoUpdate = false;
// One full-screen pass.
export const pass = (frag, uniforms = {}, opts = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...U, ...uniforms }, ...opts,
  vertexShader: 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;\nuniform float uTime;\n${NOISE}\nin vec2 vUv; layout(location=0) out vec4 o;\n${frag}` });
export function draw(r, mat, target) { quad.material = mat; const a = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(qs, qc); r.autoClear = a; }
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
