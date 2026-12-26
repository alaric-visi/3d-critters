/**
 * SKIN
 * Clear, wrinkled cuticle over a lit body cavity. The far wall is drawn solid, then the organs, then the near wall
 * over them, so the animal looks see-through without the leaf showing through it.
 */
import * as THREE from 'three';
import { LAYER, scene } from '../scene';
import { after, surface } from '../surface';
import { glsl } from '../utils';
import { uLevel } from '../world';
import { EYE, skinGeometry } from './form';
import { uTone, uTun } from './motion';
import { skinned } from './rig';

const GRID_STEP = 0.018;

/** Deep creases gather in the skin as it dries. The same sums give the shape and its slope. */
const CREASE_GLSL = `
uniform float uTun;
float creasePhase(vec3 p) { return p.z * 27.0 + 1.9 * sin(p.x * 5.0 + p.z * 2.0) + 1.7 * sin(p.y * 6.0 - p.z * 3.0) + 1.1 * sin(p.z * 8.0 + p.y * 3.0); }
/** Some creases are deep and some barely there. */
float creaseDepth(vec3 p) { return 0.72 + 0.4 * sin(p.z * 11.0 + 2.0 * p.x) * sin(p.y * 5.0 + p.z * 4.0 + 1.0); }
`;
const VERTEX_HEAD = `${CREASE_GLSL} uniform float uTone; attribute vec3 aSkin;\n`;
const VERTEX_SHAPE = `
  float loose = 1.0 - aSkin.y;
  transformed += normal * loose * 0.012 * uTone * sin(position.z * 2.2);
  if (uTun > 0.0) transformed -= normal * loose * uTun * 0.042 * creaseDepth(position) * (0.5 + 0.5 * sin(creasePhase(position)));`;

const HEAD = `${CREASE_GLSL}
uniform float uLevel;
vec3 weights;
/** Relief laid on from three sides. Returns its slope at rest; \`tone\` gains openness and mottling. */
vec3 relief(float scale, float share, inout vec2 tone) {
  vec4 a = texture2D(uRelief, vRest.zy * scale), b = texture2D(uRelief, vRest.zx * scale + 0.37), c = texture2D(uRelief, vRest.xy * scale + 0.71);
  tone += share * (weights.x * a.ba + weights.y * b.ba + weights.z * c.ba);
  a = a * 2.0 - 1.0; b = b * 2.0 - 1.0; c = c * 2.0 - 1.0;
  return weights.x * vec3(0.0, a.y, a.x) + weights.y * vec3(b.y, 0.0, b.x) + weights.z * vec3(c.x, c.y, 0.0);
}
`;

