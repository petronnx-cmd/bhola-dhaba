import * as THREE from 'three';
import {
  createAsphaltTexture,
  createCharpaiTexture,
  createGroundTexture,
  createPlasterWallTexture,
  createSignboardTexture,
  createSmallBoardTexture,
  createTruckArtTexture,
} from '../../utils/Textures';
import { randRange } from '../../utils/Math';

export interface TableStation {
  id: number;
  position: THREE.Vector3;
  seatPos: THREE.Vector3;
  standPos: THREE.Vector3;
  group: THREE.Group;
  ring: THREE.Mesh;
  foodMesh: THREE.Group;
  dirtyMesh: THREE.Group;
}

export interface DhabaWorld {
  group: THREE.Group;
  tandoorPos: THREE.Vector3;
  chaiPos: THREE.Vector3;
  tandoorRing: THREE.Mesh;
  chaiRing: THREE.Mesh;
  tables: TableStation[];
  fairyBulbs: THREE.Mesh[];
  passingTruck: THREE.Group;
  mustardMeshes: THREE.InstancedMesh[];
  highwayZ: number;
}

function makeRing(radius: number, color: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius - 0.12, radius, 32);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.04;
  return mesh;
}

function buildTruck(artTex: THREE.CanvasTexture, cabColor: number, tarpColor: number): THREE.Group {
  const g = new THREE.Group();

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x222225, roughness: 0.85 });
  const cabMat = new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.48, metalness: 0.15 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: tarpColor, roughness: 0.88 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.25, metalness: 0.85 });
  const artMat = new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x203542, roughness: 0.12, metalness: 0.4 });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 2.2), darkMat);
  chassis.position.set(0, 0.72, 0);
  chassis.castShadow = true;
  g.add(chassis);

  // Cargo bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 2.35), tarpMat);
  bed.position.set(-1.1, 1.95, 0);
  bed.castShadow = true;
  bed.receiveShadow = true;
  g.add(bed);

  // Decorative wooden side panels with truck art
  const sideL = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.35), artMat);
  sideL.position.set(-1.1, 1.65, 1.19);
  g.add(sideL);

  const sideR = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.35), artMat);
  sideR.position.set(-1.1, 1.65, -1.19);
  sideR.rotation.y = Math.PI;
  g.add(sideR);

  // Ornate wooden crown above cab (classic Indian truck)
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 2.3), new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.5 }));
  crown.position.set(1.65, 3.05, 0);
  crown.castShadow = true;
  g.add(crown);

  // Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.85, 2.15), cabMat);
  cab.position.set(2.2, 1.8, 0);
  cab.castShadow = true;
  g.add(cab);

  // Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.78), glassMat);
  windshield.position.set(3.24, 2.15, 0);
  g.add(windshield);

  // Front chrome bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 2.3), chromeMat);
  bumper.position.set(3.35, 0.78, 0);
  g.add(bumper);

  // Headlights (warm glow)
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd066,
    emissiveIntensity: 2.2,
  });
  [-0.72, 0.72].forEach((z) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), lightMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(3.28, 1.25, z);
    g.add(hl);
  });

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16);
  wheelGeo.rotateX(Math.PI / 2);
  [
    [-2.4, 1.05],
    [-2.4, -1.05],
    [-0.4, 1.05],
    [-0.4, -1.05],
    [2.3, 1.05],
    [2.3, -1.05],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.48, wz);
    w.castShadow = true;
    g.add(w);
  });

  return g;
}

function buildCharpai(charpaiTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4126, roughness: 0.85 });
  const weaveMat = new THREE.MeshStandardMaterial({ map: charpaiTex, roughness: 0.92 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 1.05), woodMat);
  frame.position.y = 0.42;
  frame.castShadow = true;
  frame.receiveShadow = true;
  g.add(frame);

  const weave = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.88), weaveMat);
  weave.position.y = 0.46;
  weave.receiveShadow = true;
  g.add(weave);

  const legGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.44, 8);
  [
    [-0.92, -0.42],
    [0.92, -0.42],
    [-0.92, 0.42],
    [0.92, 0.42],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 0.22, lz);
    leg.castShadow = true;
    g.add(leg);
  });

  return g;
}

