import * as THREE from 'three';
import { PLAYER, NOISE, partySpawnOffset } from './config.js';
import { PROPS } from './level.js';

// First-person controller for the local survivor.
export class LocalPlayer {
  constructor(level, camera, audio, hooks) {
    this.L = level;
    this.cam = camera;
    this.audio = audio;
    this.hooks = hooks; // { noise(x,z,r,spot), flashChanged() }
    const [sx, sz] = level.center(level.spawnCell);
    this.x = sx;
    this.z = sz;
    this.yaw = 0;
    this.pitch = 0;
    this.vx = 0;
    this.vz = 0;
    this.eye = PLAYER.eye;
    this.crouch = false;
    this.flash = true;
    this.sprinting = false;
    this.stamina = 1;
    this.exhausted = false;
    this.breath = 1;
    this.holding = false;
    this.gaspLock = 0;
    this.breathNoiseT = 0;
    this.hidden = null; // hide spot object
    this.hideYaw = 0;
    this.bob = 0;
    this.stepAcc = 0;
    this.shake = 0;
    this.speed = 0;
    this.camOverride = false;
    this.lean = 0; // camera roll into bike turns
    // Ground under us (level.surfaceAt) and a smoothed camera base, so ramps
    // and steps never snap the view.
    this.groundY = level.heightAt(sx, sz);
    this.camY = this.groundY;
  }

  settle(dt) {
    this.groundY = this.L.surfaceAt(this.x, this.z, this.groundY);
    const d = this.groundY - this.camY;
    this.camY = Math.abs(d) > 2.5 ? this.groundY : this.camY + d * (1 - Math.exp(-dt * 16));
  }

