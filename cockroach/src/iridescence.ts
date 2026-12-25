/** Colours that drift around the wheel, shared so shell, wings and hair move through them together. */
import { iridescent } from './finish';

/** Turns of the colour wheel per second, as written into shaders. */
export const HUE_DRIFT = iridescent ? '0.05' : '0.0';

export const HUE_GLSL = `
vec3 hueColour(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return pow(clamp(l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0)), 0.0, 1.0), vec3(2.2));
}
`;
