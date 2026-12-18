import * as THREE from 'three';
import type { Style } from './palette';

const MAX_RIPPLES = 8;

const vertex = /* glsl */ `
uniform float uTime;
varying vec3 vPos;
void main() {
  vec3 p = position;
  p.z += sin(p.x * 0.55 + uTime * 0.9) * 0.04 + sin(p.y * 0.8 + uTime * 1.3) * 0.03; // plane is rotated: local z is up
  vec4 w = modelMatrix * vec4(p, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragment = /* glsl */ `
uniform float uTime, uPattern, uOpacity, uFogNear, uFogFar;
uniform vec3 uDeep, uShallow, uLine, uFog, uCam, uSky, uSunCol, uSunDir;
uniform vec4 uRipples[${MAX_RIPPLES}];
varying vec3 vPos;

// Seigaiha: rows of overlapping concentric half-circles.
float seigaiha(vec2 p) {
  p.y *= 2.0;
  float row = floor(p.y);
  p.x += mod(row, 2.0) * 0.5;
  vec2 f = fract(p) - vec2(0.5, 0.0);
  f.y *= 0.5;
  float r = length(f) * 2.0;
  if (r > 1.0) return 0.0;
  return smoothstep(0.12, 0.0, abs(fract(r * 3.0) - 0.5) - 0.32);
}

void main() {
  float d = distance(vPos, uCam);
  vec3 col = mix(uShallow, uDeep, smoothstep(3.0, 26.0, d));
  float near = 1.0 - smoothstep(5.0, 20.0, d);
  if (uPattern > 0.5 && uPattern < 1.5) {
    vec2 p = vPos.xz * vec2(1.1, 1.4) + vec2(uTime * 0.03, uTime * 0.05);
    float aa = 1.0 - smoothstep(0.12, 0.3, max(fwidth(p.x), fwidth(p.y) * 2.0)); // pattern finer than the pixels
    col = mix(col, uLine, seigaiha(p) * 0.28 * near * aa);
  } else if (uPattern > 1.5) {
    float wave = abs(fract(vPos.z * 0.9 + sin(vPos.x * 0.45 + uTime * 0.35) * 0.35) - 0.5);
    float stroke = smoothstep(0.035, 0.0, wave) * step(0.15, sin(vPos.x * 1.7 + vPos.z * 0.6));
    col = mix(col, uLine, stroke * 0.55 * near);
  } else {
    col += 0.05 * sin(vPos.x * 1.8 + uTime) * sin(vPos.z * 2.1 + uTime * 1.2) * near;
  }
  // Small wind waves only tilt the surface: the horizon shows at grazing angles (fresnel),
  // and sun glints sparkle in crisp flecks, kept graphic like a woodblock print.
  vec2 q = vPos.xz;
  vec2 g = vec2(1.3, 0.6) * cos(dot(q, vec2(1.3, 0.6)) + uTime * 1.4) * 0.05
         + vec2(-0.7, 1.9) * cos(dot(q, vec2(-0.7, 1.9)) + uTime * 1.9) * 0.035
         + vec2(3.1, -1.2) * cos(dot(q, vec2(3.1, -1.2)) - uTime * 2.4) * 0.025;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(uCam - vPos);
  col = mix(col, uSky, pow(1.0 - max(dot(n, v), 0.0), 4.0) * 0.35);
  float spec = pow(max(dot(n, normalize(uSunDir + v)), 0.0), 260.0);
  col = mix(col, uSunCol, smoothstep(0.35, 0.7, spec) * 0.7 * smoothstep(5.0, 12.0, d) * (1.0 - smoothstep(30.0, 60.0, d))); // glitter lane toward the sun
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRipples[i];
    float age = uTime - r.z;
    if (age > 0.0 && age < 2.6) {
      float dist = distance(vPos.xz, r.xy);
      float ring = smoothstep(0.05, 0.0, abs(dist - age * 0.9)) + 0.6 * smoothstep(0.04, 0.0, abs(dist - age * 0.6));
      col = mix(col, uLine, clamp(ring, 0.0, 1.0) * (1.0 - age / 2.6) * r.w);
    }
  }
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));
  // clearer near the viewer so the koi show through, denser toward the horizon
  gl_FragColor = vec4(col, mix(0.45, uOpacity, smoothstep(2.0, 12.0, d)));
  #include <colorspace_fragment>
}`;

export function createWater(time: { value: number }) {
  const uniforms = {
    uTime: time,
    uPattern: { value: 1 }, uOpacity: { value: 0.85 }, uFogNear: { value: 14 }, uFogFar: { value: 60 },
    uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() },
    uLine: { value: new THREE.Color() }, uFog: { value: new THREE.Color() },
    uCam: { value: new THREE.Vector3() },
    uSky: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(9, 16, -70).normalize() }, // toward the sun disc in the sky
    uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140, 80, 80),
    new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  let next = 0;
  return {
    mesh,
    setStyle(s: Style) {
      uniforms.uDeep.value.set(s.water.deep); uniforms.uShallow.value.set(s.water.shallow);
      uniforms.uLine.value.set(s.water.line); uniforms.uFog.value.set(s.fog);
      uniforms.uSky.value.set(s.sky[2]); uniforms.uSunCol.value.set('#FFF4DC');
      uniforms.uPattern.value = s.water.pattern; uniforms.uOpacity.value = s.water.opacity;
      uniforms.uFogNear.value = s.fogNear; uniforms.uFogFar.value = s.fogFar;
    },
    /** strength 0–1: a tap is strong, a nibbling float is faint. */
    ripple(x: number, z: number, strength = 1) {
      uniforms.uRipples.value[next].set(x, z, time.value, strength);
      next = (next + 1) % MAX_RIPPLES;
    },
    setCamera(p: THREE.Vector3) { uniforms.uCam.value.copy(p); },
  };
}
