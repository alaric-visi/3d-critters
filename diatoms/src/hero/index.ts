/** THE LARGE DIATOM: a round, ribbed cell in the middle of the scene that keeps dividing. */
import { addBody } from '../bodies';
import { spawnBubble } from '../bubbles';
import { camera } from '../scene';
import { V3, makeRng, reduceMotion } from '../utils';
import { HeroCell } from './cell';
import { Division } from './division';

const { rnd, rr } = makeRng(8128);
const BUBBLES_PER_SECOND = 4;

export const hero = addBody();
const stays = new HeroCell('top');
const leaves = new HeroCell('bottom');
hero.add(stays.node, leaves.node);

const division = new Division();
const departure = { dir: V3(), spin: V3() };

function chooseDeparture() {
  departure.dir.set(rr(-1, 1), -0.4, rr(-1, 1)).normalize();
  departure.spin.set(rr(-0.6, 0.6), rr(-0.6, 0.6), rr(-0.6, 0.6));
}

function divide(dt: number) {
  if (!reduceMotion && division.advance(dt) === 'drift') chooseDeparture();
  const pose = division.pose();
  stays.layOut(pose.stays);
  leaves.layOut(pose.leaves);
  leaves.node.position.addScaledVector(departure.dir, pose.away * 5);
  const { x, y, z } = departure.spin.clone().multiplyScalar(pose.away * 3);
  leaves.node.rotation.set(x, y, z);
  leaves.fade.value = pose.fade;
  leaves.node.visible = pose.fade > 0.02;
  return pose.apart;
}

/** While joined they are one body; once apart, the farther is drawn first. */
function orderDaughters(apart: boolean) {
  hero.updateMatrixWorld(true);
  const eye = hero.worldToLocal(camera.position.clone());
  const stayingIsNearer = eye.distanceTo(stays.node.position) < eye.distanceTo(leaves.node.position);
  stays.drawAfterSister(apart && stayingIsNearer);
  leaves.drawAfterSister(apart && !stayingIsNearer);
}

/** Photosynthesis gives off oxygen. */
function breathe(dt: number) {
  if (rnd() >= dt * BUBBLES_PER_SECOND) return;
  const cell = rnd() < 0.5 || !leaves.isLiving ? stays : leaves;
  spawnBubble(cell.chloroplastAt(rnd()));
}

export function updateHero(dt: number, t: number) {
  const apart = divide(dt);
  stays.pulse(t);
  leaves.pulse(t);
  hero.rotation.set(0.55 + 0.12 * Math.sin(t * 0.11), t * 0.06, 0.2 * Math.sin(t * 0.08));
  hero.position.y = 0.15 * Math.sin(t * 0.2);
  orderDaughters(apart);
  breathe(dt);
}
