/** The whole beetle, in one mesh with one material: wet, granular armour with a thin rainbow sheen. */
import { merge } from '../geometry';
import { LAYER, scene } from '../scene';
import { surface } from '../surface';
import { glsl } from '../utils';
import { RADIUS } from '../log/sites';
import { limbs } from './limbs';
import { plates } from './plates';
import { skinned } from './rig';

const material = surface({
  varyings: 'varying vec3 vRest, vRestNormal, vWorld, vTint; varying vec4 vTrait; varying mat3 vTurn;',
  vertexHead: 'attribute vec4 aTint, aTrait;',
  vertex: 'vRest = position; vRestNormal = normal; vWorld = transformed; vTint = aTint.rgb; vTrait = aTrait; vTurn = normalMatrix * mat3(skinMatrix);',
  head: `
    vec3 weights;
    /** Relief laid on from three sides. Returns its slope at rest; \`tone\` gains openness and mottling. */
    vec3 relief(float scale, float share, inout vec2 tone) {
      vec4 a = texture2D(uRelief, vRest.zy * scale), b = texture2D(uRelief, vRest.zx * scale + 0.37), c = texture2D(uRelief, vRest.xy * scale + 0.71);
      tone += share * (weights.x * a.ba + weights.y * b.ba + weights.z * c.ba);
      a = a * 2.0 - 1.0; b = b * 2.0 - 1.0; c = c * 2.0 - 1.0;
      return weights.x * vec3(0.0, a.y, a.x) + weights.y * vec3(b.y, 0.0, b.x) + weights.z * vec3(c.x, c.y, 0.0);
    }`,
  paint: `
    float gloss = vTrait.y, sheen = vTrait.z, grain = vTrait.w;
    vec3 rest = normalize(vRestNormal);
    weights = pow(abs(rest), vec3(4.0));
    weights /= weights.x + weights.y + weights.z;
    vec2 tone = vec2(0.0);
    vec3 slope = 0.62 * relief(1.45, 0.6, tone) + 0.4 * relief(4.7, 0.4, tone);
    slope = grain * (slope - rest * dot(slope, rest));
    normal = normalize(vTurn * normalize(rest - slope));
    // The sheen follows the plate more than its granules, or it breaks up into stripes at low angles.
    facing = mix(facing, saturate(dot(normal, toEye)), 0.35);

    float pit = 1.0 - smoothstep(0.1, 0.6, tone.x);
    own = vTint * vTint * mix(1.0, (0.6 + 0.8 * tone.y) * (1.0 - 0.45 * pit), grain);
    open = vTrait.x * (1.0 - 0.35 * pit * grain);
    // Little light reaches the narrow gap between the beetle and the bark.
    float height = vWorld.y + vWorld.x * vWorld.x / ${glsl(2 * RADIUS)};
    open *= 0.4 + 0.6 * smoothstep(-0.03, 0.2, height);

    // Violet face on, through blue to teal at the edges.
    float edge = pow(1.0 - facing, 1.6);
    vec3 rainbow = thinFilm(0.5 - 0.34 * facing + 0.22 * (tone.y - 0.5) + 0.05 * sin(vRest.z * 2.0 + 0.1 * uTime));
    own = mix(own, rainbow * rainbow * 0.32, sheen * (0.03 + 0.27 * edge));
    glow = rainbow * own * (0.35 * sheen * edge * open);
    rough = mix(0.62, 0.2, gloss) + 0.14 * (1.0 - tone.x) * grain;
    film = 0.35 + 0.9 * gloss * gloss;
    dazzle = 0.8;`,
});

const beetle = skinned(merge([...plates(), ...limbs()]), material);
beetle.castShadow = beetle.receiveShadow = true;
beetle.renderOrder = LAYER.beetle;
scene.add(beetle);
