import * as THREE from 'three';

// Procedural canvas textures for the Da Nang street: shutters, window grilles,
// shop signs, wardrobes, lanterns. Drawn once at load.

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function grime(g, w, h, n = 60, a = 0.25) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${30 + Math.random() * 40},${25 + Math.random() * 30},${15 + Math.random() * 20},${Math.random() * a})`;
    const x = Math.random() * w;
    const y = Math.random() * h;
    g.fillRect(x, y, 2 + Math.random() * w * 0.08, 2 + Math.random() * h * 0.12);
  }
}

export function glowTexture(color = '255,200,120') {
  return canvas(128, 128, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, `rgba(${color},1)`);
    grd.addColorStop(0.25, `rgba(${color},0.45)`);
    grd.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

// Rolling steel shutter (cửa cuốn), 4 colour variants stacked vertically.
export function shutterTexture() {
  const tints = ['#7d8790', '#6d7f93', '#8a8a80', '#5f7a74'];
  return canvas(256, 1024, (g, w, h) => {
    const vh = h / 4;
    tints.forEach((tint, i) => {
      const y0 = i * vh;
      g.fillStyle = tint;
      g.fillRect(0, y0, w, vh);
      for (let y = 0; y < vh; y += 9) {
        g.fillStyle = 'rgba(255,255,255,0.10)';
        g.fillRect(0, y0 + y, w, 3);
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(0, y0 + y + 6, w, 3);
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, y0 + vh - 14, w, 14);
      grime(g, w, vh, 50, 0.3);
      g.save();
      g.translate(0, y0);
      grime(g, w, vh, 40, 0.25);
      g.restore();
    });
  });
}

// Upper-floor windows with iron grilles (song sắt), 4 variants in a 2×2 atlas.
export function windowTexture() {
  return canvas(512, 512, (g) => {
    const s = 256;
    for (let i = 0; i < 4; i++) {
      const ox = (i % 2) * s;
      const oy = ((i / 2) | 0) * s;
      g.fillStyle = '#0d1016';
      g.fillRect(ox, oy, s, s);
      // glass with faint reflection
      const grd = g.createLinearGradient(ox, oy, ox + s, oy + s);
      grd.addColorStop(0, 'rgba(70,85,110,0.35)');
      grd.addColorStop(0.5, 'rgba(10,12,18,0.2)');
      grd.addColorStop(1, 'rgba(40,50,70,0.3)');
      g.fillStyle = grd;
      g.fillRect(ox + 12, oy + 12, s - 24, s - 24);
      if (i === 3) {
        // closed wooden shutters
        g.fillStyle = '#4b5a3a';
        g.fillRect(ox + 12, oy + 12, s - 24, s - 24);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        for (let y = 20; y < s - 20; y += 10) g.fillRect(ox + 16, oy + y, s - 32, 3);
        g.fillRect(ox + s / 2 - 2, oy + 12, 4, s - 24);
      }
      g.strokeStyle = i === 1 ? '#c9c2b0' : '#2b2b2b';
      g.lineWidth = 3;
      // grille
      if (i !== 3) {
        for (let x = 30; x < s - 12; x += 26) {
          g.beginPath();
          g.moveTo(ox + x, oy + 12);
          g.lineTo(ox + x, oy + s - 12);
          g.stroke();
        }
        g.beginPath();
        g.arc(ox + s / 2, oy + s / 2, 50, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.moveTo(ox + 12, oy + s / 2);
        g.lineTo(ox + s - 12, oy + s / 2);
        g.stroke();
      }
      g.strokeStyle = '#d8d2c0';
      g.lineWidth = 10;
      g.strokeRect(ox + 6, oy + 6, s - 12, s - 12);
    }
  });
}

// Names from existing OSM business points, attached to nearby building facades.
export function signTexture(names, columns = 8) {
  const rows = Math.max(1, Math.ceil(names.length / columns));
  return canvas(columns * 256, rows * 64, (g) => {
    names.forEach((name, i) => {
      const x=(i%columns)*256,y=Math.floor(i/columns)*64;
      const tones=[['#d9d4c4','#223943'],['#182d3c','#ddd9cd'],['#244a40','#e7debb']];
      const [bg,fg]=tones[i%tones.length];
      g.fillStyle=bg;g.fillRect(x,y,256,64);
      g.strokeStyle=fg;g.lineWidth=2;g.strokeRect(x+4,y+4,248,56);
      g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
      g.font=`bold ${name.length>27?19:24}px Arial`;
      g.fillText(name,x+128,y+32,238);
    });
  });
}

// Wooden wardrobe front (tủ gỗ), local facing +z.
export function wardrobeTexture() {
  return canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#5a3920';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${40 + Math.random() * 30},${22 + Math.random() * 15},10,0.5)`;
      g.beginPath();
      const x = Math.random() * w;
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 10, h * 0.3, x - 10, h * 0.6, x + 4, h);
      g.stroke();
    }
    g.strokeStyle = '#2e1c0e';
    g.lineWidth = 6;
    g.strokeRect(10, 10, w / 2 - 14, h - 20);
    g.strokeRect(w / 2 + 4, 10, w / 2 - 14, h - 20);
    // louvres to look out through
    g.fillStyle = '#1a0f07';
    for (let y = 60; y < 170; y += 14) {
      g.fillRect(24, y, w / 2 - 42, 6);
      g.fillRect(w / 2 + 18, y, w / 2 - 42, 6);
    }
    g.fillStyle = '#c9a54a';
    g.fillRect(w / 2 - 14, h * 0.5, 6, 30);
    g.fillRect(w / 2 + 8, h * 0.5, 6, 30);
    // a mirror strip, a classic of old Vietnamese wardrobes
    g.fillStyle = 'rgba(160,175,190,0.55)';
    g.fillRect(36, 200, w / 2 - 66, 200);
  });
}

