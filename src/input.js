export const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.edges = new Set();
    this.lookDX = 0;
    this.lookDY = 0;
    this.sensitivity = 1;
    this.enabled = false;
    this.joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
    this.lookTouch = null;
    this.touchHeld = new Set();
    this.touchSprint = false;
    this.locked = false;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (!this.enabled || e.target.closest?.('dialog,input,select,textarea')) return;
      if (e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
      this.edges.add(e.code);
      if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.lookDX += e.movementX * 0.0022 * this.sensitivity;
      this.lookDY += e.movementY * 0.0022 * this.sensitivity;
    });
    addEventListener('mousedown', (e) => {
      if (this.enabled && this.locked && e.button === 0) this.edges.add('Mouse0');
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.onLockChange?.(this.locked);
    });

    if (isTouch) this.bindTouch();
  }

  requestLock() {
    if (isTouch) return;
    // Browsers may refuse (embedded frames, no recent gesture); the lock hint stays up then.
    const ignore = () => {};
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      p?.catch?.(() => this.canvas.requestPointerLock()?.catch?.(ignore));
    } catch {
      try {
        this.canvas.requestPointerLock()?.catch?.(ignore);
      } catch {}
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  bindTouch() {
    const joyEl = document.getElementById('joy');
    const knob = document.getElementById('joy-knob');
    // Touch HUD scale (--ui in style.css). Landscape phones, especially in-app
    // browsers with their own toolbars, can be under 300 CSS px tall; the
    // controls sized for ~440 px then covered most of the view.
    let ui = 1;
    const fit = () => {
      const h = window.visualViewport?.height ?? innerHeight;
      const w = window.visualViewport?.width ?? innerWidth;
      ui = Math.max(0.55, Math.min(1, h / 440, w / 860));
      document.documentElement.style.setProperty('--ui', ui.toFixed(3));
    };
    fit();
    addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    let R = 55;
    const onStart = (e) => {
      if (!this.enabled || e.target.closest?.('dialog,input,select,textarea,button,summary,a')) return;
      for (const t of e.changedTouches) {
        const el = t.target;
        if (el.closest && el.closest('[data-act]')) continue;
        if (t.clientX < innerWidth * 0.42 && this.joy.id === null) {
          this.joy.id = t.identifier;
          this.joy.ox = t.clientX;
          this.joy.oy = t.clientY;
          R = 55 * ui;
          joyEl.style.display = 'block';
          joyEl.style.left = `${t.clientX - 70 * ui}px`;
          joyEl.style.top = `${t.clientY - 70 * ui}px`;
          knob.style.transform = 'translate(0px,0px)';
        } else if (this.lookTouch === null) {
          this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, t0: performance.now(), moved: 0 };
        }
      }
    };
    const onMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) {
          let dx = t.clientX - this.joy.ox;
          let dy = t.clientY - this.joy.oy;
          const len = Math.hypot(dx, dy);
          if (len > R) {
            dx = (dx / len) * R;
            dy = (dy / len) * R;
          }
          this.joy.x = dx / R;
          this.joy.y = dy / R;
          knob.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
          const dx = t.clientX - this.lookTouch.x;
          const dy = t.clientY - this.lookTouch.y;
          this.lookTouch.moved += Math.abs(dx) + Math.abs(dy);
          this.lookDX += dx * 0.0055 * this.sensitivity;
          this.lookDY += dy * 0.0055 * this.sensitivity;
          this.lookTouch.x = t.clientX;
          this.lookTouch.y = t.clientY;
        }
      }
      if (this.enabled && e.cancelable) e.preventDefault();
    };
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) {
          this.joy.id = null;
          this.joy.x = this.joy.y = 0;
          joyEl.style.display = 'none';
        } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
          if (this.lookTouch.moved < 8 && performance.now() - this.lookTouch.t0 < 250) this.edges.add('Tap');
          this.lookTouch = null;
        }
      }
    };
    addEventListener('touchstart', onStart, { passive: true });
    addEventListener('touchmove', onMove, { passive: false });
    addEventListener('touchend', onEnd);
    addEventListener('touchcancel', onEnd);

    for (const btn of document.querySelectorAll('[data-act]')) {
      const act = btn.dataset.act;
      btn.addEventListener('touchstart', (e) => {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        this.touchHeld.add(act);
        this.edges.add(`T:${act}`);
        btn.classList.add('down');
        if (act === 'sprint') {
          this.touchSprint = !this.touchSprint;
          btn.classList.toggle('on', this.touchSprint);
        }
      });
      const up = (e) => {
        if (e.cancelable) e.preventDefault();
        this.touchHeld.delete(act);
        btn.classList.remove('down');
      };
      btn.addEventListener('touchend', up);
      btn.addEventListener('touchcancel', up);
    }
  }

  get move() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    x += this.joy.x;
    y += this.joy.y;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  get sprint() {
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) return true;
    if (this.touchSprint) return true;
    return Math.hypot(this.joy.x, this.joy.y) > 0.97 && this.joy.y < -0.5;
  }

  // Sustained V2 ritual interaction.
  get interactHeld() {
    return this.keys.has('KeyE') || this.touchHeld.has('interact');
  }

  get holdBreath() {
    return this.keys.has('Space') || this.touchHeld.has('breath');
  }

  // Edge-triggered actions; call once per frame.
  takeActions() {
    const e = this.edges;
    const a = {
      interact: e.has('KeyE') || e.has('T:interact'),
      map: e.has('KeyM') || e.has('T:map'),
      journal: e.has('KeyJ') || e.has('T:journal'),
      crouch: e.has('KeyC') || e.has('ControlLeft') || e.has('T:crouch'),
      flash: e.has('KeyF') || e.has('T:flash'),
      mute: e.has('KeyV') || e.has('T:mic'),
      next: e.has('Mouse0') || e.has('Tap') || e.has('KeyQ') || e.has('ArrowRight') || e.has('T:next'),
      menu: e.has('Escape') || e.has('KeyP') || e.has('T:menu'),
    };
    e.clear();
    return a;
  }

  takeLook() {
    const d = [this.lookDX, this.lookDY];
    this.lookDX = this.lookDY = 0;
    return d;
  }

  resetTouchState() {
    this.touchHeld.clear();
    this.lookDX = this.lookDY = 0;
    this.edges.clear();
    this.joy.x=this.joy.y=0;this.joy.id=null;this.lookTouch=null;
    const joy=document.getElementById('joy'),knob=document.getElementById('joy-knob');
    if(joy)joy.style.display='none';if(knob)knob.style.transform='translate(0px,0px)';
    this.touchSprint = false;
    for (const button of document.querySelectorAll('[data-act].down')) button.classList.remove('down');
    document.querySelector('[data-act="sprint"]')?.classList.remove('on');
  }
}
