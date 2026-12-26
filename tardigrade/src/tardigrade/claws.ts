/** Hard parts outside the skin: two double claws on every foot, and the ring of blades around the mouth. */
import * as THREE from 'three';
import { merge, paint, sweep, taper } from '../geometry';
import { scene } from '../scene';
import { surface } from '../surface';
import { TAU, V3 } from '../utils';
import { LEG_PLANS, attach, bodyPull, clawBone, footHeading, skinned, type LegPlan } from './rig';

/** One claw reaching out along +z and hooking down. */
const hook = (reach: number, arch: number, width: number) =>
  sweep([V3(0, -0.012, 0), V3(0, arch * 0.8, reach * 0.3), V3(0, arch, reach * 0.62), V3(0, arch * 0.2, reach * 0.93), V3(0, -0.075, reach)], taper(width, width * 0.12), 18, 8);

/** Two double claws, each a long and a short hook from one base. */
const CLAWS = [
  { spread: 0.42, reach: 0.2, arch: 0.05, width: 0.019 },
  { spread: 0.2, reach: 0.135, arch: 0.035, width: 0.014 },
  { spread: -0.42, reach: 0.2, arch: 0.05, width: 0.019 },
  { spread: -0.2, reach: 0.135, arch: 0.035, width: 0.014 },
];

const foot = (plan: LegPlan) =>
  merge(
    CLAWS.map(({ spread, reach, arch, width }) =>
      hook(reach, arch, width)
        .translate(0, 0, 0.085)
        .rotateY(footHeading(plan) + spread),
    ),
  ).translate(plan.foot.x, plan.foot.y - 0.03, plan.foot.z);

const BLADES = 14;
const blades = Array.from({ length: BLADES }, (_, i) =>
  sweep([V3(0, 0.05, 1.42), V3(0, 0.062, 1.462), V3(0, 0.044, 1.49)], taper(0.0115, 0.004), 6, 5).rotateZ((i / BLADES) * TAU),
);

/** `aAlong`: 0 at the root of a claw, 1 at its tip. */
const rooted = (g: THREE.BufferGeometry, root: THREE.Vector3, reach: number) => paint(g, 'aAlong', 1, (p) => [Math.min(1, p.distanceTo(root) / reach)]);
const pieces = LEG_PLANS.map((plan, leg) => attach(rooted(foot(plan), plan.foot, 0.3), () => [[clawBone(leg), 1]]));
pieces.push(...blades.map((g) => attach(rooted(g, V3(0, 0, 1.4), 0.1), (p) => bodyPull(p.z))));

const claws = skinned(
  merge(pieces),
  surface(
    {
      varyings: 'varying float vAlong;',
      vertexHead: 'attribute float aAlong;',
      vertex: 'vAlong = aAlong;',
      paint: `
        own = mix(vec3(0.26, 0.13, 0.06), vec3(0.6, 0.52, 0.38), smoothstep(0.25, 0.9, vAlong));
        glow = own * 0.1 + hueColour(uTime * 0.02 + 0.1 + 0.4 * (1.0 - facing), 0.8, 0.55) * 0.25 * pow(1.0 - facing, 2.0);
        through = 0.5;
        film = 1.0;
        dazzle = 0.6;
        rough = 0.25;`,
    },
  ),
);
claws.castShadow = true;
scene.add(claws);
