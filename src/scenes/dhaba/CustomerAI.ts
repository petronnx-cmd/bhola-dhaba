import * as THREE from 'three';
import { gameState, getUnlockedDishes, type DishId } from '../../core/GameState';
import type { TableStation } from './DhabaProps';
import { randRange } from '../../utils/Math';

export type CustomerPhase =
  | 'walking_in'
  | 'waiting_order'
  | 'waiting_food'
  | 'eating'
  | 'walking_out'
  | 'dirty';

export interface CustomerEntity {
  id: number;
  table: TableStation;
  mesh: THREE.Group;
  phase: CustomerPhase;
  dish: DishId;
  patience: number; // 0..1
  maxPatience: number;
  eatTimer: number;
  walkPos: THREE.Vector3;
  exitPos: THREE.Vector3;
  servedQuality: number;
}

const SHIRT_COLORS = [0x2f6f73, 0xc25438, 0x4e6e3a, 0x5c4b8a, 0xd48d28, 0x3a5a8c];
const SKIN_COLORS = [0xc2855a, 0xa86b43, 0x8f5634, 0xcf9468];

function buildCustomerMesh(): THREE.Group {
  const g = new THREE.Group();
  const shirt = SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)];
  const skin = SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)];

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.72 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x34383d, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x221916, roughness: 0.9 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.24), pantMat);
  legs.position.y = 0.28;
  legs.castShadow = true;
  g.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.66, 0.28), shirtMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), skinMat);
  head.position.y = 1.44;
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.48;
  g.add(hair);

  return g;
}

export class CustomerManager {
  readonly group = new THREE.Group();
  customers: CustomerEntity[] = [];
  private nextId = 1;
  private spawnTimer = 1.5;

  constructor(private tables: TableStation[]) {}

  reset(): void {
    for (const c of this.customers) {
      this.group.remove(c.mesh);
    }
    this.customers = [];
    this.spawnTimer = 0.8;
    for (const t of this.tables) {
      t.foodMesh.visible = false;
      t.dirtyMesh.visible = false;
      t.ring.visible = false;
    }
  }

  private getFreeTable(): TableStation | null {
    const busy = new Set(this.customers.map((c) => c.table.id));
    const free = this.tables.filter((t) => !busy.has(t.id));
    if (free.length === 0) return null;
    return free[Math.floor(Math.random() * free.length)];
  }

  spawnOne(): CustomerEntity | null {
    const table = this.getFreeTable();
    if (!table) return null;

    const fromLeft = Math.random() > 0.5;
    const startPos = new THREE.Vector3(fromLeft ? -11 : 11, 0, 6.2);
    const mesh = buildCustomerMesh();
    mesh.position.copy(startPos);
    this.group.add(mesh);

    const unlocked = getUnlockedDishes(gameState.data.dhaba.upgrades.menu);
    const dish: DishId = unlocked[Math.floor(Math.random() * unlocked.length)];
    const maxPatience = randRange(36, 48);

    const entity: CustomerEntity = {
      id: this.nextId++,
      table,
      mesh,
      phase: 'walking_in',
      dish,
      patience: 1,
      maxPatience,
      eatTimer: 5.5,
      walkPos: startPos,
      exitPos: new THREE.Vector3(fromLeft ? 12 : -12, 0, 6.8),
      servedQuality: 1,
    };
    this.customers.push(entity);
    return entity;
  }

  getByTable(tableId: number): CustomerEntity | undefined {
    return this.customers.find((c) => c.table.id === tableId);
  }

  clearTable(tableId: number): void {
    const idx = this.customers.findIndex((c) => c.table.id === tableId && c.phase === 'dirty');
    if (idx >= 0) {
      const c = this.customers[idx];
      c.table.dirtyMesh.visible = false;
      c.table.foodMesh.visible = false;
      c.table.ring.visible = false;
      this.group.remove(c.mesh);
      this.customers.splice(idx, 1);
    }
  }

  update(
    dt: number,
    onCustomerLeftAngry: () => void,
    onCustomerFinished: (c: CustomerEntity) => void,
  ): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.customers.length < this.tables.length) {
      this.spawnOne();
      this.spawnTimer = randRange(6.5, 10.5);
    }

    const toRemove: number[] = [];

    for (const c of this.customers) {
      if (c.phase === 'walking_in') {
        const target = c.table.seatPos;
        const dx = target.x - c.mesh.position.x;
        const dz = target.z - c.mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.15) {
          c.mesh.position.set(target.x, -0.14, target.z);
          c.mesh.rotation.y = Math.PI; // face table
          c.phase = 'waiting_order';
          c.table.ring.visible = true;
          (c.table.ring.material as THREE.MeshBasicMaterial).color.setHex(0xffcf54);
        } else {
          const step = Math.min(d, 2.3 * dt);
          c.mesh.position.x += (dx / d) * step;
          c.mesh.position.z += (dz / d) * step;
          c.mesh.rotation.y = Math.atan2(dx, dz);
        }
      } else if (c.phase === 'waiting_order' || c.phase === 'waiting_food') {
        c.patience -= dt / c.maxPatience;
        if (c.patience <= 0) {
          c.phase = 'walking_out';
          c.mesh.position.y = 0;
          c.table.ring.visible = false;
          onCustomerLeftAngry();
        }
      } else if (c.phase === 'eating') {
        c.eatTimer -= dt;
        if (c.eatTimer <= 0) {
          c.table.foodMesh.visible = false;
          c.table.dirtyMesh.visible = true;
          c.table.ring.visible = true;
          (c.table.ring.material as THREE.MeshBasicMaterial).color.setHex(0x8ae0ff);
          c.phase = 'dirty';
          onCustomerFinished(c);
          // Customer stands up & walks away while leaving dirty plate on table
          c.mesh.visible = false;
        }
      } else if (c.phase === 'walking_out') {
        const dx = c.exitPos.x - c.mesh.position.x;
        const dz = c.exitPos.z - c.mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.3) {
          toRemove.push(c.id);
        } else {
          const step = Math.min(d, 2.5 * dt);
          c.mesh.position.x += (dx / d) * step;
          c.mesh.position.z += (dz / d) * step;
          c.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
    }

    for (const id of toRemove) {
      const idx = this.customers.findIndex((c) => c.id === id);
      if (idx >= 0) {
        this.group.remove(this.customers[idx].mesh);
        this.customers.splice(idx, 1);
      }
    }
  }
}