/** Both walls. The far one is seen dimly, through the near one, so it is simpler. */
const PAINT = `
vec3 rest = normalize(vRestNormal);
weights = pow(abs(rest), vec3(4.0));
weights /= weights.x + weights.y + weights.z;
vec2 tone = vec2(0.0), broad = texture2D(uRelief, vRest.zx * 0.45 + vRest.y * vec2(0.13, 0.31)).ba;
#ifdef FAR_WALL
vec3 slope = 0.5 * relief(2.1, 1.0, tone);
#else
vec3 slope = 0.5 * relief(2.1, 0.55, tone) + 0.24 * relief(5.3, 0.45, tone);
#endif
float body = 1.0 - vSkin.y;
open = (0.3 + 0.7 * smoothstep(0.05, 0.85, vSkin.x)) * (0.72 + 0.28 * smoothstep(0.2, 0.62, tone.x));
// Skin bunches into fine rings where it folds, and everywhere as it dries.
float bunched = saturate(1.35 - 1.5 * vSkin.x) * body + 0.35 * uTun;
slope.z += 0.42 * bunched * cos(vRest.z * 88.0 + 7.0 * broad.y + 2.0 * tone.y + 6.0 * vRest.x * vRest.x);
if (uTun > 0.0) {
  float crease = creasePhase(vRest), deep = body * uTun * creaseDepth(vRest);
  slope.z -= 0.62 * deep * cos(crease);
  open *= 1.0 - 0.6 * deep * (0.5 + 0.5 * sin(crease));
}
slope -= rest * dot(slope, rest);
normal = normalize(vTurn * normalize(rest - slope));
#ifdef FAR_WALL
normal = -normal;
#endif
facing = saturate(dot(normal, toEye));

// The rainbow edge is a wet, stretched skin's; it goes as the skin shrivels.
float edge = pow(1.0 - facing, 2.2) * (1.0 - 0.85 * uTun);
vec3 amber = mix(vec3(0.34, 0.165, 0.075), vec3(0.44, 0.27, 0.16), tone.y);
// Pigment lies in broken bands across the back.
float back = smoothstep(-0.25, 0.7, vRestNormal.y);
float band = smoothstep(0.42, 0.62, broad.y + 0.16 * sin(vRest.z * 10.9 + 1.2)) * back * body;
own = mix(amber, vec3(0.13, 0.035, 0.03), 0.6 * band) * (0.45 + 0.6 * tone.x);
own = mix(own, vec3(0.23, 0.11, 0.035) * (0.5 + 0.9 * tone.y), 0.82 * uTun);
float hue = uTime * 0.02 + 0.5 + 0.55 * (1.0 - facing) + 0.22 * (broad.y - 0.5) + 0.05 * vRest.z;
vec3 sheen = hueColour(hue, 0.85, 0.55);
own *= mix(vec3(0.5, 0.36, 0.34), vec3(1.0), open);
own = mix(own, sheen, 0.3 * edge + 0.06);
dazzle = 0.42;
rough = 0.46 - 0.12 * tone.x + 0.2 * uTun;
through = 0.4 * (1.0 - 0.5 * uTun);

#ifdef FAR_WALL
own = mix(own, vec3(0.2, 0.095, 0.05), 0.6);
glow = own * (0.16 + 0.1 * tone.y) * (1.0 - uTun);
own *= 0.6;
#else
float wet = smoothstep(0.05, -0.08, vWorld.y - uLevel);
film = mix(0.4, 0.85, wet) * (1.0 - 0.5 * uTun);
glow = own * vec3(0.9, 1.1, 1.1) * caustic(vWorld.xz * 1.6) * 0.3 * wet * saturate(vRestNormal.y + 0.3);
glow += sheen * (0.3 * edge * open * (1.0 - 0.7 * uTun));
cover = 0.6 + 0.4 * edge + 0.2 * band + 0.25 * (1.0 - open) + 0.5 * smoothstep(0.1, 0.8, vSkin.y) - 0.1 * smoothstep(0.55, 0.3, broad.y) * body;
cover = mix(cover, 1.0, smoothstep(0.1, 0.6, uTun));

// The dark inside of the mouth, and two eyespots of black pigment that bulge a little.
float gape = smoothstep(0.066, 0.05, length(vRest.xy)) * smoothstep(1.33, 1.4, vRest.z);
vec3 eye = vec3(sign(vRest.x) * ${glsl(EYE.x)}, ${glsl(EYE.y)}, ${glsl(EYE.z)});
float pupil = smoothstep(0.06, 0.05, length(vRest - eye) + 0.008 * (tone.y - 0.5));
float dark = max(pupil, gape);
normal = normalize(mix(normal, vTurn * normalize(vec3(eye.x, 0.2, 0.18) + 9.0 * (vRest - eye)), pupil));
own = mix(own, vec3(0.006, 0.004, 0.008), dark);
glow *= 1.0 - dark;
through *= 1.0 - dark;
open = mix(open, 1.0, pupil);
dazzle = mix(dazzle, 1.0, pupil);
rough = mix(rough, 0.12, pupil);
film = mix(film, 2.6, pupil);
cover = saturate(max(cover, max(pupil, 0.95 * gape)));
#endif`;

const skinSurface = (far: boolean, settings: THREE.MeshStandardMaterialParameters) =>
  surface(
    {
      varyings: 'varying vec3 vRest, vRestNormal, vSkin, vWorld; varying mat3 vTurn;',
      vertexHead: VERTEX_HEAD,
      shape: VERTEX_SHAPE,
      vertex: 'vRest = position; vRestNormal = normal; vSkin = aSkin; vWorld = transformed; vTurn = normalMatrix * mat3(skinMatrix);',
      head: (far ? '#define FAR_WALL\n' : '') + HEAD,
      paint: PAINT,
      within: far,
      uniforms: { uTun, uTone, uLevel },
    },
    settings,
  );

/** Lays down depth first, so that a leg in front of the body hides it instead of blending with it. */
function depthOnly() {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTun, uTone });
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace(...after('begin_vertex', VERTEX_SHAPE));
  };
  return m;
}

const geometry = skinGeometry(GRID_STEP);
const farWall = skinned(geometry, skinSurface(true, { side: THREE.BackSide }));
const depth = skinned(geometry, depthOnly());
const nearWall = skinned(geometry, skinSurface(false, { transparent: true }));
farWall.castShadow = true;
nearWall.receiveShadow = true;
depth.renderOrder = LAYER.skinDepth;
nearWall.renderOrder = LAYER.skin;
scene.add(farWall, depth, nearWall);