function buildTree(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.95 });
  const leafColors = [0x4c6b2a, 0x5c7d31, 0x3e5c24];

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 2.8 * scale, 8), trunkMat);
  trunk.position.y = 1.4 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const puffs = [
    [0, 3.3, 0, 1.7],
    [1.0, 2.9, 0.5, 1.2],
    [-1.0, 3.0, -0.4, 1.25],
    [0.2, 3.1, -1.0, 1.1],
    [-0.4, 3.9, 0.4, 1.15],
  ];
  puffs.forEach(([x, y, z, r], i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: leafColors[i % leafColors.length],
      roughness: 0.9,
    });
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), mat);
    m.position.set(x * scale, y * scale, z * scale);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  });

  return g;
}

function buildFairyString(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag: number,
  count: number,
  bulbsOut: THREE.Mesh[],
): void {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const wireGeo = new THREE.TubeGeometry(curve, 16, 0.015, 4, false);
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x261d17 });
  group.add(new THREE.Mesh(wireGeo, wireMat));

  const palette = [0xffcf5c, 0xff9f40, 0xfff0b3, 0xff704d];
  const bulbGeo = new THREE.SphereGeometry(0.068, 8, 8);
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = curve.getPoint(t);
    const col = palette[i % palette.length];
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.copy(p);
    group.add(bulb);
    bulbsOut.push(bulb);
  }
}

