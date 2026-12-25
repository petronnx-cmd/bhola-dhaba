import * as THREE from 'three';
import {
  createAsphaltTexture,
  createGroundTexture,
  createSignboardTexture,
  createTruckArtTexture,
} from '../../utils/Textures';
import { audio } from '../../core/AudioManager';
import { gameState } from '../../core/GameState';
import { i18n } from '../../core/I18n';
import { clamp, damp, randRange } from '../../utils/Math';

export interface CargoJob {
  id: string;
  name: string;
  pay: number;
  distance: number;
}

export const CARGO_JOBS: CargoJob[] = [
  { id: 'wheat', name: 'Wheat Sacks', pay: 480, distance: 1800 },
  { id: 'mangoes', name: 'Fresh Mangoes', pay: 650, distance: 2000 },
  { id: 'brass', name: 'Brass Ware', pay: 820, distance: 2200 },
  { id: 'textiles', name: 'Cotton Textiles', pay: 980, distance: 2400 },
];

export interface HighwayHudState {
  speedKmh: number;
  distanceM: number;
  goalM: number;
  cargoName: string;
  stopPrompt: { label: string; action: () => void } | null;
}

export interface HighwayCallbacks {
  onHudUpdate: (state: HighwayHudState) => void;
  onToast: (msg: string, tone?: 'gold' | 'green' | 'warn') => void;
  onFamilyCall: (message: string) => void;
  onJobComplete: (cargoName: string, pay: number) => void;
}

interface TrafficCar {
  mesh: THREE.Group;
  laneX: number;
  z: number;
  speed: number;
}

export interface DriveControls {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}

function buildPlayerTruck(artTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x222225, roughness: 0.85 });
  const cabMat = new THREE.MeshStandardMaterial({
    color: gameState.data.driver.truckTier === 'fleet' ? 0xd48d28 : gameState.data.driver.truckTier === 'owned' ? 0x0e6b62 : 0x5c6873,
    roughness: 0.45,
    metalness: 0.18,
  });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0xc97b2c, roughness: 0.88 });
  const artMat = new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3240, roughness: 0.12, metalness: 0.45 });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.35, 6.6), darkMat);
  chassis.position.set(0, 0.72, 0);
  chassis.castShadow = true;
  g.add(chassis);

  // Cargo bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.35, 4.4), tarpMat);
  bed.position.set(0, 2.02, 1.05);
  bed.castShadow = true;
  g.add(bed);

  // Rear "HORN OK PLEASE" art board
  const rearArt = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 1.18), artMat);
  rearArt.position.set(0, 1.68, 3.27);
  g.add(rearArt);

  // Cab (front faces -Z)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.9, 2.1), cabMat);
  cab.position.set(0, 1.82, -2.15);
  cab.castShadow = true;
  g.add(cab);

  // Ornate wooden crown
  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(2.36, 0.55, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.5 }),
  );
  crown.position.set(0, 3.02, -1.7);
  g.add(crown);

  // Windshield
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.72, 0.08), glassMat);
  ws.position.set(0, 2.18, -3.22);
  g.add(ws);

  // Headlights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd066,
    emissiveIntensity: 2.5,
  });
  [-0.78, 0.78].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), hlMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(x, 1.24, -3.22);
    g.add(hl);
  });

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-1.12, -2.2],
    [1.12, -2.2],
    [-1.12, 0.4],
    [1.12, 0.4],
    [-1.12, 2.3],
    [1.12, 2.3],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.48, wz);
    w.castShadow = true;
    g.add(w);
  });

  return g;
}

function buildTrafficMesh(color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.0, 3.8),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25 }),
  );
  body.position.y = 0.75;
  body.castShadow = true;
  g.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.65, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.4 }),
  );
  cabin.position.set(0, 1.5, 0.1);
  g.add(cabin);

  return g;
}

export class HighwayScene {
  readonly scene = new THREE.Scene();
  private truck: THREE.Group;
  private roadMesh: THREE.Mesh;
  private roadTex: THREE.CanvasTexture;
  private groundTex: THREE.CanvasTexture;
  private traffic: TrafficCar[] = [];
  private landmarks: THREE.Group[] = [];
  private dhabaLandmark: THREE.Group;
  private fuelLandmark: THREE.Group;
  private tollLandmark: THREE.Group;

