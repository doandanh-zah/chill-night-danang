// Camera/controller stand-in: position is written by the test; authority is real.
export class LocalPlayer {
  constructor() { Object.assign(this, { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, speed: 0, flash: true, stamina: 1, camOverride: false }); }
  spawnOffset() {} applyCamera() {} settle() {} look() {} toggleCrouch() {} toggleFlash() {} update() {}
}
