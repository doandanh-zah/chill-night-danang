import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Worn VHS look: grain, vignette, chromatic fringe, rolling band, tracking glitches.
// `fear` and `hit` are driven by the game (monster proximity, jumpscares).
// It also does the tone mapping and sRGB output that OutputPass used to do, which
// saves one full-screen pass per frame (noticeable heat on phones).
const VHSShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    fear: { value: 0 },
    hit: { value: 0 },
    dead: { value: 0 },
    clean: { value: 0 },
    res: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, fear, hit, dead, clean; uniform vec2 res; varying vec2 vUv;
    float rnd(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 cc = uv - 0.5;
      uv = 0.5 + cc * (1.0 + 0.035 * dot(cc, cc));
      float band = smoothstep(0.0, 0.02, abs(fract(uv.y * 0.6 - time * 0.07) - 0.5) - 0.47);
      float glitch = step(0.985 - hit * 0.08 - fear * 0.012, rnd(vec2(floor(time * 20.0), floor(uv.y * 40.0))));
      uv.x += (glitch * (rnd(vec2(time, uv.y)) - 0.5) * 0.06) + (1.0 - band) * 0.003 + hit * sin(uv.y * 80.0 + time * 50.0) * 0.003;
      float ab = 0.0012 + fear * 0.004 + hit * 0.006;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + vec2(ab, 0.0)).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - vec2(ab, 0.0)).b;
      #ifdef TONE_MAPPING
        col = toneMapping(col);
      #endif
      col = sRGBTransferOETF(vec4(clamp(col, 0.0, 1.0), 1.0)).rgb;
      // Night grade: drain some colour, open the shadow toe a little and tint the
      // floor cold, so dark streets stay readable without the scene getting bright.
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 0.8);
      col = pow(max(col, 0.0), vec3(0.94));
      col += vec3(0.004, 0.007, 0.012) * (1.0 - lum);
      float n = rnd(uv * res + fract(time * 7.13));
      // High quality keeps the tape look but with finer grain and scanlines.
      col += (n - 0.5) * (0.035 * (1.0 - clean * 0.45) + fear * 0.04 + hit * 0.14);
      col *= 1.0 - 0.04 * (1.0 - clean * 0.6) + 0.04 * (1.0 - clean * 0.6) * sin(uv.y * res.y * 1.4);
      col *= mix(1.0, 0.82, 1.0 - band);
      float v = (1.0 - smoothstep(0.2, 0.85, length(cc) * (1.0 + fear * 0.35)));
      col *= mix(0.4, 1.0, v);
      col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.75, 0.7), dead * 0.85);
      col = mix(col, vec3(0.5, 0.0, 0.0), hit * 0.18);
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) col = vec3(0.0);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    // High: 4× MSAA on the scene target instead of a 2× pixel ratio; smoother
    // edges for far fewer shaded pixels.
    const samples = quality === 'high' ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality === 'high') {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.5, 0.88);
      this.composer.addPass(this.bloom);
    }
    this.vhs = new ShaderPass(VHSShader);
    this.composer.addPass(this.vhs);
    this.u = this.vhs.uniforms;
    this.u.clean.value = quality === 'high' ? 1 : 0;
  }

  dispose() {
    for (const pass of this.composer.passes) pass.dispose?.();
    this.composer.dispose();
  }

  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.u.res.value.set(w * pr, h * pr);
  }

  render(t, fear, hit, dead) {
    this.u.time.value = t;
    this.u.fear.value = fear;
    this.u.hit.value = hit;
    this.u.dead.value = dead;
    this.composer.render();
  }
}