export function heartTexture() {
  return canvas(128, 128, (g, w) => {
    g.translate(w / 2, w / 2 + 8);
    g.fillStyle = '#ff2b4a';
    g.shadowColor = '#ff2b4a';
    g.shadowBlur = 24;
    g.beginPath();
    g.moveTo(0, 30);
    g.bezierCurveTo(-60, -10, -30, -60, 0, -28);
    g.bezierCurveTo(30, -60, 60, -10, 0, 30);
    g.fill();
  });
}

// Dragon scales: used as a mask so the LED colour shows through the seams.
export function scaleTexture() {
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const r = 32;
    for (let row = 0; row < 10; row++)
      for (let col = -1; col < 9; col++) {
        const x = col * r + (row % 2 ? r / 2 : 0);
        const y = row * r * 0.75;
        const grd = g.createRadialGradient(x, y, r * 0.2, x, y, r * 0.7);
        grd.addColorStop(0, '#ffffff');
        grd.addColorStop(0.8, '#6a6a6a');
        grd.addColorStop(1, '#000000');
        g.fillStyle = grd;
        g.beginPath();
        g.arc(x, y, r * 0.62, 0, Math.PI);
        g.fill();
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function smokeTexture() {
  return canvas(64, 64, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(220,220,220,0.5)');
    grd.addColorStop(1, 'rgba(220,220,220,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

// Far city windows for the skyline (other districts still have power).
export function skylineTexture() {
  const t = canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#05070c';
    g.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 16)
      for (let x = 6; x < w; x += 14) {
        if (Math.random() < 0.38) {
          const warm = Math.random() < 0.7;
          g.fillStyle = warm ? `rgba(255,${190 + Math.random() * 50},${110 + Math.random() * 60},${0.5 + Math.random() * 0.5})` : `rgba(190,220,255,${0.4 + Math.random() * 0.5})`;
          g.fillRect(x, y, 8, 9);
        }
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// M Landmark reference: a tall red LED field, one large star in the centre,
// fine vertical strips and understated floor seams. UVs span a whole facade.
export function landmarkFlagTexture(showStar = true) {
  return canvas(512, 1024, (g, w, h) => {
    g.fillStyle = '#ec0920';
    g.fillRect(0, 0, w, h);
    if (showStar) {
      g.fillStyle = '#ffe35a';
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.381966 : 1;
        const x = w * (0.5 + Math.cos(a) * r * 0.32);
        const y = h * (0.5 - Math.sin(a) * r * 0.28);
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(18,2,5,0.38)';
    for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 2, h);
    g.fillStyle = 'rgba(18,2,5,0.12)';
    for (let y = 0; y < h; y += h / 45) g.fillRect(0, y, w, 1.5);
  });
}

// Mown lawn: blotchy greens with short blade strokes, tiled every ~4 m.
export function grassTexture() {
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#3d5a2e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${40 + Math.random() * 40},${70 + Math.random() * 50},${25 + Math.random() * 25},0.35)`;
      g.beginPath();
      g.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 26, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w,
        y = Math.random() * h,
        l = 2 + Math.random() * 4;
      g.strokeStyle = `rgba(${50 + Math.random() * 70},${90 + Math.random() * 80},${30 + Math.random() * 40},0.55)`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (Math.random() - 0.5) * 2, y - l);
      g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
