import * as THREE from 'three';
import { createSoftGlowTexture } from '../../utils/Textures';
import { randRange } from '../../utils/Math';

interface Puff {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  vy: number;
  vx: number;
  vz: number;
  age: number;
  life: number;
  baseScale: number;
  maxScale: number;
  baseOpacity: number;
}

export class DhabaParticles {
  readonly group = new THREE.Group();
  private smokePuffs: Puff[] = [];
  private steamPuffs: Puff[] = [];
  private dustPoints: THREE.Points;
  private dustSpeeds: Float32Array;
  private glowTex: THREE.CanvasTexture;

  constructor(tandoorPos: THREE.Vector3, chaiPos: THREE.Vector3) {
    this.glowTex = createSoftGlowTexture();

    // Tandoor smoke
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: i % 4 === 0 ? 0xffa855 : 0xd8c8b8,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      this.group.add(sprite);
      const p: Puff = {
        sprite,
        origin: tandoorPos.clone().add(new THREE.Vector3(0, 1.05, 0)),
        vy: randRange(0.7, 1.25),
        vx: randRange(-0.18, 0.22),
        vz: randRange(-0.18, 0.18),
        age: Math.random() * 2.8,
        life: randRange(2.2, 3.2),
        baseScale: randRange(0.35, 0.55),
        maxScale: randRange(1.3, 2.0),
        baseOpacity: i % 4 === 0 ? 0.35 : 0.28,
      };
      this.smokePuffs.push(p);
    }

    // Chai steam
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      this.group.add(sprite);
      const p: Puff = {
        sprite,
        origin: chaiPos.clone().add(new THREE.Vector3(0, 1.15, 0)),
        vy: randRange(0.5, 0.9),
        vx: randRange(-0.1, 0.12),
        vz: randRange(-0.1, 0.1),
        age: Math.random() * 2.0,
        life: randRange(1.5, 2.3),
        baseScale: 0.2,
        maxScale: 0.9,
        baseOpacity: 0.32,
      };
      this.steamPuffs.push(p);
    }

    // Golden-hour drifting dust motes
    const count = 90;
    const positions = new Float32Array(count * 3);
    this.dustSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = randRange(-22, 22);
      positions[i * 3 + 1] = randRange(0.3, 6.0);
      positions[i * 3 + 2] = randRange(-14, 16);
      this.dustSpeeds[i] = randRange(0.18, 0.55);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: 0xffe29e,
      size: 0.22,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.group.add(this.dustPoints);
  }

  private updatePuffs(puffs: Puff[], dt: number, time: number): void {
    for (const p of puffs) {
      p.age += dt;
      if (p.age >= p.life) p.age -= p.life;
      const t = p.age / p.life;
      p.sprite.position.set(
        p.origin.x + p.vx * p.age + Math.sin(time * 1.4 + p.age) * 0.12,
        p.origin.y + p.vy * p.age,
        p.origin.z + p.vz * p.age,
      );
      const scale = p.baseScale + (p.maxScale - p.baseScale) * t;
      p.sprite.scale.set(scale, scale, 1);
      const mat = p.sprite.material as THREE.SpriteMaterial;
      mat.opacity = p.baseOpacity * Math.sin(t * Math.PI);
    }
  }

  update(dt: number, time: number): void {
    this.updatePuffs(this.smokePuffs, dt, time);
    this.updatePuffs(this.steamPuffs, dt, time);

    const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.dustSpeeds.length; i++) {
      arr[i * 3] += this.dustSpeeds[i] * dt;
      arr[i * 3 + 1] += Math.sin(time * 0.8 + i) * 0.08 * dt;
      if (arr[i * 3] > 22) arr[i * 3] = -22;
    }
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.glowTex.dispose();
  }
}
