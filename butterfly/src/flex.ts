/** Wing bending: the span curls and the chord twists as air pushes on the stroke. */

/** Shared by a wing's membrane, its shadow and the hairs along its edge. */
export interface Flex {
  uBend: { value: number };
  uTwist: { value: number };
  /** Distance from hinge to tip. */
  uSpan: { value: number };
}
export const makeFlex = (span: number): Flex => ({ uBend: { value: 0 }, uTwist: { value: 0 }, uSpan: { value: span } });

/** Wings lie flat in x (outwards) and z (forwards), so bending only lifts y. */
export const FLEX_GLSL = `
uniform float uBend, uTwist, uSpan;
float flexLift(vec3 p) {
  float out01 = max(p.x, 0.0) / uSpan;
  return uBend * out01 * out01 * uSpan + uTwist * p.z * out01;
}
vec3 flexNormal(vec3 p, vec3 n) {
  float out01 = max(p.x, 0.0) / uSpan;
  return normalize(n - n.y * vec3(2.0 * uBend * out01 + uTwist * p.z / uSpan, 0.0, uTwist * out01));
}
`;
