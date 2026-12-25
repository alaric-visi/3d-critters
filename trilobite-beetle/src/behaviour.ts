/**
 * BEHAVIOUR: creep along the log (tripod gait, feet planted on the bark),
 * stop at slime mould to graze (head out, patch shrinks),
 * now and then clamp down flat in defence
 */
import * as THREE from 'three';
import { rnd, rr, V3, clamp, reduceMotion, smooth, TAU, UP } from './utils';
import { orient } from './helpers';
import { legs, logY, plates, LOG_R, body, BODY_Y, headNeck, headG, antennae, beetle } from './beetle';
import { props, barkT, LOG_L, barkB, slimeT, placeProp, glowLights, motes } from './log';

type Mode = 'walk' | 'pause' | 'clamp' | 'feed';
let mode: Mode = 'walk',
  modeT = 4,
  speed = 0,
  tSpeed = 0.16,
  gphase = 0,
  peek = 0,
  clampAmt = 0,
  feedPatch: THREE.Object3D | null = null;
const DUTY = 0.66,
  HEAD_Z = 1.45;
function pick() {
  const r = rnd();
  if (r < 0.65) {
    mode = 'walk';
    tSpeed = rr(0.12, 0.2);
    modeT = rr(4, 8);
  } else if (r < 0.88) {
    mode = 'pause';
    tSpeed = 0;
    modeT = rr(2, 4);
  } else {
    mode = 'clamp';
    tSpeed = 0;
    modeT = 3;
  }
}
const _t = V3(),
  _hd = V3(),
  _ank = V3(),
  _d = V3(),
  _w = V3(),
  _kn = V3(),
  _a2 = V3(),
  _toe = V3();
