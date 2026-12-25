/**
 * BEHAVIOUR: patrol the fence → land on the rail → walk backwards scraping
 * wood fibre into a pulp ball → fly off with it → return
 */
import * as THREE from 'three';
import { V3, rr, clamp, UP, reduceMotion, rnd, smooth, TAU, lerp } from './utils';
import { orient } from './helpers';
import { wasp, body, legs, wingSets, gSegs, gaster, sting, head, mandibles, pulp, antennae, type Leg } from './wasp';
import { paintScrape, topPaint, topT, motes } from './fence';

let topTimer = 0;
let tau = 0;
function wander(t: number) {
  const a = t * 0.5 + 0.5 * Math.sin(t * 0.37),
    R = 3.2 + 0.9 * Math.sin(t * 0.43);
  return V3(
    Math.cos(a) * R + 0.3 * Math.sin(t * 2.9),
    1.8 + 0.7 * Math.sin(t * 0.8) + 0.2 * Math.sin(t * 2.5),
    Math.sin(a) * R * 1.15 + 0.3 * Math.cos(t * 2.2),
  );
}
type Mode = 'fly' | 'approach' | 'scrape' | 'takeoff';
const st = { mode: 'fly' as Mode, t: 0, dur: rr(5, 7), p0: V3(), p1: V3(), c0: V3(), c1: V3(), spot: V3(), yaw: 0 };
const bez = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, s: number) => {
  const u = 1 - s;
  return a
    .clone()
    .multiplyScalar(u * u * u)
    .addScaledVector(b, 3 * u * u * s)
    .addScaledVector(c, 3 * u * s * s)
    .addScaledVector(d, s * s * s);
};
const eul = new THREE.Euler(0, 0, 0, 'YXZ');
const PERCH_H = 0.33;
let prev = wander(0),
  vel = V3(),
  roll = 0,
  fold = 0,
  ground = 0,
  pulpAmt = 0,
  prevTip = V3(),
  headDown = 0;
wasp.position.copy(prev);

const _t = V3(),
  _hd = V3(),
  _ank = V3(),
  _d = V3(),
  _w = V3(),
  _kn = V3(),
  _a2 = V3(),
  _toe = V3(),
  _air = V3(),
  _hw = V3();
function homeWorld(L: Leg, out: THREE.Vector3) {
  out.copy(L.home);
  body.localToWorld(out);
  out.y = 0;
  return out;
}
function solveLegs() {
  body.updateMatrixWorld(true);
  for (const L of legs) {
    const { a, b, tl } = L.D;
    _toe.copy(L.toeW);
    body.worldToLocal(_toe);
    _air.copy(L.air);
    _toe.lerp(_air, 1 - ground);
    _hd.set(_toe.x - L.tro.x, 0, _toe.z - L.tro.z).normalize();
    _ank.copy(_toe).addScaledVector(_hd, -tl * 0.85);
    _ank.y += tl * 0.45 * ground;
    _d.subVectors(_ank, L.tro);
    const c = clamp(_d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995);
    _d.normalize();
    const B = L.D.bend;
    _w.set(L.s * B[0], B[1], B[2]);
    _w.addScaledVector(_d, -_w.dot(_d)).normalize();
    const al = Math.acos(clamp((a * a + c * c - b * b) / (2 * a * c), -1, 1));
    _kn
      .copy(L.tro)
      .addScaledVector(_d, a * Math.cos(al))
      .addScaledVector(_w, a * Math.sin(al));
    _a2.copy(L.tro).addScaledVector(_d, c);
    orient(L.fem, L.tro, _kn, _w);
    orient(L.tib, _kn, _a2, _w);
    _t.copy(_toe).sub(_ank).add(_a2);
    orient(L.tar, _a2, _t, UP);
  }
}