  spawnOffset(index) {
    const offset = partySpawnOffset(index);
    this.x += offset.x;
    this.z += offset.z;
    this.L.collide(this, PLAYER.radius);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.45, 1.45);
    if (this.hidden) {
      const lim = this.hidden.type === 'locker' ? 0.55 : 0.8;
      let d = this.yaw - this.hideYaw;
      d -= Math.PI * 2 * Math.floor((d + Math.PI) / (Math.PI * 2));
      d = THREE.MathUtils.clamp(d, -lim, lim);
      this.yaw = this.hideYaw + d;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.35, 0.3);
    }
  }

  toggleCrouch() {
    this.crouch = !this.crouch;
  }

  toggleFlash() {
    this.flash = !this.flash;
    this.audio.play('click', { vol: 0.5, rate: 1.4 });
    this.hooks.flashChanged?.();
  }

  enterHide(spot) {
    this.hidden = spot;
    this.hideYaw = Math.atan2(-spot.nx, -spot.nz);
    this.yaw = this.hideYaw;
    this.pitch = spot.type === 'desk' ? 0.05 : 0;
    this.vx = this.vz = 0;
    this.breath = Math.max(this.breath, 0.6);
    this.audio.play(spot.type === 'locker' ? 'latch' : 'creak1', { vol: 0.7, reverb: 0.3 });
  }

  exitHide() {
    const s = this.hidden;
    if (!s) return;
    this.hidden = null;
    this.x = s.exitX;
    this.z = s.exitZ;
    this.L.collide(this, PLAYER.radius);
    this.groundY = this.camY = this.L.surfaceAt(this.x, this.z, this.groundY);
    this.holding = false;
    this.audio.play(s.type === 'locker' ? 'dooropen' : 'creak2', { vol: 0.6, reverb: 0.3 });
  }

  update(dt, input, t, monsterNear) {
    if (this.hidden) {
      this.updateHidden(dt, input, monsterNear);
      this.applyCamera(t);
      return;
    }
    const mv = input.move;
    const moving = Math.hypot(mv.x, mv.y) > 0.1;
    let speed = PLAYER.walk;
    const wantSprint = input.sprint && moving && mv.y < 0.3 && !this.crouch;
    this.sprinting = wantSprint && !this.exhausted && this.stamina > 0;
    if (this.crouch) speed = PLAYER.crouch;
    else if (this.sprinting) speed = PLAYER.sprint;
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt / PLAYER.staminaSeconds);
      if (this.stamina === 0) this.exhausted = true;
    } else {
      this.stamina = Math.min(1, this.stamina + dt / PLAYER.staminaRegenSeconds);
      if (this.stamina > 0.35) this.exhausted = false;
    }
    if (this.exhausted && !this.crouch) speed = Math.min(speed, PLAYER.walk * 0.8);

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // Camera forward is (-sin, -cos); right is (cos, -sin).
    const wx = mv.x * cos + mv.y * sin;
    const wz = -mv.x * sin + mv.y * cos;
    const k = 1 - Math.exp(-dt * 12);
    this.vx += (wx * speed - this.vx) * k;
    this.vz += (wz * speed - this.vz) * k;
    const ox = this.x;
    const oz = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.L.collide(this, PLAYER.radius);
    this.settle(dt);
    const moved = Math.hypot(this.x - ox, this.z - oz);
    this.speed = moved / Math.max(dt, 1e-4);

    // Footsteps: sound + noise the entity can hear.
    const stride = this.crouch ? 1.0 : this.sprinting ? 2.3 : 1.55;
    this.stepAcc += moved;
    this.bob += moved * ((Math.PI * 2) / (stride * 2));
    if (this.stepAcc >= stride) {
      this.stepAcc = 0;
      const vol = this.crouch ? 0.12 : this.sprinting ? 0.75 : 0.4;
      this.audio.play(`step${(Math.random() * 5) | 0}`, { vol, rate: 0.85 + Math.random() * 0.25, reverb: this.crouch ? 0 : 0.25 });
      if (!this.crouch) this.hooks.noise(this.x, this.z, this.sprinting ? NOISE.sprintStep : NOISE.walkStep, null);
    }
    const targetEye = this.crouch ? PLAYER.crouchEye : PLAYER.eye;
    this.eye += (targetEye - this.eye) * (1 - Math.exp(-dt * 10));
    this.applyCamera(t);
  }

  updateHidden(dt, input, monsterNear) {
    this.gaspLock = Math.max(0, this.gaspLock - dt);
    this.holding = input.holdBreath && this.gaspLock <= 0 && this.breath > 0;
    if (this.holding) {
      this.breath = Math.max(0, this.breath - dt / PLAYER.breathSeconds);
      if (this.breath === 0) {
        // Out of air: a loud gasp gives the spot away.
        this.holding = false;
        this.gaspLock = 2.5;
        this.audio.play('mbreath', { vol: 1, rate: 1.6 });
        this.hooks.noise(this.hidden.x, this.hidden.z, NOISE.gasp, this.hidden.id);
      }
    } else {
      this.breath = Math.min(1, this.breath + dt / PLAYER.breathRegenSeconds);
      this.breathNoiseT -= dt;
      if (monsterNear && this.breathNoiseT <= 0) {
        this.breathNoiseT = 0.8;
        this.hooks.noise(this.hidden.x, this.hidden.z, NOISE.breath, this.hidden.id);
      }
    }
    this.speed = 0;
  }

  applyCamera(t) {
    if (this.camOverride) return;
    const c = this.cam;
    if (this.hidden) {
      const s = this.hidden;
      const h = s.type === 'locker' ? 1.55 : 0.42;
      const back = s.type === 'locker' ? 0.05 : -0.15;
      c.position.set(s.x + s.nx * back, h + this.L.heightAt(s.x, s.z), s.z + s.nz * back);
    } else {
      const amp = this.crouch ? 0.02 : this.sprinting ? 0.07 : 0.04;
      const bobY = Math.sin(this.bob * 2) * amp * Math.min(1, this.speed / 2);
      c.position.set(this.x, this.eye + bobY + this.camY, this.z);
    }
    let sx = 0;
    let sy = 0;
    if (this.shake > 0) {
      sx = (Math.random() - 0.5) * this.shake * 0.06;
      sy = (Math.random() - 0.5) * this.shake * 0.06;
    }
    const roll = this.hidden ? 0 : Math.sin(this.bob) * 0.006 * Math.min(1, this.speed / 3);
    c.rotation.set(this.pitch + sy, this.yaw + sx, roll + this.lean, 'YXZ');
  }

  get flags() {
    return (this.crouch ? 1 : 0) | (this.flash ? 2 : 0) | (this.sprinting ? 16 : 0);
  }
}

export const HIDE_RANGE = PROPS.LOCKER.d / 2 + 1.5;
