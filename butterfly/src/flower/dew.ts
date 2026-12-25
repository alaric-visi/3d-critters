/** Beads of dew on petals and leaves. */
import * as THREE from 'three';
import { aim, ball, repeat, scatter } from '../geometry';
import { V3, makeRng } from '../utils';
import { skirt } from './petals';
import { flower } from './rig';
import { leaves } from './stem';

const rng = makeRng(808);
const { rnd } = rng;

const water = new THREE.MeshStandardMaterial({ color: 0xd8c4e8, roughness: 0.03, transparent: true, depthWrite: false, envMapIntensity: 1.5 });
// Clear in the middle, mirror-bright at the rim, with light gathered on the side away from the moon.
water.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
    `float edge = 1.0 - saturate(dot(normal, geometry.viewDir));
    vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    float gathered = pow(saturate(-dot(normal, directionalLights[0].direction) + 0.25), 2.0);
    vec3 body = diffuseColor.rgb * (0.05 + 0.9 * gathered) + shine * 1.6;
    float cover = saturate(0.1 + 0.5 * edge * edge + 0.5 * gathered + max(shine.r, max(shine.g, shine.b)));
    gl_FragColor = vec4(body, cover);`,
  );
};

const beadsOn = (g: THREE.BufferGeometry, count: number, largest: number) =>
  scatter(g, count, rng, (_, n) => Math.abs(n.y) > 0.3).map(({ point, normal }) => {
    const up = normal.y < 0 ? normal.negate() : normal;
    const size = 0.005 + largest * rnd() ** 3;
    return aim(point, up).scale(V3(size, size, size * 0.72));
  });
repeat(ball(1, 1, 1, 8, 14), water, [...beadsOn(skirt, 130, 0.026), ...beadsOn(leaves, 110, 0.034)], flower).castShadow = false;
