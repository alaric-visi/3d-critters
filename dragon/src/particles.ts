/**
 * PARTICLES
 * Soft puffs of smoke and dust, tongues of flame, and sparks. All are flat cards facing the viewer, drawn at half
 * size with the clouds, fading out where they meet something solid.
 */
import * as THREE from 'three';
import { SUN_DIR, uTime } from './scene';
import { uShapes } from './sky';
import { lerp, V3 } from './utils';
import { DEPTH_GLSL, depthUniforms, vapours } from './view';

export interface Particle {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  size: number;
  /** 0 when new, 1 when gone. */
  age: number;
  life: number;
  opacity: number;
  colour: readonly [number, number, number];
  seed: number;
  /** Has already struck the boulder. */
  struck: boolean;
}
type Colour = Particle['colour'];

/** Where fire is lighting the smoke from, in the world, and how strongly. */
export const uFire = { value: new THREE.Vector4() };

const VERTEX = `
attribute vec4 aPlace, aMotion, aLook;
varying vec2 vCard;
varying vec4 vLook;
varying float vAge, vSeed, vDistance, vSize;
varying vec3 vToFire;
uniform vec4 uFire;
void main() {
  vCard = position.xy * 2.0;
  vLook = aLook;
  vAge = aMotion.w;
  vSeed = fract(aPlace.w * 91.7 + float(gl_InstanceID) * 0.618);
  vec4 view = viewMatrix * vec4(aPlace.xyz, 1.0);
  vec2 along = (viewMatrix * vec4(aMotion.xyz, 0.0)).xy;
  float speed = length(along);
#ifdef STREAK
  along = speed > 0.01 ? along / speed : vec2(0.0, 1.0);
  float stretch = 1.0 + min(speed * STREAK, 2.4);
  vec2 corner = (along * vCard.y * stretch + vec2(along.y, -along.x) * vCard.x) * 0.5;
#else
  float turn = vSeed * 6.283 + vAge * (vSeed - 0.5) * 2.0;
  vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vCard * 0.5;
  vCard = corner * 2.0;
#endif
  vSize = aPlace.w;
  view.xy += corner * aPlace.w;
  vToFire = (viewMatrix * vec4(uFire.xyz, 1.0)).xyz - view.xyz;
  vDistance = -view.z;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT_HEAD = `
