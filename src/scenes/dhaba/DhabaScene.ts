import * as THREE from 'three';
import { createDhabaWorld, type DhabaWorld } from './DhabaProps';
import { DhabaParticles } from './DhabaParticles';
import { PlayerController } from './PlayerController';
import { CustomerManager, type CustomerEntity } from './CustomerAI';
import { getDishIcon, type DhabaEvent } from './DhabaEconomy';
import { input } from '../../core/InputManager';
import { audio } from '../../core/AudioManager';
import { gameState, getUnlockedDishes, type DishId } from '../../core/GameState';
import { i18n } from '../../core/I18n';
import { clamp, damp, dist2D } from '../../utils/Math';

export interface ActivePrompt {
  label: string;
  action: () => void;
}

export interface ScreenBadge {
  id: number;
  x: number;
  y: number;
  text: string;
  kind: 'order' | 'waiting' | 'eating' | 'dirty';
  dish?: DishId;
  patience: number;
  visible: boolean;
}

export interface DhabaSceneCallbacks {
  onOpenMiniGame: (dish: DishId, onComplete: (quality: number) => void) => void;
  onOpenStationPicker: (dishes: DishId[], onPick: (dish: DishId) => void) => void;
  onToast: (message: string, tone?: 'gold' | 'green' | 'warn') => void;
  onPromptChange: (prompt: ActivePrompt | null) => void;
  onBadgesUpdate: (badges: ScreenBadge[]) => void;
  onHudDirty: () => void;
}

function createSkyDome(): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms = {
    topColor: { value: new THREE.Color(0x2a4f7c) },
    midColor: { value: new THREE.Color(0xd98a5f) },
    bottomColor: { value: new THREE.Color(0xf6cc82) },
  };
  const geo = new THREE.SphereGeometry(140, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.08, 0.25, h));
        col = mix(col, topColor, smoothstep(0.22, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), uniforms };
}

function buildHelperMesh(): THREE.Group {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1c7a7c, roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xb5744a, roughness: 0.75 });
  const pant = new THREE.MeshStandardMaterial({ color: 0x2d343a, roughness: 0.9 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.22), pant);
  legs.position.y = 0.28;
  legs.castShadow = true;
  g.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.26), shirt);
  torso.position.y = 0.88;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), skin);
  head.position.y = 1.42;
  head.castShadow = true;
  g.add(head);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.7 }),
  );
  cap.position.y = 1.62;
  g.add(cap);
  return g;
}

export class DhabaScene {
  readonly scene = new THREE.Scene();
  private world: DhabaWorld;
  private particles: DhabaParticles;
  readonly player: PlayerController;
  readonly customers: CustomerManager;
  private helperMesh: THREE.Group;
  private helperPos = new THREE.Vector3(-1.4, 0, -0.6);
  private helperCleanCooldown = 0;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyUniforms: Record<string, THREE.IUniform>;
  private rainPoints: THREE.Points;
  private parkingLights: THREE.PointLight[] = [];

  private cameraYaw = 0.0;
  private time = 0;
  private eventTimer = 28;
  private activeEvent: DhabaEvent = 'clear';
  private rainAmount = 0;
  private truckTimer = 6;
  private truckActive = false;
  private truckHornPlayed = false;
  private currentPrompt: ActivePrompt | null = null;
  private tempVec = new THREE.Vector3();
  private miniGameOpen = false;
  private dayCycle = 0.15; // 0 golden, 0.5 night, 1 golden