export function createDhabaWorld(): DhabaWorld {
  const group = new THREE.Group();
  const highwayZ = 10.5;
  const fairyBulbs: THREE.Mesh[] = [];

  const groundTex = createGroundTexture();
  const asphaltTex = createAsphaltTexture();
  const charpaiTex = createCharpaiTexture();
  const wallTex = createPlasterWallTexture();
  const signTex = createSignboardTexture();
  const chaiBoardTex = createSmallBoardTexture('GARAM CHAI', '₹15 • CUTTING', '#0e5a5c');
  const rotiBoardTex = createSmallBoardTexture('TANDOORI ROTI', '₹20 • FRESH', '#8f291c');
  const truckArtTex = createTruckArtTexture();

  // Ground plane (courtyard & fields)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 110),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Subtle paved apron in front of dhaba
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8.5),
    new THREE.MeshStandardMaterial({ color: 0xb79066, roughness: 0.95 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, 0.015, -1.5);
  apron.receiveShadow = true;
  group.add(apron);

  // NH-44 Asphalt Highway
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 8.2),
    new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.025, highwayZ);
  road.receiveShadow = true;
  group.add(road);

  // Gravel shoulder along highway
  const shoulder = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x9b7e5b, roughness: 0.98 }),
  );
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.set(0, 0.02, highwayZ - 5.2);
  shoulder.receiveShadow = true;
  group.add(shoulder);

  // Main Dhaba Shack Pavilion
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3620, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c3422, roughness: 0.72, metalness: 0.25 });

  // Back wall & side walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.6, 0.35), wallMat);
  backWall.position.set(0, 1.8, -6.2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  [-5.2, 5.2].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 3.6), wallMat);
    side.position.set(x, 1.7, -4.5);
    side.castShadow = true;
    side.receiveShadow = true;
    group.add(side);
  });

  // Raised kitchen floor
  const kFloor = new THREE.Mesh(
    new THREE.BoxGeometry(10.8, 0.16, 4.4),
    new THREE.MeshStandardMaterial({ color: 0x7d6552, roughness: 0.9 }),
  );
  kFloor.position.set(0, 0.08, -4.3);
  kFloor.receiveShadow = true;
  group.add(kFloor);

  // Wooden pillars along front
  [-5.0, -1.7, 1.7, 5.0].forEach((px) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.25, 10), woodMat);
    p.position.set(px, 1.65, -2.55);
    p.castShadow = true;
    group.add(p);
  });

  // Slanted tin roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.18, 5.6), roofMat);
  roof.position.set(0, 3.48, -4.2);
  roof.rotation.x = 0.11;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Hanging warm bulb inside shack
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c0,
    emissive: 0xffb347,
    emissiveIntensity: 3.0,
  });
  [-2.6, 0, 2.6].forEach((bx) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bulbMat);
    b.position.set(bx, 2.95, -3.9);
    group.add(b);
  });

  // Main hand-painted BHOLA DHABA signboard on roof
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.25, 0.22), woodMat);
  signFrame.position.set(0, 4.65, -2.2);
  signFrame.castShadow = true;
  group.add(signFrame);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(6.9, 2.02),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }),
  );
  signFace.position.set(0, 4.65, -2.08);
  group.add(signFace);

  // Smaller hanging side boards
  const chaiBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.72),
    new THREE.MeshStandardMaterial({ map: chaiBoardTex, roughness: 0.6 }),
  );
  chaiBoard.position.set(3.4, 2.55, -2.02);
  group.add(chaiBoard);

  const rotiBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 0.72),
    new THREE.MeshStandardMaterial({ map: rotiBoardTex, roughness: 0.6 }),
  );
  rotiBoard.position.set(-3.4, 2.55, -2.02);
  group.add(rotiBoard);

  // Back counter shelves with steel dabbas (spice/storage tins)
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.7), woodMat);
  shelf.position.set(0, 1.85, -5.75);
  group.add(shelf);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.22, metalness: 0.85 });
  for (let i = -3; i <= 3; i++) {
    const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.36 + (i % 2) * 0.1, 12), steelMat);
    tin.position.set(i * 0.62, 2.1, -5.72);
    group.add(tin);
  }

  // Front service counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.95, 0.9), wallMat);
  counter.position.set(0, 0.5, -2.55);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 1.05), steelMat);
  counterTop.position.set(0, 1.0, -2.55);
  counterTop.receiveShadow = true;
  group.add(counterTop);

  // --- STATION 1: TANDOOR (left side) ---
  const tandoorPos = new THREE.Vector3(-3.3, 0, -2.0);
  const tandoorGroup = new THREE.Group();
  tandoorGroup.position.copy(tandoorPos);

  const clayBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.82, 1.08, 18),
    new THREE.MeshStandardMaterial({ color: 0xb0683c, roughness: 0.9 }),
  );
  clayBody.position.y = 0.54;
  clayBody.castShadow = true;
  clayBody.receiveShadow = true;
  tandoorGroup.add(clayBody);

  const clayRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.11, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x8f4e2b, roughness: 0.85 }),
  );
  clayRim.rotation.x = Math.PI / 2;
  clayRim.position.y = 1.08;
  tandoorGroup.add(clayRim);

  const coals = new THREE.Mesh(
    new THREE.CircleGeometry(0.43, 18),
    new THREE.MeshStandardMaterial({
      color: 0xff5a1a,
      emissive: 0xff4500,
      emissiveIntensity: 2.8,
      roughness: 0.6,
    }),
  );
  coals.rotation.x = -Math.PI / 2;
  coals.position.y = 0.92;
  tandoorGroup.add(coals);

  const tandoorLight = new THREE.PointLight(0xff7722, 2.2, 8);
  tandoorLight.position.set(0, 1.4, 0);
  tandoorGroup.add(tandoorLight);

  group.add(tandoorGroup);
  const tandoorRing = makeRing(1.35, 0xff9b38);
  tandoorRing.position.set(tandoorPos.x, 0.04, tandoorPos.z);
  group.add(tandoorRing);

  // --- STATION 2: CHAI STALL (right side) ---
  const chaiPos = new THREE.Vector3(3.3, 0, -2.0);
  const chaiGroup = new THREE.Group();
  chaiGroup.position.copy(chaiPos);

  const stoveTable = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.88, 0.95), woodMat);
  stoveTable.position.y = 0.44;
  stoveTable.castShadow = true;
  stoveTable.receiveShadow = true;
  chaiGroup.add(stoveTable);

  const patila = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.34, 16),
    new THREE.MeshStandardMaterial({ color: 0xd1a24e, roughness: 0.35, metalness: 0.72 }),
  );
  patila.position.set(-0.22, 1.05, 0);
  patila.castShadow = true;
  chaiGroup.add(patila);

  const chaiLiquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.25, 16),
    new THREE.MeshStandardMaterial({ color: 0xb97a3e, roughness: 0.2 }),
  );
  chaiLiquid.rotation.x = -Math.PI / 2;
  chaiLiquid.position.set(-0.22, 1.21, 0);
  chaiGroup.add(chaiLiquid);

  // Small stack of cutting chai glasses
  for (let i = 0; i < 3; i++) {
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.14, 10), steelMat);
    gl.position.set(0.35 + i * 0.14, 0.95, 0.18);
    chaiGroup.add(gl);
  }

  group.add(chaiGroup);
  const chaiRing = makeRing(1.35, 0x45d3c5);
  chaiRing.position.set(chaiPos.x, 0.04, chaiPos.z);
  group.add(chaiRing);

  // --- COURTYARD DINING TABLES (Charpai + Low Wooden Table) ---
  const tableCoords: [number, number][] = [
    [-4.3, 2.2],
    [4.3, 2.2],
    [-1.9, 4.1],
    [1.9, 4.1],
  ];
  const tables: TableStation[] = tableCoords.map(([tx, tz], id) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);

    const charpai = buildCharpai(charpaiTex);
    charpai.position.set(0, 0, 0.55);
    tg.add(charpai);

    const lowTable = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.8), woodMat);
    lowTable.position.set(0, 0.58, -0.45);
    lowTable.castShadow = true;
    lowTable.receiveShadow = true;
    tg.add(lowTable);

    [
      [-0.6, -0.75],
      [0.6, -0.75],
      [-0.6, -0.15],
      [0.6, -0.15],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.58, 8), woodMat);
      leg.position.set(lx, 0.29, lz);
      leg.castShadow = true;
      tg.add(leg);
    });

    // Food served visual (steel thali + glass)
    const foodMesh = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.03, 16), steelMat);
    plate.position.set(-0.15, 0.65, -0.45);
    foodMesh.add(plate);
    const rotiDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.025, 14),
      new THREE.MeshStandardMaterial({ color: 0xe3b870, roughness: 0.85 }),
    );
    rotiDisc.position.set(-0.15, 0.675, -0.45);
    foodMesh.add(rotiDisc);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.13, 10), steelMat);
    cup.position.set(0.25, 0.695, -0.42);
    foodMesh.add(cup);
    foodMesh.visible = false;
    tg.add(foodMesh);

    // Dirty dishes visual
    const dirtyMesh = new THREE.Group();
    const dPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.19, 0.035, 12),
      new THREE.MeshStandardMaterial({ color: 0x8c7b6a, roughness: 0.7 }),
    );
    dPlate.position.set(0.05, 0.65, -0.45);
    dPlate.rotation.z = 0.08;
    dirtyMesh.add(dPlate);
    const crumbMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 });
    for (let c = 0; c < 3; c++) {
      const crumb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), crumbMat);
      crumb.position.set(-0.15 + c * 0.18, 0.66, -0.5 + (c % 2) * 0.1);
      dirtyMesh.add(crumb);
    }
    dirtyMesh.visible = false;
    tg.add(dirtyMesh);

    const ring = makeRing(1.55, 0xffe066);
    ring.position.set(0, 0.04, -0.1);
    ring.visible = false;
    tg.add(ring);

    group.add(tg);
    return {
      id,
      position: new THREE.Vector3(tx, 0, tz),
      seatPos: new THREE.Vector3(tx, 0, tz + 0.52),
      standPos: new THREE.Vector3(tx, 0, tz - 1.15),
      group: tg,
      ring,
      foodMesh,
      dirtyMesh,
    };
  });

  // --- FAIRY LIGHT POLES & STRINGS ---
  const poleCoords = [
    [-7.6, 5.2],
    [7.6, 5.2],
    [-7.6, -2.5],
    [7.6, -2.5],
  ];
  poleCoords.forEach(([px, pz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.8, 8), woodMat);
    pole.position.set(px, 1.9, pz);
    pole.castShadow = true;
    group.add(pole);
  });

  buildFairyString(group, new THREE.Vector3(-7.6, 3.6, 5.2), new THREE.Vector3(7.6, 3.6, 5.2), 0.75, 16, fairyBulbs);
  buildFairyString(group, new THREE.Vector3(-7.6, 3.6, 5.2), new THREE.Vector3(-5.2, 3.35, -2.4), 0.55, 10, fairyBulbs);
  buildFairyString(group, new THREE.Vector3(7.6, 3.6, 5.2), new THREE.Vector3(5.2, 3.35, -2.4), 0.55, 10, fairyBulbs);
  buildFairyString(group, new THREE.Vector3(-5.4, 3.25, -1.65), new THREE.Vector3(5.4, 3.25, -1.65), 0.35, 14, fairyBulbs);

  // Warm ambient fairy glow lights over courtyard
  const yardLight = new THREE.PointLight(0xffcf77, 1.4, 16);
  yardLight.position.set(0, 3.8, 2.2);
  group.add(yardLight);

  // --- PARKED INDIAN HIGHWAY TRUCK ---
  const parkedTruck = buildTruck(truckArtTex, 0x136f63, 0xc97b2c);
  parkedTruck.position.set(-10.8, 0, 4.9);
  parkedTruck.rotation.y = 0.14;
  group.add(parkedTruck);

  // --- PASSING TRUCK ON NH-44 ---
  const passingTruck = buildTruck(truckArtTex, 0xb83823, 0x265e73);
  passingTruck.position.set(-52, 0, highwayZ + 1.8);
  group.add(passingTruck);

  // --- MUSTARD FIELDS (Sarson ke Khet) ---
  const stemGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c7c29, roughness: 0.92 });
  const flowerGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.85 });

  const mustardCount = 260;
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, mustardCount);
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, mustardCount);
  const dummy = new THREE.Object3D();

  let placed = 0;
  for (let i = 0; i < mustardCount; i++) {
    let x = randRange(-36, 36);
    let z = randRange(-26, -7.8);
    // Side mustard patches
    if (i % 4 === 0) {
      x = Math.random() > 0.5 ? randRange(11, 34) : randRange(-34, -13);
      z = randRange(-8, 3.5);
    }
    const s = randRange(0.8, 1.35);
    dummy.position.set(x, 0.36 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.y = randRange(0, Math.PI * 2);
    dummy.updateMatrix();
    stems.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, 0.82 * s, z);
    dummy.scale.set(s * 1.15, s * 0.75, s * 1.15);
    dummy.updateMatrix();
    flowers.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  stems.instanceMatrix.needsUpdate = true;
  flowers.instanceMatrix.needsUpdate = true;
  group.add(stems, flowers);

  // --- STYLIZED NEEM TREES ---
  const treeCoords: [number, number, number][] = [
    [-12.5, -6.5, 1.25],
    [11.2, -5.8, 1.15],
    [15.8, 1.5, 1.0],
    [-17.2, -1.2, 1.35],
    [-4.5, -14.5, 1.4],
    [6.5, -15.5, 1.3],
  ];
  treeCoords.forEach(([x, z, s]) => {
    const t = buildTree(s);
    t.position.set(x, 0, z);
    group.add(t);
  });

  // Roadside milestone stone (NH-44)
  const milestone = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.85, 0.25),
    new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.7 }),
  );
  milestone.position.set(8.6, 0.42, 6.2);
  milestone.castShadow = true;
  group.add(milestone);

  return {
    group,
    tandoorPos,
    chaiPos,
    tandoorRing,
    chaiRing,
    tables,
    fairyBulbs,
    passingTruck,
    mustardMeshes: [stems, flowers],
    highwayZ,
  };
}