${DEPTH_GLSL}
uniform sampler2D uShapes;
uniform vec3 uSunView;
uniform vec4 uFire;
uniform float uTime;
varying vec2 vCard;
varying vec4 vLook;
varying float vAge, vSeed, vDistance, vSize;
varying vec3 vToFire;
`;
/** 0 behind something solid, rising to 1 well in front of it. */
const FADE = 'float fade = clamp((distanceAt(gl_FragCoord.xy * pixel) - vDistance) / (0.25 * vSize + 0.02), 0.0, 1.0) * smoothstep(0.3, 1.2, vDistance);';

const PUFF = `
  float r = length(vCard);
  if (r > 1.0) discard;
  ${FADE}
  vec2 q = vCard * 0.13 + vec2(vSeed, vSeed * 3.7) + vec2(0.0, -uTime * 0.012);
  float billow = texture2D(uShapes, q).g * 0.65 + texture2D(uShapes, q * 2.3).g * 0.35;
  float body = smoothstep(0.0, 0.75, (1.0 - r * r) - (1.0 - billow) * (0.5 + 0.5 * vAge));
  float a = vLook.a * body * fade;
  vec3 n = normalize(vec3(vCard + (billow - 0.5) * 0.9, 0.55 + billow * 0.5));
  float sun = 0.5 + 0.5 * dot(n, uSunView);
  vec3 light = vec3(1.7, 0.8, 0.42) * sun * sun + vec3(0.3, 0.25, 0.42) * (0.55 + 0.45 * n.y);
  float d2 = dot(vToFire, vToFire);
  light += vec3(6.0, 1.7, 0.35) * uFire.w * (0.35 + 0.65 * max(0.0, dot(n, vToFire * inversesqrt(d2 + 1e-4)))) / (1.0 + d2 * 1.6);
  gl_FragColor = vec4(vLook.rgb * light * (0.55 + 0.6 * billow) * a, a);`;

const FLAME = `
  float r = length(vCard);
  if (r > 1.0) discard;
  ${FADE}
  vec2 q = vCard * vec2(0.13, 0.1) + vec2(vSeed * 5.1, vSeed * 2.3 - uTime * 0.16);
  float lick = texture2D(uShapes, q).g * 0.6 + texture2D(uShapes, q * 2.2 + 0.3).b * 0.55;
  float body = clamp((1.0 - r * r) * 1.5 - (1.05 - lick) * (0.55 + 1.25 * vAge), 0.0, 1.0);
  // Hottest in the middle and when new: white-gold, then orange, then a sooty red.
  float heat = body * (1.15 - vAge);
  vec3 c = vec3(3.6, 0.5, 0.05) * smoothstep(0.02, 0.4, heat) + vec3(2.6, 1.9, 0.25) * smoothstep(0.25, 0.75, heat) + vec3(1.2, 1.6, 1.5) * smoothstep(0.6, 1.0, heat);
  float a = body * vLook.a * fade;
  gl_FragColor = vec4(c * a * 0.34, a * 0.3);`;

const SPARK = `
  float r = length(vCard);
  if (r > 1.0) discard;
  ${FADE}
  float cool = vAge * vAge;
  vec3 c = mix(vec3(14.0, 6.0, 1.4), vec3(5.0, 0.5, 0.03), cool) * (0.6 + 0.4 * sin(uTime * 30.0 + vSeed * 60.0));
  gl_FragColor = vec4(c * smoothstep(1.0, 0.0, r) * (1.0 - cool) * fade, 0.0);`;

const uSunView = { value: V3() };

class Pool {
  readonly particles: Particle[] = [];
  private place: THREE.InstancedBufferAttribute;
  private motion: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private geometry = new THREE.InstancedBufferGeometry();

  constructor(
    private capacity: number,
    body: string,
    /** How far fast ones are drawn out. */
    streak = 0,
  ) {
    const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    [this.place, this.motion, this.look] = [attribute(), attribute(), attribute()] as THREE.InstancedBufferAttribute[];
    const card = new THREE.PlaneGeometry(1, 1);
    this.geometry.setIndex(card.index);
    this.geometry.setAttribute('position', card.attributes.position);
    this.geometry.setAttribute('aPlace', this.place);
    this.geometry.setAttribute('aMotion', this.motion);
    this.geometry.setAttribute('aLook', this.look);
    const mesh = new THREE.Mesh(
      this.geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        // Colour arrives multiplied by opacity, so one blend serves both smoke, which hides, and fire, which adds.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        defines: streak ? { STREAK: streak.toFixed(3) } : {},
        uniforms: { ...depthUniforms, uShapes, uTime, uFire, uSunView },
        vertexShader: VERTEX,
        fragmentShader: `${FRAGMENT_HEAD}\nvoid main() {${body}}`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.onBeforeRender = (_r, _s, camera) => uSunView.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
    vapours.add(mesh);
  }

  /** When full, the oldest makes way. */
  emit(at: THREE.Vector3, velocity: THREE.Vector3, size: number, life: number, colour: Colour = [1, 1, 1]) {
    if (this.particles.length >= this.capacity) this.particles.shift();
    this.particles.push({ at: at.clone(), velocity: velocity.clone(), size, age: 0, life, opacity: 0, colour, seed: Math.random(), struck: false });
  }

  update(dt: number, step: (p: Particle, dt: number) => void) {
    let live = 0;
    for (const p of this.particles) {
      p.age += dt / p.life;
      if (p.age >= 1) continue;
      step(p, dt);
      p.at.addScaledVector(p.velocity, dt);
      this.place.setXYZW(live, p.at.x, p.at.y, p.at.z, p.size);
      this.motion.setXYZW(live, p.velocity.x, p.velocity.y, p.velocity.z, p.age);
      this.look.setXYZW(live, ...p.colour, p.opacity);
      this.particles[live++] = p;
    }
    this.particles.length = live;
    this.geometry.instanceCount = live;
    [this.place, this.motion, this.look].forEach((a) => (a.needsUpdate = true));
  }
}

export const dust = new Pool(700, PUFF);
export const smoke = new Pool(500, PUFF);
export const fire = new Pool(900, FLAME, 0.11);
export const sparks = new Pool(260, SPARK, 0.5);

/** Slows by a fraction of its speed each second. */
export const drag = (p: Particle, dt: number, sideways: number, upwards: number) => {
  p.velocity.x *= 1 - dt * sideways;
  p.velocity.z *= 1 - dt * sideways;
  p.velocity.y *= 1 - dt * upwards;
};
/** Opacity that rises quickly, then fades with age. */
export const comeAndGo = (age: number, peak: number, onset: number) => lerp(peak, 0, age) * Math.min(1, age * onset);
