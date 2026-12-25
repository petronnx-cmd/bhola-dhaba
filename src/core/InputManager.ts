export class InputManager {
  private keys = new Set<string>();
  private interactQueued = false;
  private touchMove = { x: 0, y: 0 };
  orbitDeltaX = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private domElement: HTMLElement | null = null;

  attach(el: HTMLElement): void {
    this.domElement = el;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    if (this.domElement) {
      this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (!this.keys.has(code) && (code === 'KeyE' || code === 'Space' || code === 'Enter')) {
      this.interactQueued = true;
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.isDragging = false;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button === 0 || e.pointerType === 'mouse' || e.pointerType === 'touch') {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.orbitDeltaX += dx;
  };

  private onPointerUp = (): void => {
    this.isDragging = false;
  };

  setTouchMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  triggerInteract(): void {
    this.interactQueued = true;
  }

  consumeInteract(): boolean {
    const v = this.interactQueued;
    this.interactQueued = false;
    return v;
  }

  consumeOrbitDeltaX(): number {
    const d = this.orbitDeltaX;
    this.orbitDeltaX = 0;
    return d;
  }

  getMoveVector(): { x: number; y: number } {
    let x = this.touchMove.x;
    let y = this.touchMove.y;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }
}

export const input = new InputManager();
