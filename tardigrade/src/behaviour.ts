/**
 * BEHAVIOUR
 * walk (claws hooking into the leaf) → feed (head down, stylets pierce a leaf cell, the pharynx pumps,
 * the cell empties and the gut turns green) → walk … → the film dries: the water bear withdraws its legs
 * and head and shrivels into a tun → water returns, it swells and walks again
 */
import { V3, reduceMotion, rnd, lerp, rr, smooth, UP, lin, clamp } from './utils';
import { basisFrom, _m, _q } from './helpers';
import { LW, PXU, LL, TH, cells, S, drawCell, leafT, leafB, U_SCROLL, U_WET, leafMat, type Cell } from './mossLeaf';
import { water, waveT } from './waterFilm';
import { CN, cLife, cFrom, nudgeProps, props, respawn, DN, dBase, dPos, dGeo, cPos, cGeo } from './microFlora';
import {
  spineAt,
  pose,
  stylets,
  bulb,
  buildBody,
  frameAt,
  _P,
  _Tn,
  _Sd,
  _Up,
  head,
  _tmp,
  _tmp2,
  _t,
  buccal,
  gutMesh,
  storage,
  eyes,
  NSC,
  scParams,
  M,
  LEGS,
  legHome,
  buildLeg,
} from './tardigrade';

let WATER = 1.75; // water-film level
type Mode = 'walk' | 'dry' | 'feed' | 'tun' | 'wake';
const st = { mode: 'walk' as Mode, t: 0, dur: 6, picked: false },
  go = (m: Mode, d: number) => {
    st.mode = m;
    st.t = 0;
    st.dur = d;
    st.picked = false;
  };
let scroll = 0,
  speed = 0,
  feeds = 0,
  gutFill = 0.15,
  feedCell: Cell | null = null,
  drawT = 0,
  feedTip = V3();
