import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GraphicsQuality } from './GameState';

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private currentScene: THREE.Scene | null = null;
  private quality: GraphicsQuality = 'high';
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, quality: GraphicsQuality) {
    this.canvas = canvas;
    this.quality = quality;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality === 'high',
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type =
      quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(48, w / Math.max(h, 1), 0.2, 260);
    this.camera.position.set(0, 8.5, 13);

    this.applyQuality(quality);
    window.addEventListener('resize', this.onResize);
  }

  setScene(scene: THREE.Scene): void {
    this.currentScene = scene;
    this.rebuildComposer();
  }

  applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1.0);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.type =
      quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.rebuildComposer();
  }

  private rebuildComposer(): void {
    if (!this.currentScene || this.quality === 'low') {
      this.composer = null;
      this.bloomPass = null;
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.currentScene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.55, 0.86);
    composer.addPass(bloom);
    this.composer = composer;
    this.bloomPass = bloom;
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 1.75 : 1.0);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  };

  render(): void {
    if (!this.currentScene) return;
    if (this.composer && this.quality === 'high') {
      this.composer.render();
    } else {
      this.renderer.render(this.currentScene, this.camera);
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
