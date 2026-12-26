/** The wasp's body in one mesh, and her compound eyes in another. */
import { merge } from '../geometry';
import { LAYER, scene } from '../scene';
import { surface } from '../surface';
import { glsl } from '../utils';
import { SIDES } from './anatomy';
import { eyeShape, face } from './face';
import { limbs } from './legs';
import { MARK_REACH } from './look';
import { skinned } from './rig';
import { trunk } from './trunk';

/** Polished, pitted armour with sharp markings. */
const armour = surface({
  varyings: 'varying vec3 vRest, vRestNormal, vTint, vMarkTint; varying vec4 vTrait; varying float vInside; varying mat3 vTurn;',
  vertexHead: 'attribute vec4 aTint, aMark, aTrait;',
  vertex: 'vRest = position; vRestNormal = normal; vTint = aTint.rgb; vMarkTint = aMark.rgb; vInside = aTint.a; vTrait = aTrait; vTurn = normalMatrix * mat3(skinMatrix);',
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
    float gloss = vTrait.y, grain = vTrait.w;
    vec3 rest = normalize(vRestNormal);
    weights = pow(abs(rest), vec3(4.0));
    weights /= weights.x + weights.y + weights.z;
    vec2 tone = vec2(0.0);
    vec3 slope = 0.34 * relief(3.1, 0.6, tone) + 0.2 * relief(8.3, 0.4, tone);
    slope = grain * (slope - rest * dot(slope, rest));
    normal = normalize(vTurn * normalize(rest - slope));

    // The edge of a marking is as sharp as the screen allows, and wavers very slightly.
    float inside = (vInside - 0.5) * ${glsl(2 * MARK_REACH)} + 0.004 * (tone.y - 0.5);
    float soft = max(0.0011, 0.75 * fwidth(inside));
    float marked = vInside > 0.0 ? smoothstep(-soft, soft, inside) : 0.0;
    vec3 base = vTint * vTint, paint = vMarkTint * vMarkTint;
    // Yellow deepens to orange next to the black.
    paint *= mix(vec3(0.82, 0.55, 0.4), vec3(1.0), smoothstep(0.0, 0.014, inside));
    own = mix(base, paint, marked);
    float pit = 1.0 - smoothstep(0.15, 0.6, tone.x);
    own *= mix(1.0, (0.72 + 0.56 * tone.y) * (1.0 - 0.4 * pit), grain);
    open = vTrait.x * (1.0 - 0.3 * pit * grain);

    // Black has a thin violet to blue sheen, seen only at a slant.
    float sheen = vTrait.z * (1.0 - marked), edge = pow(1.0 - facing, 1.8);
    vec3 rainbow = thinFilm(0.62 - 0.3 * facing + 0.16 * (tone.y - 0.5));
    own = mix(own, rainbow * rainbow * 0.2, sheen * (0.015 + 0.2 * edge));
    rough = mix(0.72, 0.2, gloss) + 0.1 * pit * grain;
    film = 0.25 + 0.75 * gloss * gloss;
    through = 0.12 * marked;
    dazzle = 0.85;`,
});

/** Thousands of six-sided lenses, dark, with a faint sheen that slides over them. */
const lenses = surface({
  varyings: 'varying vec2 vFacet; varying float vNear;',
  vertexHead: 'attribute vec2 aFacet;',
  vertex: 'vFacet = aFacet; vNear = -mvPosition.z;',
  paint: `
    const vec2 cell = vec2(1.0, 1.7320508);
    vec2 at = vFacet * 165.0;
    vec4 middles = floor(vec4(at, at - vec2(0.5, 0.8660254)) / cell.xyxy) + 0.5;
    vec4 off = vec4(at - middles.xy * cell, at - (middles.zw + 0.5) * cell);
    vec2 away = dot(off.xy, off.xy) < dot(off.zw, off.zw) ? off.xy : off.zw;
    vec2 q = abs(away);
    float rim = 0.5 - max(q.x, dot(q, vec2(0.5, 0.8660254)));
    // Lenses smaller than a pixel would only shimmer.
    float clear = smoothstep(0.55, 0.2, fwidth(at.x) + fwidth(at.y));
    vec3 along = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
    vec2 sx = dFdx(at), sy = dFdy(at);
    vec3 tilt = (along * sy.y - down * sx.y) * away.x + (down * sx.x - along * sy.x) * away.y;
    normal = normalize(normal + 0.42 * clear * normalize(tilt + 1e-7) * length(away) * sign(sx.x * sy.y - sx.y * sy.x));
    float edge = pow(1.0 - facing, 1.5);
    own = mix(vec3(0.012, 0.006, 0.008), vec3(0.055, 0.022, 0.014), smoothstep(0.0, 0.22, rim) * clear + 0.5 * (1.0 - clear));
    vec3 rainbow = thinFilm(0.35 + 0.5 * facing);
    own = mix(own, rainbow * rainbow * 0.2, 0.05 + 0.22 * edge);
    open = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.12, rim), clear);
    rough = 0.16;
    film = 1.0;`,
});

for (const mesh of [skinned(merge([...trunk(), ...face(), ...limbs()]), armour), skinned(merge(SIDES.map(eyeShape)), lenses)]) {
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.renderOrder = LAYER.wasp;
  scene.add(mesh);
}
