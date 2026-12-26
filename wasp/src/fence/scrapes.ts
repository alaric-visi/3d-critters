/** Scrape marks: a map of the top of the rail, held and painted on the graphics chip. */
import * as THREE from 'three';
import { ANISO, renderer } from '../scene';
import { V3, clamp, glsl, makeRng } from '../utils';
import { RAIL } from './shape';

const { rr } = makeRng(818);
const target = new THREE.WebGLRenderTarget(384, 1536, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
/** Red: how fresh the wood is. */
export const SCRAPE_MAP = target.texture;
SCRAPE_MAP.anisotropy = ANISO;

/** Bite mark, across and along the rail. */
const BITE = { across: 0.085, along: 0.075 };
const stage = new THREE.Scene();
const above = new THREE.OrthographicCamera(-RAIL.half, RAIL.half, RAIL.long / 2, -RAIL.long / 2, -1, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
quad.frustumCulled = false;
stage.add(quad);

const paint = (body: string, options: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    uniforms: { strength: { value: 0 } },
    vertexShader: 'varying vec2 vAt; varying vec2 vSpot; void main() { vAt = uv * 2.0 - 1.0; vec4 p = modelMatrix * vec4(position, 1.0); vSpot = p.xy; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float strength; varying vec2 vAt; varying vec2 vSpot; void main() { ${body} }`,
    ...options,
  });
/** Ragged along the fibres, so that repeated bites leave a streaky trail. */
const bite = paint(
  `float fibre = 0.55 + 0.45 * sin(vSpot.x * 410.0 + 2.0 * sin(vSpot.y * 21.0)) * sin(vSpot.x * 173.0 + 1.3);
   float edge = smoothstep(1.0, 0.45, length(vAt * vec2(1.0, 0.85)) + 0.3 * (1.0 - fibre));
   gl_FragColor = vec4(edge * strength * (0.5 + 0.5 * fibre), 0.0, 0.0, 1.0);`,
  { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor },
);
/** Multiplies everything there by a little less than one. */
const fade = paint('gl_FragColor = vec4(vec3(strength), 1.0);', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });

function draw(material: THREE.ShaderMaterial, strength: number) {
  material.uniforms.strength.value = strength;
  quad.material = material;
  const { autoClear } = renderer;
  renderer.autoClear = false;
  renderer.setRenderTarget(target);
  renderer.render(stage, above);
  renderer.setRenderTarget(null);
  renderer.autoClear = autoClear;
}

/** One frame's bite, at a place in the world, by a mouth facing `yaw`. */
export function scrape(at: THREE.Vector3, yaw: number, strength = 0.16) {
  quad.position.set(clamp(at.x, -RAIL.half, RAIL.half), at.z, 0);
  quad.rotation.z = -yaw;
  quad.scale.set(BITE.across, BITE.along, 1);
  draw(bite, strength);
}
/** Marks grow grey with time. Called after each visit, so that the rail never ends up scraped all over. */
export function weather() {
  quad.position.set(0, 0, 0);
  quad.rotation.z = 0;
  quad.scale.set(2 * RAIL.half, RAIL.long, 1);
  draw(fade, 0.82);
}

// Work from earlier visits.
renderer.setRenderTarget(target);
renderer.setClearColor(0x000000, 1);
renderer.clear();
renderer.setRenderTarget(null);
for (let i = 0; i < 9; i++) {
  const [x, z, long, yaw] = [rr(-0.7, 0.7), rr(-4, 4), rr(0.2, 0.75), rr(-0.25, 0.25)];
  const age = rr(0.03, 0.12);
  for (let d = 0; d < long; d += 0.012) scrape(V3(x + Math.sin(yaw) * d + 0.004 * Math.sin(d * 40), 0, z + Math.cos(yaw) * d), yaw, age);
}
/** For the shader that reads the map. */
export const SCRAPE_GLSL = `vec2 scrapeSpot(vec2 xz) { return vec2(xz.x / ${glsl(2 * RAIL.half)} + 0.5, 0.5 - xz.y / ${glsl(-RAIL.long)}); }`;
