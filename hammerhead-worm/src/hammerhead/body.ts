/** The hammerhead's skin: five dark stripes on wet, iridescent slime, a collar, and a pale creeping sole. */
import { merge } from '../geometry';
import { wearBeads } from '../garden/drops';
import { scene } from '../scene';
import { Spine } from '../spine';
import { SLIMY } from '../textures';
import { HUE_GLSL, wet } from '../wet';
import { LENGTH, beadSpots, eyeGeometry, eyeSpots, skinGeometry } from './form';

export const body = new Spine(96, LENGTH);

/**
 * Edges ripple; the fan-shaped head flutters, and spreads when `uMood.x` says it has found a scent. It narrows as
 * it climbs over prey: `uMood.y`.
 */
const RIPPLE = `
  float rim = aAcross * aAcross * aAcross * aAcross;
  float fan = 1.0 - smoothstep(0.24, 0.44, p.z);
  float wave = p.z * 11.0 - uTime * 2.6 + aAcross * 1.4;
  p.y += rim * (1.0 - fan) * 0.011 * (1.0 + sin(wave));
  n.z -= rim * (1.0 - fan) * 0.12 * cos(wave);
  p.y += rim * fan * (0.016 * (1.0 + sin(uTime * 1.9 + aAcross * 2.0)) + 0.008 * (1.0 + sin(uTime * 3.7 + p.z * 26.0 + aAcross)));
  p.x *= 1.0 + fan * (0.045 * sin(uTime * 1.3) + 0.09 * uMood.x - 0.3 * uMood.y);
  p.z += fan * rim * (0.03 * sin(uTime * 1.7 + aAcross) - 0.05 * uMood.x);
  n = normalize(n);`;

const RELIEF = `
vec4 bump = texture2D(uRelief, vPlace * 2.7);
vec4 broad = texture2D(uRelief, vPlace * vec2(1.1, 0.6) + 0.37);
slope = slopeOf(bump) * 0.26 + slopeOf(broad) * 0.12;
open = 0.62 + 0.38 * smoothstep(0.15, 0.6, bump.b);
// Skin gathers into folds wherever it is squeezed.
float squeeze = smoothstep(0.03, 0.3, vFlex) * (1.0 - vEye);
float fold = vPlace.y * 170.0 + broad.a * 16.0 + bump.a * 3.0;
slope.y += cos(fold) * 0.3 * squeeze;
open *= 1.0 - 0.25 * squeeze * (0.5 - 0.5 * sin(fold));`;

const PAINT = `
float z = vPlace.y;
float a = abs(vAcross + (broad.a - 0.5) * 0.06 + (bump.b - 0.5) * 0.035);
float fan = 1.0 - smoothstep(0.3, 0.44, z);
float ragged = (bump.a - 0.5) * 0.05;
float stripes = max(max(band(a, 0.0, 0.05 + ragged), band(a, 0.36, 0.105 + ragged)), 0.85 * band(a, 0.78, 0.05 + ragged));
float collar = smoothstep(0.35, 0.4, z + ragged) * smoothstep(0.6, 0.47, z + ragged) * smoothstep(0.05, 0.3, a);
// The head is darkest in the middle, streaked outwards, with a pale edge.
float out_ = length(vec2(vPlace.x, z - 0.34));
float streak = texture2D(uRelief, vec2(atan(vPlace.x, 0.42 - z) * 1.3, out_ * 0.5)).a;
float crown = (0.45 + 0.9 * (streak - 0.4)) * smoothstep(1.0, 0.72, a) + 0.4 * smoothstep(0.3, 0.05, out_);
float dark = saturate(mix(max(stripes, 0.92 * collar), crown, fan)) * vBack;

float turning = uTime * 0.05 + 0.05 + (broad.a - 0.5) * 0.16 + z * 0.02;
float hue = turning + (1.0 - facing) * 0.5;
float granules = 0.72 + 0.62 * bump.a;
vec3 lane = hueColour(hue, 0.82, 0.37 * granules);
vec3 pigment = hueColour(hue + 0.08, 0.7, 0.05 + 0.05 * bump.a);
vec3 sole = hueColour(turning + 0.45, 0.35, 0.6 * granules);
own = mix(sole, mix(lane, pigment, dark), vBack);
float thin = smoothstep(0.72, 1.0, abs(vAcross));
through = (0.18 + 0.7 * thin) * (1.0 - 0.6 * dark);
metal = 0.3 * vBack * (1.0 - dark);
rough = 0.36 + (0.5 - bump.a) * 0.2;
film = 1.35;
dazzle = 0.7;
glow = hueColour(hue + 0.12, 0.9, 0.5) * (0.17 * pow(1.0 - facing, 2.0) * open + 0.012) * mix(1.0, 0.45, dark);
if (vEye > 0.5) { own = vec3(0.004); glow = vec3(0.0); metal = 0.0; through = 0.0; rough = 0.1; film = 2.4; open = 1.0; }`;

const skin = wet({
  name: 'hammerhead',
  spine: body,
  flex: RIPPLE,
  vertexHead: 'attribute float aBack; varying float vAcross, vBack, vEye;',
  vertex: 'vAcross = aAcross; vBack = min(aBack, 1.0); vEye = step(1.5, aBack);',
  head: `
    uniform sampler2D uRelief;
    varying float vAcross, vBack, vEye, vFlex;
    float band(float x, float at, float half_) { return 1.0 - smoothstep(half_ * 0.7, half_ * 1.25, abs(x - at)); }
    ${HUE_GLSL}`,
  relief: RELIEF,
  paint: PAINT,
  uniforms: { uRelief: { value: SLIMY } },
});

body.dress(merge([skinGeometry(), ...eyeSpots().map(eyeGeometry)]), skin, scene, RIPPLE);
wearBeads(body, RIPPLE, beadSpots());