  private laneX = -2.2;
  private speed = 0; // m/s
  private distanceM = 0;
  private activeJob: CargoJob = CARGO_JOBS[0];
  private time = 0;
  private familyCallSent = false;
  private punctureRollTimer = 26;
  private stopPrompt: { label: string; action: () => void } | null = null;
  private keys = new Set<string>();
  touchControls: DriveControls = { throttle: false, brake: false, left: false, right: false };

  constructor(private cb: HighwayCallbacks) {
    this.scene.background = new THREE.Color(0xe8be88);
    this.scene.fog = new THREE.FogExp2(0xe4b582, 0.0085);

    const hemi = new THREE.HemisphereLight(0xffe1b0, 0x5c3e26, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffd088, 2.2);
    sun.position.set(-28, 22, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);

    this.groundTex = createGroundTexture();
    this.groundTex.repeat.set(16, 26);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 260),
      new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 0.96 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.roadTex = createAsphaltTexture();
    this.roadTex.repeat.set(14, 1);
    this.roadTex.rotation = Math.PI / 2;
    this.roadTex.center.set(0.5, 0.5);
    this.roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 260),
      new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.88 }),
    );
    this.roadMesh.rotation.x = -Math.PI / 2;
    this.roadMesh.position.y = 0.03;
    this.roadMesh.receiveShadow = true;
    this.scene.add(this.roadMesh);

    const artTex = createTruckArtTexture();
    this.truck = buildPlayerTruck(artTex);
    this.truck.position.set(this.laneX, 0, 6);
    this.scene.add(this.truck);

    // Roadside mustard bushes & trees scrolling past
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b6e29, roughness: 0.9 });

    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const g = new THREE.Group();
      const x = side * randRange(9, 24);
      const z = -120 + i * 11;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), flowerMat);
      bush.position.y = 0.9;
      g.add(bush);
      if (i % 3 === 0) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.2, 6), trunkMat);
        trunk.position.set(side * 4, 1.6, 0);
        const top = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), leafMat);
        top.position.set(side * 4, 4.1, 0);
        g.add(trunk, top);
      }
      g.position.set(x, 0, z);
      this.scene.add(g);
      this.landmarks.push(g);
    }

    // Bhola Dhaba Roadside Pit Stop landmark
    this.dhabaLandmark = new THREE.Group();
    const shack = new THREE.Mesh(
      new THREE.BoxGeometry(8, 3.4, 5),
      new THREE.MeshStandardMaterial({ color: 0xd9a870, roughness: 0.9 }),
    );
    shack.position.y = 1.7;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.3, 6),
      new THREE.MeshStandardMaterial({ color: 0x8f2d1e, roughness: 0.7 }),
    );
    roof.position.y = 3.55;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 2.0),
      new THREE.MeshStandardMaterial({ map: createSignboardTexture(), roughness: 0.55 }),
    );
    sign.position.set(0, 4.6, 2.5);
    this.dhabaLandmark.add(shack, roof, sign);
    this.dhabaLandmark.position.set(-11.5, 0, -90);
    this.scene.add(this.dhabaLandmark);

    // Toll Plaza landmark
    this.tollLandmark = new THREE.Group();
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.5, 4),
      new THREE.MeshStandardMaterial({ color: 0x0e5a5c, roughness: 0.5 }),
    );
    canopy.position.y = 4.8;
    [-6.2, 6.2].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.8, 1.2), new THREE.MeshStandardMaterial({ color: 0xf4c430 }));
      p.position.set(px, 2.4, 0);
      this.tollLandmark.add(p);
    });
    this.tollLandmark.add(canopy);
    this.tollLandmark.position.set(0, 0, -110);
    this.scene.add(this.tollLandmark);

    // Fuel & Repair Stop landmark
    this.fuelLandmark = new THREE.Group();
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(6, 3.8, 4.5),
      new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.6 }),
    );
    pump.position.y = 1.9;
    this.fuelLandmark.add(pump);
    this.fuelLandmark.position.set(10.5, 0, -100);
    this.scene.add(this.fuelLandmark);

    // Traffic cars
    const carColors = [0xd9483b, 0x2c6e91, 0xf2f0e6, 0x4e7c3e, 0xd49c2a];
    for (let i = 0; i < 4; i++) {
      const mesh = buildTrafficMesh(carColors[i % carColors.length]);
      const laneX = i % 2 === 0 ? 2.4 : -2.2;
      const z = -25 - i * 32;
      mesh.position.set(laneX, 0, z);
      this.scene.add(mesh);
      this.traffic.push({
        mesh,
        laneX,
        z,
        speed: i % 2 === 0 ? -12 : 9,
      });
    }

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'KeyH') audio.playTruckHorn();
    if (e.code === 'KeyE' && this.stopPrompt) {
      this.stopPrompt.action();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  setJob(job: CargoJob): void {
    this.activeJob = job;
    this.distanceM = 0;
    this.familyCallSent = false;
  }

  triggerStopAction(): void {
    this.stopPrompt?.action();
  }

  horn(): void {
    audio.playTruckHorn();
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    this.time += dt;
    const drv = gameState.data.driver;

    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchControls.throttle;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchControls.brake;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchControls.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchControls.right;

    const maxSpeed = drv.punctured ? 14 : drv.fuel <= 0 ? 4 : 30;
    if (gas) {
      this.speed = Math.min(maxSpeed, this.speed + 14 * dt);
    } else if (brake) {
      this.speed = Math.max(0, this.speed - 22 * dt);
    } else {
      this.speed = Math.max(0, this.speed - 4.5 * dt);
    }

    const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
    if (this.speed > 0.5) {
      this.laneX = clamp(this.laneX + steerInput * 6.5 * dt, -3.9, 3.9);
    }
    this.truck.position.x = damp(this.truck.position.x, this.laneX, 10, dt);
    this.truck.rotation.z = damp(this.truck.rotation.z, -steerInput * 0.04, 8, dt);

    // Move highway & distance
    const moved = this.speed * dt * 1.45;
    this.distanceM += moved;
    this.roadTex.offset.x += (moved * 0.09);
    this.groundTex.offset.y -= (moved * 0.06);

    // Driver life drains gradually while driving
    if (this.speed > 2) {
      drv.fuel = clamp(drv.fuel - dt * 0.0085, 0, 1);
      drv.hunger = clamp(drv.hunger - dt * 0.0055, 0, 1);
      drv.sleep = clamp(drv.sleep - dt * 0.004, 0, 1);
      drv.truckHealth = clamp(drv.truckHealth - dt * 0.0025, 0.1, 1);
      gameState.markDirty();
    }

    // Random puncture chance on long drives
    this.punctureRollTimer -= dt;
    if (this.punctureRollTimer <= 0 && this.speed > 12 && !drv.punctured) {
      this.punctureRollTimer = 34;
      if (Math.random() < 0.25) {
        drv.punctured = true;
        this.cb.onToast(i18n.t('punctureToast'), 'warn');
      }
    }

    // Occasional warm family call at 45% progress
    if (!this.familyCallSent && this.distanceM > this.activeJob.distance * 0.45) {
      this.familyCallSent = true;
      this.cb.onFamilyCall(
        i18n.getLanguage() === 'hinglish'
          ? 'Beta, dhyaan se gaadi chalana! Bhola Dhaba pe chai pi lena aur time pe ghar aana.'
          : 'Drive safely, beta! Stop at Bhola Dhaba for hot chai and come home safe.',
      );
    }

    // Speed-reactive engine audio
    audio.setTruckEngine(true, this.speed / 30);

    // Scroll roadside landmarks
    for (const lm of this.landmarks) {
      lm.position.z += this.speed * dt;
      if (lm.position.z > 30) {
        lm.position.z = -180;
      }
    }

    // Position iconic pit stops based on route distance
    this.dhabaLandmark.position.z = 6 - (850 - (this.distanceM % 1600));
    this.tollLandmark.position.z = 6 - (1250 - (this.distanceM % 1600));
    this.fuelLandmark.position.z = 6 - (1550 - (this.distanceM % 1600));

    // Check active pit stop proximity
    let prompt: { label: string; action: () => void } | null = null;
    if (Math.abs(this.dhabaLandmark.position.z - 6) < 28) {
      prompt = {
        label: i18n.t('stopDhaba'),
        action: () => {
          if (drv.money < 60) return;
          drv.money -= 60;
          drv.hunger = 1.0;
          drv.sleep = Math.min(1, drv.sleep + 0.35);
          drv.dhabaVisits += 1;
          // CROSS-MODE CONNECTION: Eating at Bhola Dhaba boosts the Dhaba's reputation & revenue!
          gameState.data.dhaba.money += 60;
          gameState.data.dhaba.reputation = clamp(gameState.data.dhaba.reputation + 0.2, 1.0, 5.0);
          gameState.markDirty();
          audio.playCoin();
          this.cb.onToast(i18n.t('dhabaBoostToast'), 'green');
        },
      };
    } else if (Math.abs(this.fuelLandmark.position.z - 6) < 28) {
      prompt = {
        label: drv.punctured || drv.truckHealth < 0.7 ? i18n.t('stopRepair') : i18n.t('stopFuel'),
        action: () => {
          if (drv.punctured || drv.truckHealth < 0.7) {
            if (drv.money < 150) return;
            drv.money -= 150;
            drv.truckHealth = 1.0;
            drv.punctured = false;
            audio.playUtensil();
          } else {
            if (drv.money < 120) return;
            drv.money -= 120;
            drv.fuel = 1.0;
            drv.sleep = 1.0;
            audio.playCoin();
          }
          gameState.markDirty();
        },
      };
    } else if (Math.abs(this.tollLandmark.position.z - 6) < 20) {
      prompt = {
        label: i18n.t('stopToll'),
        action: () => {
          if (drv.money < 40) return;
          drv.money -= 40;
          gameState.markDirty();
          audio.playCoin();
        },
      };
    }
    this.stopPrompt = prompt;

    // Update traffic cars & simple collision nudge
    for (const car of this.traffic) {
      car.z += (this.speed - car.speed) * dt;
      if (car.z > 28) {
        car.z = -120 - Math.random() * 40;
      } else if (car.z < -165) {
        car.z = 24;
      }
      car.mesh.position.set(car.laneX, 0, car.z);

      if (Math.abs(car.z - 6) < 4.2 && Math.abs(car.laneX - this.truck.position.x) < 1.9) {
        this.speed = Math.max(0, this.speed * 0.5);
        drv.truckHealth = clamp(drv.truckHealth - 0.06, 0.1, 1);
        car.z = -110;
        audio.playSlap();
        this.cb.onToast(i18n.t('punctureToast'), 'warn');
      }
    }

    // Complete job delivery
    if (this.distanceM >= this.activeJob.distance) {
      const pay = this.activeJob.pay;
      drv.money += pay;
      drv.deliveries += 1;
      drv.homeLevel = Math.min(4, 1 + Math.floor(drv.deliveries / 2));
      gameState.markDirty();
      audio.playFanfare();
      this.cb.onJobComplete(this.activeJob.name, pay);
      // Roll next cargo job
      const nextIdx = (CARGO_JOBS.findIndex((j) => j.id === this.activeJob.id) + 1) % CARGO_JOBS.length;
      this.setJob(CARGO_JOBS[nextIdx]);
    }

    // Chase camera
    camera.position.x = damp(camera.position.x, this.truck.position.x * 0.55, 5, dt);
    camera.position.y = damp(camera.position.y, 5.8, 5, dt);
    camera.position.z = damp(camera.position.z, 17.5, 5, dt);
    camera.lookAt(this.truck.position.x * 0.4, 2.0, -8);

    this.cb.onHudUpdate({
      speedKmh: Math.round(this.speed * 2.8),
      distanceM: Math.round(this.distanceM),
      goalM: this.activeJob.distance,
      cargoName: this.activeJob.name,
      stopPrompt: this.stopPrompt,
    });
  }

  dispose(): void {
    audio.setTruckEngine(false);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}
