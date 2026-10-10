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

// Tube-house (nhà ống) facade atlases: 8 variants side by side, one storey tall.
// Light base so per-lot vertex paint shows; glass and openings stay dark.
// `upper` repeats vertically, one tile per storey; `ground` is the 3.8 m shop floor.
export const TUBE_VARIANTS = 8;
export function tubeHouseTextures() {
  const s = 128;
  const frame = (g, x, y, w, h, glass = '#141a22') => {
    g.fillStyle = '#e9e6dc';
    g.fillRect(x - 4, y - 4, w + 8, h + 8);
    g.fillStyle = glass;
    g.fillRect(x, y, w, h);
    const grd = g.createLinearGradient(x, y, x + w, y + h);
    grd.addColorStop(0, 'rgba(90,110,140,0.35)');
    grd.addColorStop(1, 'rgba(10,14,20,0)');
    g.fillStyle = grd;
    g.fillRect(x, y, w, h);
  };
  const grille = (g, x, y, w, h) => {
    g.strokeStyle = '#2a2a28';
    g.lineWidth = 2;
    for (let i = x + 6; i < x + w; i += 9) g.strokeRect(i, y, 0.5, h);
    g.strokeRect(x, y + h / 2, w, 0.5);
  };
  const railing = (g, x, y, w) => {
    g.fillStyle = '#d7d3c8';
    g.fillRect(x, y - 3, w, 22);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x, y + 19, w, 3);
    g.strokeStyle = '#3a3c3c';
    g.lineWidth = 2;
    for (let i = x + 4; i < x + w; i += 7) g.strokeRect(i, y - 18, 0.5, 15);
    g.strokeRect(x, y - 18, w, 0.5);
  };
  const upper = canvas(s * TUBE_VARIANTS, s, (g) => {
    for (let v = 0; v < TUBE_VARIANTS; v++) {
      const x = v * s;
      g.fillStyle = '#f2f0ea';
      g.fillRect(x, 0, s, s);
      // Floor slab line and a subtle stain under each sill.
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x, s - 6, s, 6);
      if (v === 0) (frame(g, x + 22, 18, 84, 72), grille(g, x + 22, 18, 84, 72), railing(g, x + 6, 112, 116));
      if (v === 1) (frame(g, x + 14, 22, 40, 66), frame(g, x + 74, 22, 40, 66), grille(g, x + 14, 22, 40, 66));
      if (v === 2) {
        frame(g, x + 16, 10, 96, 96, '#10161e');
        g.fillStyle = 'rgba(200,200,190,0.25)';
        g.fillRect(x + 62, 10, 3, 96);
        railing(g, x + 6, 112, 116);
        g.fillStyle = '#2f4a2c';
        g.beginPath();
        g.arc(x + 24, 98, 9, 0, Math.PI * 2);
        g.fill();
      }
      if (v === 3) {
        frame(g, x + 26, 18, 76, 76);
        g.fillStyle = '#56704c';
        g.fillRect(x + 26, 18, 37, 76);
        g.fillRect(x + 65, 18, 37, 76);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        for (let y = 24; y < 90; y += 7) g.fillRect(x + 28, y, 72, 2);
      }
      if (v === 4) {
        // Mini-hotel curtain glass between white mullions.
        frame(g, x + 4, 6, 120, 108, '#121b26');
        g.fillStyle = '#e9e6dc';
        for (let i = 4; i < s; i += 40) g.fillRect(x + i, 6, 4, 108);
      }
      if (v === 5) {
        frame(g, x + 16, 20, 62, 70);
        grille(g, x + 16, 20, 62, 70);
        g.fillStyle = '#d9dad5';
        g.fillRect(x + 88, 60, 30, 22);
        g.fillStyle = '#7d817f';
        for (let i = 0; i < 5; i++) g.fillRect(x + 91, 63 + i * 4, 24, 1.5);
      }
      if (v === 6) {
        // Bông gió breeze-block panel, a common Da Nang stair-well screen.
        g.fillStyle = '#d5d0c3';
        g.fillRect(x + 10, 10, 50, 104);
        g.fillStyle = '#20252b';
        for (let yy = 14; yy < 110; yy += 12)
          for (let xx = 14; xx < 58; xx += 12) {
            g.beginPath();
            g.arc(x + xx + 4, yy + 4, 3.5, 0, Math.PI * 2);
            g.fill();
          }
        frame(g, x + 74, 26, 40, 62);
      }
      if (v === 7) {
        frame(g, x + 28, 30, 72, 70);
        g.fillStyle = '#e9e6dc';
        g.beginPath();
        g.arc(x + 64, 30, 40, Math.PI, 0);
        g.fill();
        g.fillStyle = '#141a22';
        g.beginPath();
        g.arc(x + 64, 30, 34, Math.PI, 0);
        g.fill();
        grille(g, x + 28, 30, 72, 70);
      }
      grime(g, s, s, 4, 0.12);
    }
  });
  upper.wrapT = THREE.RepeatWrapping;
  const ground = canvas(s * TUBE_VARIANTS, s, (g) => {
    for (let v = 0; v < TUBE_VARIANTS; v++) {
      const x = v * s;
      g.fillStyle = '#ece9e1';
      g.fillRect(x, 0, s, s);
      // Sign band above the opening is left blank: names only come from OSM.
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(x, 0, s, 18);
      const shutter = (sx, w, tint) => {
        g.fillStyle = tint;
        g.fillRect(x + sx, 26, w, 102);
        for (let y = 28; y < s; y += 6) {
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.fillRect(x + sx, y, w, 2);
          g.fillStyle = 'rgba(0,0,0,0.28)';
          g.fillRect(x + sx, y + 3, w, 2);
        }
      };
      const tints = ['#7d8790', '#6d7f93', '#8a8a80', '#5f7a74'];
      if (v === 0 || v === 5) shutter(6, 116, tints[v % 4]);
      if (v === 1) (shutter(6, 74, tints[1]), frame(g, x + 90, 30, 30, 98, '#0b0e12'));
      if (v === 2) {
        // Folding iron gate (cửa xếp) in front of a dark room.
        g.fillStyle = '#07090c';
        g.fillRect(x + 6, 26, 116, 102);
        g.strokeStyle = '#6c706e';
        g.lineWidth = 2;
        for (let i = 10; i < 122; i += 8) {
          g.beginPath();
          g.moveTo(x + i, 26);
          g.lineTo(x + i + 4, 77);
          g.lineTo(x + i, 128);
          g.stroke();
        }
      }
      if (v === 3) {
        frame(g, x + 8, 28, 112, 100, '#0a0d12');
        g.fillStyle = '#e9e6dc';
        g.fillRect(x + 62, 28, 4, 100);
      }
      if (v === 4) {
        // Home entrance: twin wooden doors and a grilled side window.
        g.fillStyle = '#5b3b23';
        g.fillRect(x + 14, 30, 54, 98);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x + 40, 30, 2, 98);
        g.fillRect(x + 20, 40, 16, 30);
        g.fillRect(x + 46, 40, 16, 30);
        frame(g, x + 82, 40, 34, 46);
        grille(g, x + 82, 40, 34, 46);
      }
      if (v === 6) (shutter(6, 56, tints[2]), shutter(66, 56, tints[3]));
      if (v === 7) shutter(4, 120, '#8b8f8c');
      grime(g, s, s, 6, 0.18);
    }
  });
  return { upper, ground };
}

