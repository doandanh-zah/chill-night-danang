import * as THREE from 'three';
import { DRAGON_AXIS } from './geography.js';

// Three intersecting, subdivided ribbons keep the pressure jet continuous from
// the nozzle, including when viewed along its axis. Pooled particles form the
// irregular outer plume. One draw per jet; no geometry allocation during update.
export class DragonJet {
  constructor(parent, water = false) {
    const positions = [], uvs = [], indices = [];
    const segments = 64;
    for (let plane = 0; plane < 3; plane++) {
      const angle = plane * Math.PI / 3, base = positions.length / 3;
      for (let i = 0; i <= segments; i++) for (const side of [-1, 1]) {
        positions.push(i / segments, Math.cos(angle) * side, Math.sin(angle) * side);
        uvs.push(i / segments, (side + 1) / 2);
      }
      for (let i = 0; i < segments; i++) {
        const a = base + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        time: { value: 0 }, power: { value: 0 }, water: { value: water ? 1 : 0 },
        span: { value: water ? 54 : 36 }, radius: { value: water ? 3.8 : 4.2 },
      }]),
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: water,
      blending: THREE.NormalBlending,
      vertexShader: `
        uniform float time, power, water, span, radius;
        varying vec2 vUv;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          float u = uv.x;
          float width = .28 + radius * pow(u, .8);
          width *= 1.0 + mix(.3,.09,water) * sin(u * 26.0 - time * 13.0);
          vec3 p = vec3(u * span * (.35 + .65 * power), position.y * width, position.z * width);
          // Fire rolls upward; water follows a falling pressure arc.
          p.y += mix(u * u * 4.5, u * 3.0 - u * u * 12.0, water);
          float curl = mix(1.0,.22,water);
          p.y += curl * (sin(u * 22.0 - time * 16.0) * u * .9 + sin(u * 47.0 - time * 21.0) * u * .4);
          p.z += curl * sin(u * 24.0 - time * 17.0) * u * .9;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float time, power, water;
        varying vec2 vUv;
        #include <fog_pars_fragment>
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
        }
        void main() {
          float u=vUv.x, edge=abs(vUv.y-.5)*2.0;
          vec2 flow=vec2(u*12.0-time*6.0,vUv.y*5.0);
          float n=noise(flow)*.65+noise(flow*2.7)*.35;
          float boundary=1.0-smoothstep(mix(.06,.38,water)+n*mix(.65,.28,water),mix(.35,.84,water)+n*mix(.62,.16,water),edge);
          float tail=1.0-smoothstep(.55,1.0,u+(n-.5)*.35);
          float body=boundary*tail*power;
          float core=(1.0-smoothstep(.0,.5,edge))*(1.0-u);
          vec3 fire=mix(vec3(1.0,.10,.005),vec3(1.0,.72,.12),smoothstep(.15,.85,n)*(1.0-u*.45)+core*.15);
          vec3 spray=mix(vec3(.48,.67,.8),vec3(.88,.96,1.0),n*.6+core*.4);
          float density=mix(.3+n*.65,.24+n*.42,water);
          gl_FragColor=vec4(mix(fire,spray,water),body*density);
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.name = water ? 'Cầu Rồng — lõi tia nước áp lực' : 'Cầu Rồng — lõi lửa cuộn';
    this.mesh.rotation.y = -Math.atan2(DRAGON_AXIS.uz, DRAGON_AXIS.ux);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }
  update(time, power, mouth) {
    this.mesh.position.copy(mouth);
    this.material.uniforms.time.value = time;
    this.material.uniforms.power.value = power;
    this.mesh.visible = power > .01;
  }
}

// Irregular alpha lobes break up the flame's outer billboards; a plain radial
// glow creates rows of round lamps instead of rolling tongues of fire.
export function flamePlumeTexture() {
  const canvas = document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d');
  for(let i=0;i<14;i++){
    const a=i*2.399963, distance=12+13*Math.sin(i*1.7);
    const x=64+Math.cos(a)*distance,y=64+Math.sin(a)*distance,r=24+(i%4)*5;
    const gradient=g.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,'rgba(255,255,255,0.5)');
    gradient.addColorStop(.5,'rgba(255,255,255,0.24)');
    gradient.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gradient;g.fillRect(x-r,y-r,r*2,r*2);
  }
  return new THREE.CanvasTexture(canvas);
}
