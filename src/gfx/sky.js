import * as THREE from 'three'; import { U, NOISE, SKY } from './surface.js';
// The sunrise: a dome with lit clouds, and a high dynamic range light probe taken from it.
const CLOUD = /* glsl */`
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*vn2(p); p=mat2(1.62,1.18,-1.18,1.62)*p+3.7; a*=.5; } return s; }
vec3 skyFull(vec3 d){ vec3 c=skyBase(d); if(d.y>.005){ vec2 p=d.xz/(d.y+.09); vec2 w=vec2(uTime*.004,0.);
    float n=fbm(p*vec2(.55,1.25)+w+fbm(p*.7+9.)*.7), n2=fbm(p*vec2(.55,1.25)+w+uSun.xz*.22+fbm(p*.7+9.)*.7); float den=smoothstep(.50,.80,n)*smoothstep(.0,.14,d.y); float th=smoothstep(.5,1.,n2);
    float s=max(dot(d,uSun),0.); vec3 lit=mix(vec3(.80,.66,.66),vec3(2.2,1.45,.98),pow(s,3.)*.75+.15)*(1.12-.75*th); vec3 sh=mix(vec3(.38,.41,.52),vec3(.62,.45,.42),pow(s,2.)); vec3 cc=mix(lit,sh,th*.8); cc+=uFogB*pow(s,20.)*(1.-den)*.6; c=mix(c,cc,den*.86);
    float hi=fbm(p*vec2(1.7,.35)+31.+w*2.); c=mix(c,vec3(1.05,.86,.78)+uFogB*pow(s,8.)*.4,smoothstep(.52,.86,hi)*.38*smoothstep(.05,.3,d.y)*(1.-den)); } return c; }`;
export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...U }, defines: { OCT: 5 },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; gl_Position.z=p.w*.99999; }',
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE}${SKY}${CLOUD} void main(){ vec3 d=normalize(vD); vec3 c=skyFull(vec3(d.x,max(d.y,.0),d.z)); float s=dot(d,uSun); c+=uSunC*(smoothstep(.99945,.99965,s)*60.+pow(max(s,0.),900.)*5.); c=mix(c,hazeCol(d),smoothstep(.10,-.01,d.y)*.72); gl_FragColor=vec4(ok3(c),1.); }` }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}
// IBL: the sky, a hazy sun disc wide enough to filter cleanly, dark buildings, bright water and the bounce off the ground.
export function makeProbe(r, { ground = [0.2, 0.17, 0.14], indoor = 0 } = {}) {
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U, uG: { value: new THREE.Vector3(...ground) }, uK: { value: indoor } }, defines: { OCT: 4 }, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform float uTime,uK; uniform vec3 uG; ${NOISE}${SKY}${CLOUD} void main(){ vec3 d=normalize(vD); vec3 c; if(d.y>0.){ c=skyFull(d); c+=uSunC*smoothstep(.985,.998,dot(d,uSun))*9.; float a=atan(d.x,-d.z); float bl=smoothstep(.02,-.02,d.y-(.20+.10*step(.5,fract(a*3.1))+.05*step(.5,fract(a*7.3))))*smoothstep(.15,-.15,d.x+.25); c=mix(c,vec3(.10,.075,.06)+.06*vn2(vec2(a*20.,d.y*40.)),bl); }
      else { vec3 h=vec3(d.x,-d.y,d.z); float w=smoothstep(.1,.4,d.x)*smoothstep(-.55,-.05,d.y); c=mix(uG*(.7+.5*max(dot(normalize(vec3(d.x,.3,d.z)),uSun),0.)),skyBase(h)*.6,w*.8); }
      if(uK>.5){ float st=step(.82,fract(d.z*2.6/max(d.y,.2)))*step(.35,d.y); c=mix(vec3(.09,.075,.062),skyFull(d)*1.6,st); if(d.y<0.) c=vec3(.10,.085,.07); }
      gl_FragColor=vec4(ok3(c),1.); }` }))); 
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0, 0.1, 100); g.dispose(); return t.texture;
}
