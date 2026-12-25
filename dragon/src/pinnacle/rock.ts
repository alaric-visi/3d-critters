/**
 * ROCK
 * One material for the spire and every stone: banded strata, relief at two sizes projected from three sides,
 * lichen where it faces the sky, and optionally a glow that starts in the cracks.
 */
import * as THREE from 'three';
import { rockRelief } from '../relief';
import { truerSun } from '../sky';

const relief = rockRelief();
/** 0 cold, 1 glowing. */
export const boulderHeat = { value: 0 };

/** Samples the relief from three sides. Needs `uRelief`. */
export const RELIEF_GLSL = `
uniform sampler2D uRelief;
/** Slope across the surface in rgb of the result, and openness and mottling in \`extra\`. */
vec3 reliefAt(vec3 p, vec3 w, out vec2 extra) {
  vec4 rx = texture2D(uRelief, p.zy);
  vec4 ry = texture2D(uRelief, p.xz + 0.37);
  vec4 rz = texture2D(uRelief, p.xy + 0.71);
  extra = w.x * rx.ba + w.y * ry.ba + w.z * rz.ba;
  vec3 slope = w.x * vec3(0.0, rx.yx * 2.0 - 1.0) + w.z * vec3(rz.xy * 2.0 - 1.0, 0.0);
  slope.xz += w.y * (ry.xy * 2.0 - 1.0);
  return slope;
}
vec3 sides(vec3 n) {
  vec3 w = n * n;
  w *= w;
  return w / (w.x + w.y + w.z);
}
`;
export const uRelief = { value: relief as THREE.Texture };

export function rockMaterial({ hot = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, envMapIntensity: 1.1 });
  if (hot) m.defines!.HOT = '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uRelief, uHeat: boulderHeat });
    shader.vertexShader =
      'attribute float aOpen; varying float vOpen; varying vec3 vRock, vRockNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vOpen = aOpen;
        vRock = (modelMatrix * vec4(position, 1.0)).xyz;
        vRockNormal = mat3(modelMatrix) * normal;
      #ifdef USE_INSTANCING
        // Carried with the stone, so the pattern does not slide as it tumbles.
        vRock = position * length(instanceMatrix[0].xyz) + float(gl_InstanceID) * vec3(1.7, 0.9, 2.3);
        vRockNormal = normal;
      #endif`,
      );
    shader.fragmentShader =
      RELIEF_GLSL +
      'uniform float uHeat; uniform mat3 normalMatrix; varying float vOpen; varying vec3 vRock, vRockNormal;\n' +
      truerSun(shader.fragmentShader)
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 facing = normalize(vRockNormal);
        vec3 w = sides(facing);
        vec2 broad, fine;
        vec3 slope = reliefAt(vRock * vec3(0.24, 0.3, 0.24), w, broad) * 1.5;
        slope += reliefAt(vRock * 1.25, w, fine) * 0.75;
        vec3 bumped = normalize(facing + slope);
        normal = normalize(normal + mat3(viewMatrix) * (bumped - facing));
        float open = vOpen * smoothstep(0.1, 0.85, broad.x) * (0.45 + 0.55 * smoothstep(0.35, 0.85, fine.x));

        float y = vRock.y + (broad.y - 0.5) * 0.7;
        float band = texture2D(uRelief, vec2(y * 0.13, 0.37)).a;
        float vein = texture2D(uRelief, vec2(y * 0.41, 0.71)).a;
        vec3 stone = mix(vec3(0.115, 0.082, 0.072), vec3(0.4, 0.27, 0.19), smoothstep(0.15, 0.85, band));
        stone = mix(stone, vec3(0.32, 0.12, 0.065), 0.65 * smoothstep(0.6, 0.85, vein));
        stone = mix(stone, vec3(0.5, 0.4, 0.31), 0.5 * smoothstep(0.35, 0.12, vein));
        stone *= 0.5 + 0.55 * fine.y + 0.45 * broad.y;

        // Lichen: crusts of ochre and grey-green on faces open to the sky.
        float sky = smoothstep(-0.05, 0.75, bumped.y);
        float patch1 = smoothstep(0.68, 0.76, broad.y * 0.6 + fine.y * 0.55 + sky * 0.18 - 0.05);
        float patch2 = smoothstep(0.66, 0.74, (1.0 - broad.y) * 0.62 + fine.y * 0.5 + sky * 0.2 - 0.08);
        stone = mix(stone, vec3(0.42, 0.235, 0.035) * (0.6 + 0.8 * fine.x), patch1 * sky * 0.6);
        stone = mix(stone, vec3(0.2, 0.235, 0.13) * (0.6 + 0.8 * fine.x), patch2 * sky * 0.55);
        diffuseColor.rgb = stone * (0.35 + 0.65 * open);
        roughnessFactor = mix(0.72, 0.95, fine.y);
      #ifdef HOT
        float crack = 1.0 - smoothstep(0.35, 0.8, min(broad.x, fine.x + 0.12));
        float hot = uHeat * uHeat * 0.4 + uHeat * crack;
        totalEmissiveRadiance += vec3(5.0, 1.1 * hot, 0.22 * hot * hot) * hot;
        diffuseColor.rgb *= 1.0 - 0.6 * uHeat;
      #endif`,
        )
        .replace(
          '#include <aomap_fragment>',
          'reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directDiffuse *= 0.55 + 0.45 * open;',
        );
  };
  m.customProgramCacheKey = () => 'rock';
  return m;
}
