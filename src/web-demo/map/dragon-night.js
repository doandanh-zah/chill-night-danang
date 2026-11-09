import * as THREE from 'three';

// Fixed pools, no extra point lights. Reuse DragonBridge.fireLight.
export class DragonNightEffects {
  constructor(dragon) {
    this.dragon = dragon;
    this.group = new THREE.Group(); this.group.name = 'night1-dragon-smoke-ember';
    dragon.group.add(this.group);
    const texture = dragon.world.tex.smoke;
    this.smoke = Array.from({ length: dragon.world.quality === 'low' ? 12 : 24 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: 0x252a30, transparent: true, opacity: 0, depthWrite: false, fog: true }));
      this.group.add(s); return { s, life: 0, total: 0, v: new THREE.Vector3() };
    });
    const glow = dragon.world.tex.glowWarm;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.group.add(this.flash);
    this.ember = Array.from({ length: 7 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      s.visible = false; this.group.add(s); return s;
    });
    this.budget = 0;
    this.toward = new THREE.Vector3();
  }
  update(t, dt, state, camPos) {
    const d = this.dragon;
    this.flash.visible = state.fire > 0;
    this.flash.position.copy(d.mouth); this.flash.position.y += 5;
    this.flash.scale.setScalar(32 + state.fire * 30);
    this.flash.material.opacity = state.fire * 0.25;
    this.budget = state.smoke ? Math.min(2, this.budget + dt * 12) : 0;
    for (const p of this.smoke) {
      if (p.life <= 0 && this.budget >= 1) {
        this.budget--;
        p.life = p.total = 3.5 + Math.random() * 1.5;
        p.s.position.copy(d.mouth);
        p.v.set(1.5 + Math.random() * 2, 4 + Math.random() * 3, (Math.random() - 0.5) * 2);
      }
      p.life -= dt;
      p.s.visible = p.life > 0;
      if (!p.s.visible) continue;
      p.s.position.addScaledVector(p.v, dt);
      const k = 1 - p.life / p.total;
      p.s.scale.setScalar(2.5 + Math.sqrt(k) * 18);
      p.s.material.opacity = Math.min(1, k * 5) * Math.pow(1 - k, 1.2) * 0.75;
    }
    for (const [i, s] of this.ember.entries()) {
      s.visible = state.ember;
      if (!s.visible) continue;
      const flicker = 0.88 + Math.sin(t * 7.3) * 0.07 + Math.sin(t * 13.7) * 0.05;
      s.position.copy(d.mouth);
      if (i < 3) {
        s.scale.setScalar([3.2 * flicker, 9, 26][i]);
        s.material.opacity = [0.95, 0.6, 0.22][i] * flicker;
        s.material.color.setRGB(1, [0.7, 0.4, 0.28][i], [0.38, 0.08, 0.04][i]);
      } else {
        const ph = (t * 1.6 + (i - 3) / 4) % 1;
        s.position.y += 0.4 + ph * 3.2;
        s.position.z += Math.sin(i * 2.3 + t * 3) * 0.6;
        s.scale.set(2.2 - ph * 1.4, 3.5 - ph * 2, 1);
        s.material.opacity = (1 - ph) * Math.min(1, ph * 6) * 0.9;
      }
      // Unity CNDGlow._Pull: move toward the camera along the sight ray,
      // scaling by the depth ratio to preserve the projected position/size.
      // Moving west by a fixed 35m would make the ember float beside the head.
      if (camPos) {
        const toward = this.toward.subVectors(camPos, s.position);
        const distance = toward.length(), pull = Math.min(35, distance * 0.6);
        if (distance > 0.001) {
          s.position.addScaledVector(toward, pull / distance);
          s.scale.multiplyScalar((distance - pull) / distance);
        }
      }
    }
  }
}
