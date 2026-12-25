import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createSignboardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 320);

  // Cream/warm ochre background
  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, '#fff2cf');
  grad.addColorStop(1, '#f4d38a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 320);

  // Ornate border stripes (classic Indian highway signboard)
  ctx.strokeStyle = '#9e1f1b';
  ctx.lineWidth = 18;
  ctx.strokeRect(12, 12, 1000, 296);

  ctx.strokeStyle = '#0e5a5c';
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, 968, 264);

  // Decorative corner lotus diamonds
  const drawFlower = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#d95b16';
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.ellipse(0, -20, 8, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffcb3d';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawFlower(92, 160);
  drawFlower(932, 160);

  // Top tagline
  ctx.fillStyle = '#0e5a5c';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('★  NH-44 • SHUDDH DESI  ★', 512, 78);

  // Main Title
  ctx.fillStyle = '#9e1f1b';
  ctx.font = 'bold 94px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 4;
  ctx.fillText('BHOLA DHABA', 512, 178);
  ctx.shadowColor = 'transparent';

  // Bottom bar
  ctx.fillStyle = '#0e5a5c';
  ctx.fillRect(160, 212, 704, 52);
  ctx.fillStyle = '#ffde7d';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('TANDOORI ROTI  •  CUTTING CHAI  •  24 HRS', 512, 248);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createSmallBoardTexture(line1: string, line2: string, bg: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#ffdd88';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 148);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5d6';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(line1, 256, 94);
  ctx.fillStyle = '#ffd159';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(line2, 256, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGroundTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#a88459';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dusty patches
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 26;
    const shade = Math.random() > 0.5 ? 'rgba(130,96,58,0.16)' : 'rgba(204,170,120,0.15)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny pebbles
  for (let i = 0; i < 500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(85,62,38,0.35)' : 'rgba(235,212,175,0.28)';
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export function createAsphaltTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#3a393c';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 45 + Math.floor(Math.random() * 35);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Faded edge lines
  ctx.fillStyle = 'rgba(240,235,210,0.65)';
  ctx.fillRect(0, 26, 512, 10);
  ctx.fillRect(0, 476, 512, 10);

  // Dashed center line
  ctx.fillStyle = 'rgba(245,198,66,0.8)';
  for (let x = 20; x < 512; x += 128) {
    ctx.fillRect(x, 250, 72, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 1);
  return tex;
}

export function createCharpaiTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d8b77e';
  ctx.fillRect(0, 0, 256, 256);

  // Woven strips in warm Rajasthani/Punjabi palette
  const stripeColors = ['#c84d27', '#f0d8a8', '#1b5f66', '#e09b2d'];
  for (let i = 0; i < 256; i += 16) {
    ctx.fillStyle = stripeColors[Math.floor(i / 32) % stripeColors.length];
    ctx.globalAlpha = 0.85;
    ctx.fillRect(i, 0, 10, 256);
  }
  for (let j = 0; j < 256; j += 16) {
    ctx.fillStyle = (j / 16) % 2 === 0 ? '#e8cfa0' : '#a86932';
    ctx.globalAlpha = 0.65;
    ctx.fillRect(0, j, 256, 9);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createPlasterWallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#f2ddc0');
  grad.addColorStop(0.75, '#e2be8f');
  grad.addColorStop(1, '#ba8858');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 300; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(120,76,42,0.08)' : 'rgba(255,245,220,0.12)';
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lower painted terracotta dado stripe
  ctx.fillStyle = '#9e3e24';
  ctx.fillRect(0, 206, 256, 50);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(0, 202, 256, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createTruckArtTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#0e5a5c';
  ctx.fillRect(0, 0, 512, 256);

  // Bright scalloped border
  ctx.strokeStyle = '#ffbe2e';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.strokeStyle = '#e03e2d';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 208);

  // Side marigold triangles
  for (let x = 40; x < 470; x += 38) {
    ctx.fillStyle = (x / 38) % 2 === 0 ? '#ff6f20' : '#ffd84d';
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x + 19, 60);
    ctx.lineTo(x + 38, 30);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, 226);
    ctx.lineTo(x + 19, 196);
    ctx.lineTo(x + 38, 226);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5d0';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('HORN OK PLEASE', 256, 134);
  ctx.fillStyle = '#ffd159';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('★  ALL INDIA PERMIT  ★', 256, 174);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,248,230,0.55)');
  grad.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