function solve2(
  root: THREE.Vector3,
  target: THREE.Vector3,
  l1: number,
  l2: number,
  bend: THREE.Vector3,
  outKnee: THREE.Vector3,
  outEnd: THREE.Vector3,
) {
  _d.subVectors(target, root);
  const c = clamp(_d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995);
  _d.normalize();
  _w.copy(bend).addScaledVector(_d, -bend.dot(_d)).normalize();
  const al = Math.acos(clamp((l1 * l1 + c * c - l2 * l2) / (2 * l1 * c), -1, 1));
  outKnee
    .copy(root)
    .addScaledVector(_d, l1 * Math.cos(al))
    .addScaledVector(_w, l1 * Math.sin(al));
  outEnd.copy(root).addScaledVector(_d, c);
  return _w;
}
/** Fade the slime film of a patch, leaving its other parts alone. */
function setSlimeOpacity(o: THREE.Object3D, opacity: number) {
  if (o instanceof THREE.Mesh && o.material.map === slimeT) o.material.opacity = opacity;
}
export function update(dt: number, t: number) {
  modeT -= dt;
  // slime patches ahead stop the beetle to feed
  if (mode === 'walk') {
    for (const p of props) {
      if (p.userData.kind !== 'slime' || p.userData.eaten) continue;
      const dz = p.userData.z - HEAD_Z;
      if (dz > -0.15 && dz < 0.25) {
        mode = 'feed';
        modeT = 8;
        tSpeed = 0;
        feedPatch = p;
        break;
      }
    }
  }
  if (modeT <= 0 && !reduceMotion) {
    if (mode === 'feed' && feedPatch) {
      feedPatch.userData.eaten = true;
    }
    pick();
  }
  speed += (tSpeed - speed) * (1 - Math.exp(-dt * 2.5));
  const v = speed;

  // gait: alternating tripods, stance feet ride the bark as it scrolls
  const stride = 0.16;
  let rate = (v * DUTY) / stride;
  if (v < 0.02 && legs.some((L) => L.swinging)) rate = Math.max(rate, 1.2);
  gphase = (gphase + rate * dt) % 1;
  const Tst = DUTY / Math.max(rate, 0.001);
  for (const L of legs) {
    const p = (gphase + L.phase) % 1,
      sw = p >= DUTY && rate > 0;
    if (!sw) {
      if (L.swinging) {
        L.swinging = false;
        L.toe.copy(L.target);
      }
      L.toe.z -= v * dt;
      L.toe.y = logY(L.toe.x) - clampAmt * 0.0;
    } else {
      if (!L.swinging) {
        L.swinging = true;
        L.lift.copy(L.toe);
      }
      const s = (p - DUTY) / (1 - DUTY),
        half = Math.min(0.12, v * Tst * 0.5);
      L.target.set(L.home.x, 0, L.home.z + half);
      L.target.y = logY(L.target.x);
      L.toe.lerpVectors(L.lift, L.target, smooth(s));
      L.toe.y += Math.sin(Math.PI * s) * 0.07;
    }
  }

  // the bark and everything on it slides back
  barkT.offset.y += (v * dt * barkT.repeat.y) / LOG_L;
  barkB.offset.y = barkT.offset.y;
  props.forEach((p) => {
    p.userData.z -= v * dt;
    if (p.userData.z < -LOG_L / 2) {
      p.userData.z += LOG_L;
      p.userData.eaten = false;
      p.scale.setScalar(1);
      p.traverse((o) => {
        setSlimeOpacity(o, 1);
      });
    }
    placeProp(p);
  });
  if (mode === 'feed' && feedPatch) {
    const e = clamp(1 - (8 - modeT) / 9, 0.35, 1);
    feedPatch.traverse((o) => {
      setSlimeOpacity(o, e);
    });
    feedPatch.children.forEach((c, i) => {
      if (i > 0) c.scale.y = 0.015 * e;
    });
  }
  glowLights.forEach((l, i) => {
    l.intensity = 1.1 + 0.25 * Math.sin(t * (0.7 + i * 0.3) + i * 2);
  });

  // armour ripple travels back along the plates; clamping presses the shell flat
  clampAmt += ((mode === 'clamp' ? 1 : 0) - clampAmt) * (1 - Math.exp(-dt * 4));
  const busy = Math.min(1, v * 6);
  plates.forEach((P) => {
    const ph = t * 1.4 - P.idx * 0.55,
      z = P.baseZ;
    P.g.rotation.x =
      (Math.sin(ph) * 0.02 + Math.sin(gphase * TAU * 2 - P.idx * 0.8) * 0.015 * busy) * (1 - clampAmt) -
      ((z * z) / (2 * LOG_R * LOG_R)) * 0;
    P.g.position.y =
      P.baseY + Math.sin(ph) * 0.008 * (1 - clampAmt) - clampAmt * 0.06 + (Math.sqrt(LOG_R * LOG_R - 0) - LOG_R);
    P.g.rotation.z = Math.sin(t * 0.9 - P.idx * 0.3) * 0.01 * (1 - clampAmt);
    P.g.scale.x = 1 + clampAmt * 0.04;
  });
  body.position.y = BODY_Y - clampAmt * 0.07 + 0.008 * Math.cos(gphase * TAU * 2) * busy;
  body.rotation.z = 0.012 * Math.sin(gphase * TAU) * busy;

  // head: peeks out to graze slime or look around; antennae tap
  const wantPeek = mode === 'feed' ? 1 : mode === 'pause' ? 0.6 : mode === 'walk' ? 0.35 : 0;
  peek += (wantPeek - peek) * (1 - Math.exp(-dt * 2));
  headNeck.position.set(0, -0.02 * peek, 1.15 + 0.3 * peek);
  headG.rotation.x = (mode === 'feed' ? 0.45 + 0.08 * Math.sin(t * 4) : 0.1) * peek;
  headG.rotation.y = Math.sin(t * 0.7) * 0.25 * peek * (mode === 'feed' ? 0.3 : 1);
  antennae.forEach(({ a, s }, i) => {
    a.rotation.y = s * (0.4 + 0.25 * Math.sin(t * 3 + i)) * (0.3 + 0.7 * peek);
    a.rotation.x = (mode === 'feed' ? 0.45 : 0) + 0.15 * Math.cos(t * 2.6 + i * 1.7);
  });

  // legs: IK from hips to the planted feet
  body.updateMatrixWorld(true);
  for (const L of legs) {
    const { a, b, tl } = L.D;
    _toe.copy(L.toe);
    beetle.localToWorld(_toe);
    body.worldToLocal(_toe);
    _hd.set(_toe.x - L.tro.x, 0, _toe.z - L.tro.z).normalize();
    _ank.copy(_toe).addScaledVector(_hd, -tl * 0.8);
    _ank.y += tl * 0.5;
    const w = solve2(L.tro, _ank, a, b, V3(L.s * 1.2, 0.7, 0), _kn, _a2);
    orient(L.fem, L.tro, _kn, w);
    orient(L.tib, _kn, _a2, w);
    _t.copy(_toe).sub(_ank).add(_a2);
    orient(L.tar, _a2, _t, UP);
  }

  const mp = motes.geometry.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    let y = mp.getY(i) + dt * 0.04;
    if (y > 5) y = -3;
    mp.setY(i, y);
    mp.setX(i, mp.getX(i) + Math.sin(t * 0.3 + i) * 0.002);
  }
  mp.needsUpdate = true;
}