export function update(dt: number, t: number) {
  st.t += dt;
  const go = (m: Mode, d: number) => {
    st.mode = m;
    st.t = 0;
    st.dur = d;
  };
  if (st.mode === 'fly') {
    tau += dt;
    wasp.position.copy(wander(tau));
    if (st.t > st.dur && !reduceMotion) {
      go('approach', 2.4);
      st.p0.copy(wasp.position);
      st.c0.copy(wasp.position).addScaledVector(vel, 0.8);
      st.spot.set(rr(-0.25, 0.25), PERCH_H, rr(-2.6, 2.6));
      st.yaw = (rnd() < 0.5 ? 0 : Math.PI) + rr(-0.35, 0.35);
      pulpAmt = 0;
    }
  } else if (st.mode === 'approach') {
    st.p1.copy(st.spot);
    st.c1.copy(st.spot).add(V3(0, 1.3, 0));
    wasp.position.copy(bez(st.p0, st.c0, st.c1, st.p1, smooth(st.t / st.dur)));
    if (st.t >= st.dur) {
      go('scrape', rr(7, 9));
      legs.forEach((L) => {
        homeWorld(L, L.toeW);
        L.step = -1;
      });
    }
  } else if (st.mode === 'scrape') {
    const backDir = V3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)),
      working = st.t > 0.8 && st.t < st.dur - 0.8;
    if (working) {
      st.spot.addScaledVector(backDir, dt * 0.1);
      st.yaw += Math.sin(t * 1.3) * dt * 0.12;
      pulpAmt = Math.min(1, pulpAmt + dt * 0.14);
    }
    st.spot.x = clamp(st.spot.x, -0.55, 0.55);
    st.spot.z = clamp(st.spot.z, -3.6, 3.6);
    wasp.position.copy(st.spot);
    if (st.t >= st.dur) {
      go('takeoff', 1.5);
      tau += 1.8;
      st.p0.copy(wasp.position);
      st.c0.copy(wasp.position).add(V3(0, 1.4, 0));
    }
  } else if (st.mode === 'takeoff') {
    const w = wander(tau);
    st.p1.copy(w);
    st.c1
      .copy(w)
      .sub(wander(tau + 0.1))
      .multiplyScalar(8)
      .add(w);
    wasp.position.copy(bez(st.p0, st.c0, st.c1, st.p1, smooth(st.t / st.dur)));
    if (st.t >= st.dur) go('fly', rr(5, 8));
  }

  const v = wasp.position.clone().sub(prev).divideScalar(Math.max(dt, 1e-4));
  prev.copy(wasp.position);
  vel.lerp(v, 1 - Math.exp(-dt * 5));
  const perched = st.mode === 'scrape';
  if (!perched) {
    const hs = Math.hypot(vel.x, vel.z),
      cur = new THREE.Euler().setFromQuaternion(wasp.quaternion, 'YXZ'),
      yaw = hs > 0.05 ? Math.atan2(vel.x, vel.z) : cur.y;
    let dy = Math.atan2(Math.sin(yaw - cur.y), Math.cos(yaw - cur.y));
    roll += (clamp(-dy * 1.2, -0.5, 0.5) - roll) * (1 - Math.exp(-dt * 3));
    let q = new THREE.Quaternion().setFromEuler(
      eul.set(-0.18 - clamp(vel.y * 0.08, -0.3, 0.3) + clamp(hs * 0.04, 0, 0.2), yaw, roll),
    );
    if (st.mode === 'approach') {
      q.slerp(new THREE.Quaternion().setFromEuler(eul.set(0.05, st.yaw, 0)), smooth((st.t / st.dur - 0.5) / 0.5));
    }
    wasp.quaternion.slerp(q, 1 - Math.exp(-dt * 4));
  } else
    wasp.quaternion.slerp(
      new THREE.Quaternion().setFromEuler(eul.set(0.1 + 0.06 * headDown, st.yaw, 0)),
      1 - Math.exp(-dt * 3),
    );

  const landed = perched || (st.mode === 'approach' && st.t / st.dur > 0.88);
  fold += ((perched ? 1 : 0) - fold) * (1 - Math.exp(-dt * (perched ? 3 : 12)));
  ground += ((landed ? 1 : 0) - ground) * (1 - Math.exp(-dt * 7));
  headDown += ((perched && st.t > 0.6 && st.t < st.dur - 0.6 ? 1 : 0) - headDown) * (1 - Math.exp(-dt * 4));

  // legs: stance feet stay put on the rail; a foot steps when it drifts from its home (alternating tripods)
  if (ground > 0.5) {
    for (const L of legs) {
      if (L.step >= 0) {
        L.step += dt / 0.22;
        const s = smooth(L.step);
        L.toeW.lerpVectors(L.lift, L.target, s);
        L.toeW.y = Math.sin(Math.PI * Math.min(1, L.step)) * 0.08;
        if (L.step >= 1) {
          L.step = -1;
          L.toeW.y = 0;
        }
      } else {
        homeWorld(L, _hw);
        const busy = legs.some((o) => o.step >= 0 && o.group !== L.group);
        if (!busy && L.toeW.distanceTo(_hw) > 0.11) {
          L.step = 0;
          L.lift.copy(L.toeW);
          L.target.copy(_hw).add(V3(-Math.sin(st.yaw) * 0.05, 0, -Math.cos(st.yaw) * 0.05));
        }
      }
    }
  } else
    legs.forEach((L) => {
      homeWorld(L, L.toeW);
      L.step = -1;
    });

  // wings: folded along the gaster at rest; ghosts sample the stroke in flight
  const flying = 1 - fold,
    beat = t * TAU * 22;
  wingSets.forEach((W) => {
    const ph = W.gp === null ? Math.sin(beat) : W.gp;
    const sweep = lerp(1.42, ph * 0.85, flying),
      elev = lerp(0.08, 0.16 + 0.2 * ph, flying),
      pitch = lerp(0.05, W.gp === null ? -0.5 * Math.cos(beat) : W.gp * 0.25, flying);
    W.fp.rotation.set(pitch, sweep, elev);
    W.hp.rotation.set(pitch * 0.8, sweep * 0.97, elev * 0.9 - (1 - flying) * 0.03);
    const narrow = lerp(0.42, 1, flying);
    W.fm.scale.z = narrow;
    W.hm.scale.z = narrow; // longitudinal fold
    if (W.gp !== null) {
      const a = 0.3 * flying * flying;
      W.fm.material.userData.u.uAlpha.value = a;
      W.hm.material.userData.u.uAlpha.value = a;
      W.fp.visible = W.hp.visible = a > 0.01;
    }
  });

  // body: hover bob, gaster pumping & curl, head tilt
  body.position.y = (1 - ground) * (0.04 * Math.sin(t * TAU * 1.4) + 0.012 * Math.sin(beat * 0.5));
  body.rotation.z = (1 - ground) * 0.04 * Math.sin(t * 2.1);
  const pump = Math.sin(t * (perched ? 3 : 4.2));
  gSegs.forEach((g, i) => {
    g.scale.y = 1 + 0.035 * pump * (i / 5);
    g.position.z = [0.0, -0.28, -0.58, -0.88, -1.16, -1.42][i] * (1 + 0.015 * pump);
  });
  gaster.rotation.x = 0.22 * (1 - ground) + 0.04 * pump;
  sting.position.z = -1.62 - 0.04 * Math.max(0, Math.sin(t * 0.7)) * (1 - ground);
  head.rotation.x = 0.5 + 0.45 * headDown + 0.05 * Math.sin(t * 1.3);
  head.rotation.y = 0.08 * Math.sin(t * 0.9) * (1 - headDown) + 0.05 * Math.sin(t * 3) * headDown;

  // mandibles scrape; paint the trail where the jaws meet the wood
  const chew = headDown > 0.5 ? Math.max(0, Math.sin(t * 11)) : 0;
  mandibles.forEach(({ mg, s }) => {
    mg.rotation.y = s * (0.08 + 0.28 * chew);
  });
  pulp.scale.setScalar(0.001 + 0.055 * pulpAmt);
  pulp.position.set(0, -0.2 - 0.02 * pulpAmt, 0.1);
  head.updateMatrixWorld(true);
  const tip = head.localToWorld(V3(0, -0.2, 0.12));
  if (headDown > 0.8 && perched) paintScrape(tip, prevTip.lengthSq() ? prevTip : tip);
  prevTip.copy(tip);
  topTimer -= dt;
  if (topPaint.dirty && topTimer <= 0) {
    topT.needsUpdate = true;
    topPaint.dirty = false;
    topTimer = 0.15;
  }

  // antennae
  antennae.forEach(({ r, fl, J, s }, i) => {
    r.rotation.x = -1.0 + 0.12 * Math.sin(t * 2.3 + i) + 0.25 * headDown - (1 - ground) * 0.15;
    r.rotation.y = s * (0.3 + 0.12 * Math.sin(t * 1.8 + i * 2));
    fl.rotation.x = 1.1 + 0.15 * Math.sin(t * 2.7 + i * 1.4) + 0.3 * headDown;
    J.forEach((j, k) => (j.rotation.x = j.userData.b + 0.03 * Math.sin(t * 3 + k * 0.5 + i)));
  });

  // motes drift
  const mp = motes.geometry.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    let y = mp.getY(i) + dt * 0.05;
    if (y > 6) y = -3;
    mp.setY(i, y);
  }
  mp.needsUpdate = true;
  solveLegs();
}
