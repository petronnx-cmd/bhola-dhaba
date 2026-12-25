import * as THREE from 'three';
import { input } from '../../core/InputManager';
import { audio } from '../../core/AudioManager';
import { clamp, lerpAngle } from '../../utils/Math';
import type { DishId } from '../../core/GameState';

export interface HeldDish {
  dish: DishId;
  quality: number; // 0.5..1.0
}

export class PlayerController {
  readonly group = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private armL: THREE.Mesh;
  private armR: THREE.Mesh;
  private legL: THREE.Mesh;
  private legR: THREE.Mesh;
  private trayGroup = new THREE.Group();
  private rotiProp: THREE.Mesh;
  private chaiProp: THREE.Mesh;

  position = new THREE.Vector3(0, 0, 0.2);
  private facing = 0;
  private walkCycle = 0;
  private stepTimer = 0;
  held: HeldDish | null = null;

  constructor() {
    this.group.position.copy(this.position);
    this.group.add(this.bodyGroup);

    const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.8 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xa63a26, roughness: 0.85 });
    const pantMat = new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xb97a52, roughness: 0.72 });
    const turbanMat = new THREE.MeshStandardMaterial({ color: 0xe38b24, roughness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.25, metalness: 0.85 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.2, 0.62, 0.2);
    this.legL = new THREE.Mesh(legGeo, pantMat);
    this.legL.position.set(-0.14, 0.31, 0);
    this.legL.castShadow = true;
    this.bodyGroup.add(this.legL);

    this.legR = new THREE.Mesh(legGeo, pantMat);
    this.legR.position.set(0.14, 0.31, 0);
    this.legR.castShadow = true;
    this.bodyGroup.add(this.legR);

    // Torso (kurta)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.32), kurtaMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    // Apron / gamcha front
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.35), apronMat);
    apron.position.set(0, 0.92, 0.01);
    this.bodyGroup.add(apron);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
    this.armL = new THREE.Mesh(armGeo, kurtaMat);
    this.armL.position.set(-0.36, 0.98, 0);
    this.armL.castShadow = true;
    this.bodyGroup.add(this.armL);

    this.armR = new THREE.Mesh(armGeo, kurtaMat);
    this.armR.position.set(0.36, 0.98, 0);
    this.armR.castShadow = true;
    this.bodyGroup.add(this.armR);

    // Head + friendly moustache + turban
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), skinMat);
    head.position.y = 1.56;
    head.castShadow = true;
    this.bodyGroup.add(head);

    const stache = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.045, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.9 }),
    );
    stache.position.set(0, 1.5, 0.22);
    this.bodyGroup.add(stache);

    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.1, 8, 16), turbanMat);
    turban.rotation.x = Math.PI / 2;
    turban.position.set(0, 1.72, 0);
    turban.castShadow = true;
    this.bodyGroup.add(turban);

    // Held serving tray
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.04, 16), steelMat);
    this.trayGroup.add(tray);

    this.rotiProp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: 0xe6bc72, roughness: 0.85 }),
    );
    this.rotiProp.position.y = 0.04;
    this.rotiProp.visible = false;
    this.trayGroup.add(this.rotiProp);

    this.chaiProp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.18, 12), steelMat);
    this.chaiProp.position.y = 0.11;
    this.chaiProp.visible = false;
    this.trayGroup.add(this.chaiProp);

    this.trayGroup.position.set(0, 1.05, 0.48);
    this.trayGroup.visible = false;
    this.bodyGroup.add(this.trayGroup);
  }

  setHeld(held: HeldDish | null): void {
    this.held = held;
    this.trayGroup.visible = held !== null;
    const isDrink = held?.dish === 'chai' || held?.dish === 'lassi';
    this.rotiProp.visible = held !== null && !isDrink;
    this.chaiProp.visible = isDrink;
    if (held) {
      const mat = this.rotiProp.material as THREE.MeshStandardMaterial;
      if (held.dish === 'roti') mat.color.setHex(0xe6bc72);
      else if (held.dish === 'dal') mat.color.setHex(0xd99b26);
      else if (held.dish === 'paneer') mat.color.setHex(0xd65b2b);
      const cupMat = this.chaiProp.material as THREE.MeshStandardMaterial;
      cupMat.color.setHex(held.dish === 'lassi' ? 0xf7f2e7 : 0xd0d6dc);
    }
  }

  update(dt: number, cameraYaw: number, freeze: boolean): void {
    if (freeze) {
      this.bodyGroup.position.y = 0;
      return;
    }

    const mv = input.getMoveVector();
    const speed = 5.4;

    if (Math.abs(mv.x) > 0.02 || Math.abs(mv.y) > 0.02) {
      // Camera-relative movement on XZ plane
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const worldX = mv.x * cos + mv.y * sin;
      const worldZ = -mv.x * sin + mv.y * cos;

      this.position.x = clamp(this.position.x + worldX * speed * dt, -7.2, 7.2);
      this.position.z = clamp(this.position.z + worldZ * speed * dt, -1.6, 5.9);

      const targetYaw = Math.atan2(worldX, worldZ);
      this.facing = lerpAngle(this.facing, targetYaw, Math.min(1, dt * 12));

      this.walkCycle += dt * 12;
      this.bodyGroup.position.y = Math.abs(Math.sin(this.walkCycle)) * 0.07;
      this.legL.rotation.x = Math.sin(this.walkCycle) * 0.55;
      this.legR.rotation.x = -Math.sin(this.walkCycle) * 0.55;

      if (this.held) {
        this.armL.rotation.x = -0.95;
        this.armR.rotation.x = -0.95;
      } else {
        this.armL.rotation.x = -Math.sin(this.walkCycle) * 0.45;
        this.armR.rotation.x = Math.sin(this.walkCycle) * 0.45;
      }

      this.stepTimer += dt;
      if (this.stepTimer >= 0.32) {
        this.stepTimer = 0;
        audio.playStep();
      }
    } else {
      this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0, Math.min(1, dt * 10));
      this.legL.rotation.x = THREE.MathUtils.lerp(this.legL.rotation.x, 0, Math.min(1, dt * 10));
      this.legR.rotation.x = THREE.MathUtils.lerp(this.legR.rotation.x, 0, Math.min(1, dt * 10));
      if (this.held) {
        this.armL.rotation.x = THREE.MathUtils.lerp(this.armL.rotation.x, -0.95, Math.min(1, dt * 10));
        this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, -0.95, Math.min(1, dt * 10));
      } else {
        this.armL.rotation.x = THREE.MathUtils.lerp(this.armL.rotation.x, 0, Math.min(1, dt * 10));
        this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, 0, Math.min(1, dt * 10));
      }
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
  }
}
