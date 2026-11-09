import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { boundedPixelRatio, renderBudget } from './web-demo/render/quality.js';
import { createAnalogSignal } from './miquang/render/analog.js';

// Full-viewport old-tape texture. Tiny tracking/color offsets always clamp to
// half-texel edges: no barrel warp, opaque mask, bloom or synthetic black border.
const VHSShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, fear: { value: 0 },
    hit: { value: 0 }, dead: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
    analog: { value: new THREE.Vector4() }, grainTime: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time, fear, hit, dead;
    uniform vec2 res;
    uniform vec4 analog;
    uniform float grainTime;
    varying vec2 vUv;
    float tapeHash(vec2 p){
      p=fract(p*vec2(123.34,345.45));
      p+=dot(p,p+34.345);
      return fract(p.x*p.y);
    }
    void main(){
      vec2 pixel=1.0/max(res,vec2(1.0));
      vec2 edge=0.5*pixel;
      float row=floor(vUv.y*res.y/12.0);
      float track=(tapeHash(vec2(row,grainTime))-0.5)*analog.w;
      vec2 uv=clamp(vUv+vec2(track*pixel.x,0.0),edge,vec2(1.0)-edge);
      vec3 col=texture2D(tDiffuse,uv).rgb;
      if(hit>0.001 || analog.z>0.001){
        vec2 fringe=vec2(0.0015*hit+pixel.x*analog.z,0.0);
        col.r=texture2D(tDiffuse,clamp(uv+fringe,edge,vec2(1.0)-edge)).r;
        col.b=texture2D(tDiffuse,clamp(uv-fringe,edge,vec2(1.0)-edge)).b;
      }
      #ifdef TONE_MAPPING
        col=toneMapping(col);
      #endif
      col=sRGBTransferOETF(vec4(max(col,vec3(0.0)),1.0)).rgb;
      // Signed grain and a faint stable line texture in display space. No
      // exposure pumping: the torch's midtones and surface detail remain lit.
      float grain=tapeHash(floor(vUv*res)+vec2(grainTime,grainTime*0.73))-0.5;
      float scan=sin(vUv.y*res.y*3.14159265)*analog.y;
      col=col*(1.0-scan)+grain*analog.x;
      float rim=smoothstep(0.24,0.72,length(vUv-0.5));
      col*=1.0-rim*clamp(fear,0.0,1.0)*0.18;
      float luma=dot(col,vec3(0.3,0.59,0.11));
      col=mix(col,vec3(luma)*vec3(1.0,0.85,0.82),clamp(dead,0.0,1.0)*0.7);
      col=mix(col,vec3(0.42,0.02,0.015),clamp(hit,0.0,1.0)*0.12);
      gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera, quality, options = {}) {
    this.renderer = renderer;
    this.quality = quality;
    this.budget = renderBudget(quality);
    this.analog = createAnalogSignal({ quality,
      reducedMotion: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
      ...options.analog });
    // High retains 2x scene MSAA. No bloom chain: emissive surfaces remain
    // readable without broad glow or thirteen extra full-screen draw calls.
    const samples = Math.min(this.budget.samples, renderer.capabilities.maxSamples || 0);
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    // Only RenderPass needs depth/MSAA. Keep its target stable between frames;
    // the final screen pass otherwise swaps both targets and needlessly creates
    // two multisampled scene framebuffers over consecutive frames.
    this.composer.renderTarget2.samples = 0;
    this.composer.renderTarget2.depthBuffer = false;
    this.composer.addPass(new RenderPass(scene, camera));
    this.vhs = new ShaderPass(VHSShader);
    this.composer.addPass(this.vhs);
    this.u = this.vhs.uniforms;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const pass of this.composer.passes) pass.dispose?.();
    this.composer.dispose();
  }

  setAnalog(options) { if (!this.disposed) this.analog.configure(options); }
  triggerAnalog(kind = 'threat') { return !this.disposed && this.analog.trigger(kind); }
  resetAnalog() { if (!this.disposed) this.analog.reset(); }

  // Match render()'s RenderPass input target, not the default framebuffer.
  // In local r186 compileAsync dispatches compile() synchronously, then only
  // polls readiness. Restore target immediately before awaiting that promise;
  // never leave shared renderer state bound across event-loop turns.
  async compileSceneAsync(scene, camera) {
    if (this.disposed) return false;
    const renderer = this.renderer;
    const previous = renderer.getRenderTarget();
    const cubeFace = renderer.getActiveCubeFace?.() ?? 0;
    const mipLevel = renderer.getActiveMipmapLevel?.() ?? 0;
    let pending;
    try {
      renderer.setRenderTarget(this.composer.renderTarget1);
      pending = typeof renderer.compileAsync === 'function' ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera);
    } finally {
      renderer.setRenderTarget(previous, cubeFace, mipLevel);
    }
    await pending;
    return !this.disposed;
  }

  setSize(w, h, pr) {
    if (this.disposed) return;
    w = Number.isFinite(w) ? Math.max(1, Math.round(w)) : 1;
    h = Number.isFinite(h) ? Math.max(1, Math.round(h)) : 1;
    pr = boundedPixelRatio(w, h, pr, this.quality);
    // Main may request a larger DPR before calling us again. Bound the actual
    // default framebuffer as well as HDR targets, even on an unchanged resize.
    if (this.renderer.getPixelRatio() !== pr) this.renderer.setPixelRatio(pr);
    if (this.width === w && this.height === h && this.pixelRatio === pr) return;
    const oldRatio = this.pixelRatio;
    this.width = w;
    this.height = h;
    this.pixelRatio = pr;
    if (oldRatio !== pr) this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.u.res.value.set(w * pr, h * pr);
  }

  render(t, fear, hit, dead) {
    if (this.disposed) return;
    this.u.time.value = Number.isFinite(t) && t >= 0 && t <= 1e9 ? t % 1024 : 0;
    this.u.fear.value = Math.max(0, Math.min(1, Number.isFinite(fear) ? fear : 0));
    this.u.hit.value = Math.max(0, Math.min(1, Number.isFinite(hit) ? hit : 0));
    this.u.dead.value = Math.max(0, Math.min(1, Number.isFinite(dead) ? dead : 0));
    const tape = this.analog.sample(t, this.u.fear.value);
    this.u.analog.value.set(tape.grain, tape.scan, tape.chroma, tape.tracking);
    this.u.grainTime.value = tape.grainTime;
    this.composer.readBuffer = this.composer.renderTarget1;
    this.composer.writeBuffer = this.composer.renderTarget2;
    this.composer.render();
  }
}