const drained: Cell[] = [];
function cellAt(x: number, z: number) {
  const px = (x + LW / 2) * PXU,
    v = ((z + scroll) / LL) % 1,
    py = (1 - ((v + 1) % 1)) * TH;
  for (const c of cells) if (px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h) return c;
  return null;
}
export function update(dt: number, t: number) {
  st.t += dt;
  const m = st.mode;
  let vT = 0,
    ext = 1;
  if (m === 'walk') {
    vT = 0.3;
    if (st.t > st.dur && !reduceMotion) {
      if (feeds >= 2 && rnd() < 0.6) {
        feeds = 0;
        go('dry', 4.5);
      } else go('feed', 6.5);
    }
  } else if (m === 'feed') {
    const s = st.t;
    if (!st.picked) {
      st.picked = true;
      spineAt(1, feedTip);
      feedTip.z += 0.08;
      feedCell = cellAt(feedTip.x, feedTip.z);
      if (feedCell) {
        feedCell.s0 = scroll;
      }
    }
    pose.dip = lerp(pose.dip, s < 5.4 ? pose.y - 0.16 - S(0) : 0, 1 - Math.exp(-dt * 3));
    const thrust = s > 1.2 && s < 5.3 ? 1 : 0;
    stylets.position.z = lerp(stylets.position.z, thrust ? 0.16 + 0.03 * Math.sin(t * 12) : 0, 1 - Math.exp(-dt * 10));
    const pumping = s > 1.6 && s < 5.2;
    bulb.userData.pump = pumping ? 1 + 0.18 * Math.max(0, Math.sin(t * 14)) : 1;
    if (pumping && feedCell) {
      feedCell.drain = Math.min(1, feedCell.drain + dt / 3.4);
      gutFill = Math.min(1, gutFill + dt * 0.16);
      drawT -= dt;
      if (drawT <= 0) {
        drawT = 0.25;
        drawCell(feedCell);
        leafT.needsUpdate = true;
      }
      if (rnd() < dt * 14) {
        const i = (rnd() * CN) | 0;
        cLife[i] = 1;
        cFrom[i].set(feedTip.x + rr(-0.12, 0.12), S(feedTip.x) + 0.02, feedTip.z + rr(-0.12, 0.12));
      }
    }
    if (s >= st.dur) {
      if (feedCell) {
        drawCell(feedCell);
        leafT.needsUpdate = true;
        drained.push(feedCell);
      }
      feedCell = null;
      feeds++;
      go('walk', rr(6, 9));
    }
  } else if (m === 'dry') {
    WATER = lerp(1.75, -0.35, smooth(st.t / 3.2));
    pose.tun = smooth((st.t - 1.2) / 3.2);
    if (st.t >= st.dur) go('tun', 4.5);
  } else if (m === 'tun') {
    WATER = -0.35;
    pose.tun = 1;
    if (st.t >= st.dur) go('wake', 5);
  } else if (m === 'wake') {
    WATER = lerp(-0.35, 1.75, smooth(st.t / 2.6));
    pose.tun = 1 - smooth((st.t - 1.4) / 3.4);
    if (st.t >= st.dur) {
      pose.tun = 0;
      go('walk', rr(6, 9));
    }
  }
  if (m !== 'feed') {
    pose.dip = lerp(pose.dip, 0, 1 - Math.exp(-dt * 3));
    stylets.position.z = lerp(stylets.position.z, 0, 1 - Math.exp(-dt * 6));
    bulb.userData.pump = 1;
  }
  ext = 1 - smooth(pose.tun * 1.4);
  speed = lerp(speed, vT, 1 - Math.exp(-dt * 2.5));
  scroll += speed * dt;
  // restore emptied cells once they are far behind (the tile repeats every 20 units)
  for (let i = drained.length - 1; i >= 0; i--) {
    const c = drained[i];
    if (scroll - c.s0 > 8) {
      c.drain = 0;
      drawCell(c);
      leafT.needsUpdate = true;
      drained.splice(i, 1);
    }
  }
  leafT.offset.y = scroll / LL;
  leafB.offset.y = scroll / LL;
  U_SCROLL.value = scroll;

  // body pose: lumbering sway while walking, lower in the tun
  pose.swayPh += dt * speed * 4;
  pose.sway = lerp(pose.sway, ((0.09 * speed) / 0.3) * (1 - pose.tun), 1 - Math.exp(-dt * 2)) + (m === 'feed' ? 0 : 0);
  pose.y = lerp(0.56, 0.4, pose.tun) + 0.02 * Math.sin(t * speed * 12) * (speed / 0.3);
  pose.roll = 0.04 * Math.sin(t * speed * 6) * (speed / 0.3);
  buildBody();

  // head, internal organs
  const R1 = frameAt(1, _P, _Tn, _Sd, _Up);
  basisFrom(head, _P, _Tn, _Up);
  head.scale.setScalar(lerp(1, 0.05, smooth(pose.tun * 1.6)));
  head.position.addScaledVector(_Tn, -0.05 - 0.25 * pose.tun);
  frameAt(0.86, _P, _Tn, _Sd, _Up);
  basisFrom(bulb, _P, _Tn, _Up);
  const pp = bulb.userData.pump || 1;
  bulb.scale.set(pp, pp, (1 / pp) * (1 - 0.3 * pose.tun));
  _tmp.copy(head.position);
  _tmp2.copy(bulb.position);
  _t.subVectors(_tmp, _tmp2);
  buccal.position.copy(_tmp2);
  buccal.quaternion.setFromUnitVectors(UP, _t.clone().normalize());
  buccal.scale.set(1, _t.length(), 1);
  stylets.visible = pose.tun < 0.5;
  const inside = pose.tun < 0.6;
  gutMesh.visible = storage.visible = bulb.visible = buccal.visible = inside;
  eyes.forEach((e) => (e.visible = inside));
  [-1, 1].forEach((s, i) => {
    const R = frameAt(0.9, _P, _Tn, _Sd, _Up);
    eyes[i].position
      .copy(_P)
      .addScaledVector(_Sd, s * R * 0.62)
      .addScaledVector(_Up, R * 0.5);
  });
  for (let i = 0; i < NSC; i++) {
    const [u0, a0, rf, sz, ph] = scParams[i];
    const u = u0 + 0.02 * Math.sin(t * 0.4 + ph),
      a = a0 + 0.3 * Math.sin(t * 0.3 + ph * 2);
    const R = frameAt(u, _P, _Tn, _Sd, _Up) * rf;
    _tmp
      .copy(_P)
      .addScaledVector(_Sd, Math.cos(a) * R)
      .addScaledVector(_Up, Math.sin(a) * R * 0.8);
    _m.compose(_tmp, _q.identity(), _tmp2.setScalar(sz * (1 + 0.15 * Math.sin(t + ph)) * (1 - 0.4 * pose.tun)));
    storage.setMatrixAt(i, _m);
  }
  storage.instanceMatrix.needsUpdate = true;
  M.gut.color.copy(lin(0xb89a6a)).lerp(lin(0x2f9a2a), gutFill);
  M.gut.emissive.copy(lin(0x0a3a08)).multiplyScalar(gutFill);
  M.body.userData.u.uAlpha.value = lerp(0.72, 2.4, smooth(pose.tun * 1.6));
  M.body.userData.u.uRimA.value = lerp(0.55, 1, pose.tun);
  if (m === 'walk') gutFill = Math.max(0.1, gutFill - dt * 0.008);
  M.body.userData.u.uLight.value = lerp(0.52, 0.42, pose.tun);

  // legs: stance feet ride the scrolling leaf; steps follow a slow alternating wave
  for (const L of LEGS) {
    legHome(L, L.home);
    if (ext < 0.98) {
      L.toe.lerp(L.home, 1 - Math.exp(-dt * 4));
      L.step = -1;
      L.grip = lerp(L.grip, 0, 1 - Math.exp(-dt * 3));
      continue;
    }
    if (L.step >= 0) {
      L.step += dt / 0.42;
      const s = smooth(L.step);
      L.toe.lerpVectors(L.lift, L.target, s);
      L.toe.y = lerp(L.lift.y, L.target.y, s) + Math.sin(Math.PI * Math.min(1, L.step)) * 0.2;
      L.grip = Math.max(0, 1 - Math.sin(Math.PI * Math.min(1, L.step)) * 2);
      if (L.step >= 1) {
        L.step = -1;
        L.toe.copy(L.target);
        L.grip = 1;
        nudgeProps(L.toe.x, L.toe.z, 0.18, 0.35);
      }
    } else {
      L.toe.z -= speed * dt;
      L.toe.y = S(L.toe.x);
      L.grip = lerp(L.grip, 1, 1 - Math.exp(-dt * 8));
      const busy = LEGS.some((o) => o.step >= 0 && o.group !== L.group),
        d = L.toe.distanceTo(L.home);
      if ((!busy && d > 0.24) || d > 0.6) {
        L.step = 0;
        L.lift.copy(L.toe);
        L.target.copy(L.home);
        L.target.z += speed > 0.05 ? 0.2 : 0;
        L.target.y = S(L.target.x);
      }
    }
  }
  for (const L of LEGS) {
    const w = m === 'wake' && ext > 0.05 && ext < 0.98 ? 0.08 * Math.sin(t * 9 + L.wig) : 0;
    if (w) {
      L.toe.x += w * dt * 4;
    }
    buildLeg(L, ext);
  }

  // water, props, detritus, chloroplast stream
  WATER = clamp(WATER, -0.4, 2);
  water.position.y = WATER;
  water.visible = WATER > -0.39;
  waveT.offset.set(t * 0.012, -scroll / 7.5 + t * 0.008);
  U_WET.value = smooth((WATER + 0.1) / 1.2);
  leafMat.roughness = lerp(0.75, 0.22, U_WET.value);
  leafMat.emissiveIntensity = lerp(0.1, 0.2, U_WET.value);
  for (const p of props) {
    p.z -= speed * dt;
    if (p.glide && U_WET.value > 0.5) p.z += p.glide * dt * Math.sin(t * 0.2 + p.x);
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const dmp = Math.exp(-dt * 4);
    p.vx *= dmp;
    p.vz *= dmp;
    if (p.z < -13) respawn(p, false);
    p.g.position.set(p.x, S(p.x), p.z);
    p.g.rotation.y = p.ry;
  }
  for (let i = 0; i < DN; i++) {
    const b = dBase[i];
    let z = b[2] - scroll + 0.05 * Math.sin(t * 0.3 + b[3]);
    z = ((((z + 12) % 24) + 24) % 24) - 12;
    const x = b[0] + 0.1 * Math.sin(t * 0.25 + b[3]);
    const y = Math.max(S(x) + 0.02, Math.min(b[1] + 0.08 * Math.sin(t * 0.4 + b[3]), WATER - 0.04));
    dPos.set([x, y, z], i * 3);
  }
  dGeo.attributes.position.needsUpdate = true;
  const mouth = head.position;
  for (let i = 0; i < CN; i++) {
    if (cLife[i] <= 0) {
      cPos[i * 3 + 1] = -99;
      continue;
    }
    cLife[i] -= dt * 1.6;
    const k = smooth(1 - cLife[i]);
    _tmp.lerpVectors(cFrom[i], mouth, k);
    cPos.set([_tmp.x, _tmp.y, _tmp.z], i * 3);
  }
  cGeo.attributes.position.needsUpdate = true;
}
