/**
 * LIGHTS: dark-field — strong oblique rims, soft key, green glow through the leaf
 */
import * as THREE from 'three';
import { scene } from './scene';

scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x0a2a0a, 0.45));
const key = new THREE.DirectionalLight(0xfff4e8, 1.25);
key.position.set(3, 8, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
scene.add(key);
const rim = new THREE.PointLight(0x33ccff, 2.2, 30);
rim.position.set(-5, 3, -4);
scene.add(rim);
const rim2 = new THREE.PointLight(0xff33aa, 1.8, 30);
rim2.position.set(5, 2, -3);
scene.add(rim2);
const glint = new THREE.PointLight(0xffffff, 1, 30);
glint.position.set(2, 3, 6);
scene.add(glint);
const under = new THREE.PointLight(0x7aff6a, 0.8, 12);
under.position.set(0, -1.2, 0);
scene.add(under);