  constructor(private callbacks: DhabaSceneCallbacks, isHighQuality: boolean) {
    this.scene.fog = new THREE.FogExp2(0xe4b582, 0.0145);
    const sky = createSkyDome();
    this.skyUniforms = sky.uniforms;
    this.scene.add(sky.mesh);

    this.hemiLight = new THREE.HemisphereLight(0xffdfb0, 0x5c3e26, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd088, 2.35);
    this.sunLight.position.set(-22, 16, 12);
    this.sunLight.castShadow = true;
    const shadowSize = isHighQuality ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 18;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe49e, fog: false }),
    );
    sunDisc.position.set(-65, 24, -55);
    sunDisc.lookAt(0, 0, 0);
    this.scene.add(sunDisc);

    this.world = createDhabaWorld();
    this.scene.add(this.world.group);

    this.particles = new DhabaParticles(this.world.tandoorPos, this.world.chaiPos);
    this.scene.add(this.particles.group);

    this.player = new PlayerController();
    this.scene.add(this.player.group);

    this.helperMesh = buildHelperMesh();
    this.helperMesh.position.copy(this.helperPos);
    this.helperMesh.visible = gameState.data.dhaba.helperHired;
    this.scene.add(this.helperMesh);

    this.customers = new CustomerManager(this.world.tables);
    this.scene.add(this.customers.group);

    // Parking lantern lights (unlocked with upgrade)
    [-9.2, 9.2].forEach((lx) => {
      const pl = new THREE.PointLight(0xffb84d, 0, 14);
      pl.position.set(lx, 3.2, 6.2);
      this.scene.add(pl);
      this.parkingLights.push(pl);
    });

    // Monsoon rain streaks
    const rainCount = isHighQuality ? 420 : 180;
    const rPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rPos[i * 3] = (Math.random() - 0.5) * 32;
      rPos[i * 3 + 1] = Math.random() * 14;
      rPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    const rMat = new THREE.PointsMaterial({
      color: 0xcbe8ff,
      size: 0.14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rGeo, rMat);
    this.scene.add(this.rainPoints);

    this.applyUpgrades();
    this.customers.spawnOne();
  }

  getActiveEvent(): DhabaEvent {
    return this.activeEvent;
  }

  applyUpgrades(): void {
    const upg = gameState.data.dhaba.upgrades;
    this.helperMesh.visible = gameState.data.dhaba.helperHired;
    this.parkingLights.forEach((pl) => {
      pl.intensity = upg.parking > 0 ? 1.5 + upg.parking * 1.2 : 0;
    });
  }

  setMiniGameOpen(open: boolean): void {
    this.miniGameOpen = open;
  }

  triggerCurrentAction(): void {
    if (this.currentPrompt && !this.miniGameOpen) {
      this.currentPrompt.action();
    }
  }

  resetSession(): void {
    this.player.position.set(0, 0, 0.2);
    this.player.setHeld(null);
    this.activeEvent = 'clear';
    this.rainAmount = 0;
    audio.setRainIntensity(0);
    this.customers.reset();
    this.customers.spawnOne();
    this.applyUpgrades();
    this.callbacks.onHudDirty();
  }

  private tryStartDish(dish: DishId): void {
    if (gameState.data.dhaba.stock[dish] <= 0) {
      this.callbacks.onToast(i18n.t('noStockToast', { item: i18n.t(dish) }), 'warn');
      return;
    }
    this.miniGameOpen = true;
    this.callbacks.onOpenMiniGame(dish, (quality) => {
      this.miniGameOpen = false;
      gameState.data.dhaba.stock[dish] = Math.max(0, gameState.data.dhaba.stock[dish] - 1);
      gameState.markDirty();
      this.player.setHeld({ dish, quality });
      audio.playUtensil();
      this.callbacks.onHudDirty();
    });
  }

  private openStationDishes(stationDishes: DishId[]): void {
    const unlocked = getUnlockedDishes(gameState.data.dhaba.upgrades.menu);
    const available = stationDishes.filter((d) => unlocked.includes(d));
    if (available.length <= 1) {
      if (available[0]) this.tryStartDish(available[0]);
      return;
    }
    // Smart shortcut: if a waiting customer wants one of these dishes, highlight picker
    this.miniGameOpen = true;
    this.callbacks.onOpenStationPicker(available, (picked) => {
      this.miniGameOpen = false;
      this.tryStartDish(picked);
    });
  }

  private evaluateInteraction(): ActivePrompt | null {
    const px = this.player.position.x;
    const pz = this.player.position.z;

    let bestTablePrompt: ActivePrompt | null = null;
    let bestDist = 2.45;

    for (const c of this.customers.customers) {
      const tx = c.table.position.x;
      const tz = c.table.position.z;
      const d = dist2D(px, pz, tx, tz);
      if (d > bestDist) continue;

      if (c.phase === 'waiting_order') {
        bestDist = d;
        bestTablePrompt = {
          label: i18n.t('promptTakeOrder'),
          action: () => {
            c.phase = 'waiting_food';
            c.patience = Math.min(1, c.patience + 0.14);
            (c.table.ring.material as THREE.MeshBasicMaterial).color.setHex(
              c.dish === 'chai' || c.dish === 'lassi' ? 0x45d3c5 : 0xff9b38,
            );
            audio.playOrderBell();
          },
        };
      } else if (
        c.phase === 'waiting_food' &&
        this.player.held &&
        this.player.held.dish === c.dish
      ) {
        bestDist = d;
        bestTablePrompt = {
          label: i18n.t('promptServe', { item: i18n.t(c.dish) }),
          action: () => {
            const held = this.player.held;
            if (!held) return;
            this.serveCustomer(c, held.quality);
            this.player.setHeld(null);
          },
        };
      } else if (c.phase === 'dirty') {
        bestDist = d;
        bestTablePrompt = {
          label: i18n.t('promptClean'),
          action: () => {
            this.customers.clearTable(c.table.id);
            gameState.data.dhaba.money += 5;
            gameState.data.dhaba.cleanStreak += 1;
            gameState.markDirty();
            audio.playClean();
            this.callbacks.onToast(i18n.t('cleanedToast'), 'green');
            this.callbacks.onHudDirty();
          },
        };
      }
    }
    if (bestTablePrompt) return bestTablePrompt;

    // Tandoor / Kadhai station (Roti, Dal Tadka, Shahi Paneer)
    if (dist2D(px, pz, this.world.tandoorPos.x, this.world.tandoorPos.z) < 2.3) {
      return {
        label: i18n.t('promptCookRoti'),
        action: () => this.openStationDishes(['roti', 'dal', 'paneer']),
      };
    }

    // Beverage station (Cutting Chai, Sweet Lassi)
    if (dist2D(px, pz, this.world.chaiPos.x, this.world.chaiPos.z) < 2.3) {
      return {
        label: i18n.t('promptCookChai'),
        action: () => this.openStationDishes(['chai', 'lassi']),
      };
    }

    return null;
  }

  private serveCustomer(c: CustomerEntity, quality: number): void {
    const d = gameState.data.dhaba;
    const basePrice = d.prices[c.dish];
    const tandoorBonus = 1 + d.upgrades.tandoor * 0.12;
    const lightsBonus = 1 + d.upgrades.lights * 0.1;
    const eventMult = this.activeEvent === 'festival' ? 2.0 : this.activeEvent === 'night_rush' ? 1.35 : 1.0;

    const tip = Math.round((c.patience * 10 + quality * 14) * tandoorBonus * lightsBonus * eventMult);
    const total = basePrice + tip;

    d.money += total;
    d.servedCount += 1;
    d.reputation = clamp(d.reputation + (quality >= 0.9 ? 0.08 : 0.04), 1.0, 5.0);
    if (d.servedCount % 6 === 0) {
      d.day += 1;
    }
    gameState.markDirty();

    c.phase = 'eating';
    c.servedQuality = quality;
    c.table.foodMesh.visible = true;
    c.table.ring.visible = false;

    audio.playCoin();
    this.callbacks.onToast(i18n.t('earnedToast', { amount: total, tip }), 'gold');
    this.callbacks.onHudDirty();
  }

  private updateHelper(dt: number): void {
    if (!gameState.data.dhaba.helperHired) {
      this.helperMesh.visible = false;
      return;
    }
    this.helperMesh.visible = true;
    this.helperCleanCooldown -= dt;
    const dirty = this.customers.customers.find((c) => c.phase === 'dirty');
    const target = dirty ? dirty.table.standPos : new THREE.Vector3(-1.4, 0, -0.6);

    const dx = target.x - this.helperPos.x;
    const dz = target.z - this.helperPos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.25) {
      const step = Math.min(d, 3.1 * dt);
      this.helperPos.x += (dx / d) * step;
      this.helperPos.z += (dz / d) * step;
      this.helperMesh.rotation.y = Math.atan2(dx, dz);
    } else if (dirty && this.helperCleanCooldown <= 0) {
      this.customers.clearTable(dirty.table.id);
      gameState.data.dhaba.money += 5;
      gameState.markDirty();
      audio.playClean();
      this.helperCleanCooldown = 1.6;
      this.callbacks.onHudDirty();
    }
    this.helperMesh.position.copy(this.helperPos);
  }

  private updateAtmosphere(dt: number, playing: boolean): void {
    if (playing) {
      // Gentle 120s golden-to-dusk-to-night cycle
      this.dayCycle = (this.dayCycle + dt / 120) % 1;
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        const roll = Math.random();
        if (roll < 0.32) {
          this.activeEvent = 'rain';
          this.callbacks.onToast(i18n.t('rainToast'), 'gold');
        } else if (roll < 0.58) {
          this.activeEvent = 'festival';
          audio.playFanfare();
          this.callbacks.onToast(i18n.t('festivalToast'), 'gold');
        } else if (roll < 0.8) {
          this.activeEvent = 'night_rush';
          this.callbacks.onToast(i18n.t('nightRushToast'), 'gold');
        } else {
          this.activeEvent = 'clear';
        }
        this.eventTimer = 30;
        this.callbacks.onHudDirty();
      }
    }

    const targetRain = this.activeEvent === 'rain' ? 1 : 0;
    this.rainAmount = damp(this.rainAmount, targetRain, 1.5, dt);
    audio.setRainIntensity(playing ? this.rainAmount : 0);

    const nightFactor =
      this.activeEvent === 'night_rush'
        ? 0.85
        : Math.max(0, Math.sin(this.dayCycle * Math.PI * 2 - Math.PI * 0.5) * 0.65);

    const dayTop = new THREE.Color(0x2a4f7c);
    const nightTop = new THREE.Color(0x0c1428);
    const dayMid = new THREE.Color(0xd98a5f);
    const nightMid = new THREE.Color(0x2a2440);
    const dayBot = new THREE.Color(0xf6cc82);
    const nightBot = new THREE.Color(0x3a2a38);

    (this.skyUniforms.topColor.value as THREE.Color).lerpColors(dayTop, nightTop, nightFactor);
    (this.skyUniforms.midColor.value as THREE.Color).lerpColors(dayMid, nightMid, nightFactor);
    (this.skyUniforms.bottomColor.value as THREE.Color).lerpColors(dayBot, nightBot, nightFactor);

    this.sunLight.intensity = 2.35 * (1 - nightFactor * 0.72) * (1 - this.rainAmount * 0.35);
    this.hemiLight.intensity = 0.92 * (1 - nightFactor * 0.45);
    (this.scene.fog as THREE.FogExp2).color.lerpColors(
      new THREE.Color(0xe4b582),
      new THREE.Color(0x1f2233),
      nightFactor,
    );

    // Rain streak motion
    const rMat = this.rainPoints.material as THREE.PointsMaterial;
    rMat.opacity = this.rainAmount * 0.65;
    if (this.rainAmount > 0.05) {
      const attr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 19 * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 14;
      }
      attr.needsUpdate = true;
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera, playing: boolean): void {
    this.time += dt;
    this.updateAtmosphere(dt, playing);

    const lightsBoost =
      gameState.data.dhaba.upgrades.lights * 0.6 + (this.activeEvent === 'festival' ? 1.4 : 0);
    for (let i = 0; i < this.world.fairyBulbs.length; i++) {
      const m = this.world.fairyBulbs[i].material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 2.2 + lightsBoost + Math.sin(this.time * 3.2 + i * 0.9) * 0.7;
    }

    const pulse = 0.35 + Math.sin(this.time * 4) * 0.18;
    (this.world.tandoorRing.material as THREE.MeshBasicMaterial).opacity = pulse;
    (this.world.chaiRing.material as THREE.MeshBasicMaterial).opacity = pulse;

    this.particles.update(dt, this.time);

    if (!this.truckActive) {
      this.truckTimer -= dt;
      if (this.truckTimer <= 0) {
        this.truckActive = true;
        this.truckHornPlayed = false;
        this.world.passingTruck.position.x = -56;
      }
    } else {
      this.world.passingTruck.position.x += 13.5 * dt;
      if (!this.truckHornPlayed && this.world.passingTruck.position.x > -14) {
        this.truckHornPlayed = true;
        if (playing) audio.playTruckHorn();
      }
      if (this.world.passingTruck.position.x > 58) {
        this.truckActive = false;
        this.truckTimer = 14 + Math.random() * 10;
      }
    }

    if (playing) {
      const dragX = input.consumeOrbitDeltaX();
      if (Math.abs(dragX) > 0.01) {
        this.cameraYaw = clamp(this.cameraYaw - dragX * 0.0045, -0.65, 0.65);
      }

      this.player.update(dt, this.cameraYaw, this.miniGameOpen);
      this.updateHelper(dt);

      this.customers.update(
        dt,
        () => {
          gameState.data.dhaba.reputation = clamp(
            gameState.data.dhaba.reputation - 0.1,
            1.0,
            5.0,
          );
          gameState.markDirty();
          this.callbacks.onToast(i18n.t('customerLeft'), 'warn');
          this.callbacks.onHudDirty();
        },
        () => {},
      );

      audio.updateListener(
        this.player.position.x,
        this.player.position.z,
        this.world.tandoorPos.x,
        this.world.tandoorPos.z,
        this.world.highwayZ,
        dt,
      );

      const prompt = this.miniGameOpen ? null : this.evaluateInteraction();
      const prevLabel = this.currentPrompt?.label ?? null;
      const nextLabel = prompt?.label ?? null;
      this.currentPrompt = prompt;
      if (prevLabel !== nextLabel) {
        this.callbacks.onPromptChange(prompt);
      }

      if (input.consumeInteract() && prompt && !this.miniGameOpen) {
        prompt.action();
      }

      const dist = 12.2;
      const height = 7.4;
      const targetX = this.player.position.x * 0.55 + Math.sin(this.cameraYaw) * dist;
      const targetZ = this.player.position.z * 0.45 + Math.cos(this.cameraYaw) * dist;
      camera.position.x = damp(camera.position.x, targetX, 4.5, dt);
      camera.position.y = damp(camera.position.y, height, 4.5, dt);
      camera.position.z = damp(camera.position.z, targetZ, 4.5, dt);
      camera.lookAt(this.player.position.x * 0.45, 1.35, this.player.position.z * 0.25 - 1.2);
    } else {
      const angle = Math.sin(this.time * 0.16) * 0.36;
      camera.position.x = damp(camera.position.x, Math.sin(angle) * 15.2, 2.0, dt);
      camera.position.y = damp(camera.position.y, 7.6, 2.0, dt);
      camera.position.z = damp(camera.position.z, Math.cos(angle) * 13.8 + 1.5, 2.0, dt);
      camera.lookAt(0, 2.7, -1.6);
      this.callbacks.onBadgesUpdate([]);
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const badges: ScreenBadge[] = [];
    for (const c of this.customers.customers) {
      if (c.phase === 'walking_in' || c.phase === 'walking_out') continue;
      this.tempVec.set(c.table.position.x, c.phase === 'dirty' ? 1.3 : 2.35, c.table.position.z);
      this.tempVec.project(camera);
      const visible = this.tempVec.z < 1 && this.tempVec.z > -1;
      const x = (this.tempVec.x * 0.5 + 0.5) * w;
      const y = (-this.tempVec.y * 0.5 + 0.5) * h;

      let kind: ScreenBadge['kind'] = 'order';
      let text = '?';
      if (c.phase === 'waiting_order') {
        kind = 'order';
        text = i18n.t('promptTakeOrder');
      } else if (c.phase === 'waiting_food') {
        kind = 'waiting';
        text = `${getDishIcon(c.dish)} ${i18n.t(c.dish)}`;
      } else if (c.phase === 'eating') {
        kind = 'eating';
        text = '😋';
      } else if (c.phase === 'dirty') {
        kind = 'dirty';
        text = i18n.t('promptClean');
      }

      badges.push({
        id: c.id,
        x,
        y,
        text,
        kind,
        dish: c.dish,
        patience: clamp(c.patience, 0, 1),
        visible,
      });
    }
    this.callbacks.onBadgesUpdate(badges);
  }

  dispose(): void {
    this.particles.dispose();
  }
}