// Pixel-mapped LED facade showing the national flag, drawn at the facade's own
// aspect (width:height in metres) so the star is not stretched. Proportions
// follow the owner's 2026 photo: star ~42 % of the face width, centred ~37 %
// down from the top of the LED field; vertical LED strips with dark gaps.
export function ledFlagTexture(aspect = 0.63) {
  const h = 768,
    w = Math.round(h * aspect);
  return canvas(w, h, (g) => {
    g.fillStyle = '#e3241b';
    g.fillRect(0, 0, w, h);
    const cx = w / 2,
      cy = h * 0.37,
      R = w * 0.22,
      r = R * 0.382;
    g.fillStyle = '#ffdc1e';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        rad = i % 2 ? r : R;
      g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    g.closePath();
    g.fill();
    // Vertical LED strips; faint floor lines between storeys.
    g.fillStyle = 'rgba(40,0,0,0.5)';
    for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h);
    g.fillStyle = 'rgba(40,0,0,0.18)';
    for (let y = 0; y < h; y += 17) g.fillRect(0, y, w, 2);
  });
}

// Administrative Centre glazing: dark blue glass, storey lines, a few lit
// offices and the white curved fins seen in photos. u runs once around the
// tower (fins follow the taper), v covers 8 storeys.
export function adminGlassTexture() {
  const t = canvas(512, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#0d1b2c');
    grd.addColorStop(0.5, '#132b45');
    grd.addColorStop(1, '#0d1b2c');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64)
      for (let x = 0; x < w; x += 8) {
        if (Math.random() < 0.12) {
          g.fillStyle = `rgba(255,${205 + Math.random() * 35},${140 + Math.random() * 50},${0.45 + Math.random() * 0.4})`;
          g.fillRect(x + 1, y + 10, 6, 44);
        }
      }
    g.fillStyle = 'rgba(150,175,200,0.35)';
    for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 4);
    g.fillStyle = 'rgba(120,150,180,0.12)';
    for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1, h);
    g.fillStyle = 'rgba(230,236,240,0.85)';
    for (const u of [0.1, 0.36, 0.6, 0.86]) g.fillRect(u * w, 0, 5, h);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Hotel slab facade: cream piers and slab edges, recessed balconies, a central
// vertical glass strip; roughly a third of the rooms lit (district has power).
export function hotelGridTexture() {
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#ddd5c2';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32)
      for (let x = 0; x < w; x += 32) {
        const lit = Math.random() < 0.33;
        g.fillStyle = lit ? `rgba(255,${200 + Math.random() * 40},${130 + Math.random() * 50},0.95)` : '#1a1f27';
        g.fillRect(x + 5, y + 6, 22, 20);
        g.fillStyle = 'rgba(70,64,55,0.45)';
        g.fillRect(x + 3, y + 26, 26, 3);
      }
    g.fillStyle = '#21364a';
    g.fillRect(w * 0.46, 0, w * 0.08, h);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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

// M Landmark: one centered star; red-only texture for the remaining faces.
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
