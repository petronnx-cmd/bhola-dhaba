import type { DishId } from '../core/GameState';
import { i18n } from '../core/I18n';
import { audio } from '../core/AudioManager';

export class MiniGameUI {
  private container: HTMLElement;
  private rafId = 0;
  private active = false;

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    parent.appendChild(this.container);
  }

  open(dish: DishId, onComplete: (quality: number) => void): void {
    this.close();
    this.active = true;
    switch (dish) {
      case 'roti':
        this.runTimingBarGame('🔥', 'rotiTitle', 'rotiHint', 'rotiPull', 0.52, 0.74, 1.15, () => audio.playSlap(), onComplete);
        break;
      case 'dal':
        this.runTimingBarGame('🍲', 'dalTitle', 'dalHint', 'dalAction', 0.42, 0.62, 1.45, () => audio.playSizzle(0.5), onComplete);
        break;
      case 'chai':
        this.runHoldGame('☕', 'chaiTitle', 'chaiHint', 'chaiAction', 0.62, 0.84, 0.78, onComplete);
        break;
      case 'paneer':
        this.runStirGame('🍛', 'paneerTitle', 'paneerHint', 'paneerAction', 3, onComplete);
        break;
      case 'lassi':
        this.runChurnGame('🥛', 'lassiTitle', 'lassiHint', 'lassiAction', onComplete);
        break;
    }
  }

  private runTimingBarGame(
    emoji: string,
    titleKey: string,
    hintKey: string,
    btnKey: string,
    sweetStart: number,
    sweetEnd: number,
    speed: number,
    hitSfx: () => void,
    onComplete: (quality: number) => void,
  ): void {
    let pos = 0;
    let dir = 1;
    let done = false;
    let lastTime = performance.now();

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">${emoji} ${i18n.t(titleKey)}</div>
          <p style="text-align:center;font-size:14px;color:#f4dcae">${i18n.t(hintKey)}</p>
          <div class="minigame-bar">
            <div class="minigame-sweet" style="left:${sweetStart * 100}%;width:${(sweetEnd - sweetStart) * 100}%"></div>
            <div class="minigame-needle" id="mg-needle" style="left:0%"></div>
          </div>
          <div class="minigame-result" id="mg-result">&nbsp;</div>
          <button class="btn btn-primary" id="mg-btn">${i18n.t(btnKey)}</button>
        </div>
      </div>
    `;

    const needle = this.container.querySelector('#mg-needle') as HTMLElement;
    const resultEl = this.container.querySelector('#mg-result') as HTMLElement;
    const btn = this.container.querySelector('#mg-btn') as HTMLButtonElement;

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(this.rafId);
      window.removeEventListener('keydown', onKey);
      btn.disabled = true;

      let quality = 0.55;
      let msg = i18n.t('burnt');
      if (pos >= sweetStart && pos <= sweetEnd) {
        quality = 1.0;
        msg = i18n.t('perfect');
        hitSfx();
      } else if (pos >= sweetStart - 0.14 && pos <= sweetEnd + 0.14) {
        quality = 0.82;
        msg = i18n.t('good');
        audio.playSizzle(0.3);
      } else {
        audio.playSizzle(0.4);
      }
      resultEl.textContent = msg;

      setTimeout(() => {
        this.close();
        onComplete(quality);
      }, 420);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
        e.preventDefault();
        finish();
      }
    };
    btn.addEventListener('click', finish);
    window.addEventListener('keydown', onKey);

    const step = (now: number) => {
      if (!this.active || done) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      pos += dir * dt * speed;
      if (pos >= 1) {
        pos = 1;
        dir = -1;
      } else if (pos <= 0) {
        pos = 0;
        dir = 1;
      }
      needle.style.left = `${pos * 100}%`;
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private runHoldGame(
    emoji: string,
    titleKey: string,
    hintKey: string,
    btnKey: string,
    sweetStart: number,
    sweetEnd: number,
    rate: number,
    onComplete: (quality: number) => void,
  ): void {
    let level = 0;
    let holding = false;
    let done = false;
    let started = false;
    let lastTime = performance.now();

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">${emoji} ${i18n.t(titleKey)}</div>
          <p style="text-align:center;font-size:14px;color:#f4dcae">${i18n.t(hintKey)}</p>
          <div class="minigame-bar">
            <div class="minigame-sweet" style="left:${sweetStart * 100}%;width:${(sweetEnd - sweetStart) * 100}%"></div>
            <div class="minigame-fill" id="mg-fill" style="width:0%"></div>
          </div>
          <div class="minigame-result" id="mg-result">&nbsp;</div>
          <button class="btn btn-primary" id="mg-btn">${i18n.t(btnKey)}</button>
        </div>
      </div>
    `;

    const fill = this.container.querySelector('#mg-fill') as HTMLElement;
    const resultEl = this.container.querySelector('#mg-result') as HTMLElement;
    const btn = this.container.querySelector('#mg-btn') as HTMLButtonElement;

    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(this.rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      btn.disabled = true;

      let quality = 0.55;
      let msg = i18n.t('burnt');
      if (level >= sweetStart && level <= sweetEnd) {
        quality = 1.0;
        msg = i18n.t('perfect');
      } else if (level >= sweetStart - 0.14 && level <= sweetEnd + 0.14) {
        quality = 0.82;
        msg = i18n.t('good');
      }
      audio.playUtensil();
      resultEl.textContent = msg;

      setTimeout(() => {
        this.close();
        onComplete(quality);
      }, 420);
    };

    const startHold = () => {
      if (done) return;
      started = true;
      holding = true;
      audio.playSizzle(0.32);
    };
    const endHold = () => {
      if (!started || done) return;
      holding = false;
      finish();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        if (!holding) startHold();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        endHold();
      }
    };

    btn.addEventListener('pointerdown', startHold);
    btn.addEventListener('pointerup', endHold);
    btn.addEventListener('pointercancel', endHold);
    btn.addEventListener('pointerleave', () => {
      if (holding) endHold();
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const step = (now: number) => {
      if (!this.active || done) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (holding) {
        level = Math.min(1, level + dt * rate);
        fill.style.width = `${level * 100}%`;
        if (level >= 1) {
          finish();
          return;
        }
      }
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private runStirGame(
    emoji: string,
    titleKey: string,
    hintKey: string,
    btnKey: string,
    tapsNeeded: number,
    onComplete: (quality: number) => void,
  ): void {
    let count = 0;
    let done = false;

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">${emoji} ${i18n.t(titleKey)}</div>
          <p style="text-align:center;font-size:14px;color:#f4dcae">${i18n.t(hintKey)}</p>
          <div class="minigame-bar">
            <div class="minigame-fill" id="mg-fill" style="width:0%"></div>
          </div>
          <div class="minigame-result" id="mg-result">0 / ${tapsNeeded}</div>
          <button class="btn btn-primary" id="mg-btn">${i18n.t(btnKey)}</button>
        </div>
      </div>
    `;

    const fill = this.container.querySelector('#mg-fill') as HTMLElement;
    const resultEl = this.container.querySelector('#mg-result') as HTMLElement;
    const btn = this.container.querySelector('#mg-btn') as HTMLButtonElement;

    const tap = () => {
      if (done) return;
      count++;
      audio.playSizzle(0.22);
      fill.style.width = `${Math.min(100, (count / tapsNeeded) * 100)}%`;
      resultEl.textContent = `${count} / ${tapsNeeded}`;
      if (count >= tapsNeeded) {
        done = true;
        btn.disabled = true;
        window.removeEventListener('keydown', onKey);
        resultEl.textContent = i18n.t('perfect');
        setTimeout(() => {
          this.close();
          onComplete(1.0);
        }, 380);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
        e.preventDefault();
        tap();
      }
    };
    btn.addEventListener('click', tap);
    window.addEventListener('keydown', onKey);
  }

  private runChurnGame(
    emoji: string,
    titleKey: string,
    hintKey: string,
    btnKey: string,
    onComplete: (quality: number) => void,
  ): void {
    let progress = 0.08;
    let done = false;
    let lastTime = performance.now();

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">${emoji} ${i18n.t(titleKey)}</div>
          <p style="text-align:center;font-size:14px;color:#f4dcae">${i18n.t(hintKey)}</p>
          <div class="minigame-bar">
            <div class="minigame-fill" id="mg-fill" style="width:8%"></div>
          </div>
          <div class="minigame-result" id="mg-result">&nbsp;</div>
          <button class="btn btn-primary" id="mg-btn">${i18n.t(btnKey)}</button>
        </div>
      </div>
    `;

    const fill = this.container.querySelector('#mg-fill') as HTMLElement;
    const resultEl = this.container.querySelector('#mg-result') as HTMLElement;
    const btn = this.container.querySelector('#mg-btn') as HTMLButtonElement;

    const churn = () => {
      if (done) return;
      progress = Math.min(1, progress + 0.19);
      audio.playUtensil();
      fill.style.width = `${progress * 100}%`;
      if (progress >= 1) {
        done = true;
        cancelAnimationFrame(this.rafId);
        window.removeEventListener('keydown', onKey);
        btn.disabled = true;
        resultEl.textContent = i18n.t('perfect');
        setTimeout(() => {
          this.close();
          onComplete(1.0);
        }, 380);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        churn();
      }
    };
    btn.addEventListener('click', churn);
    window.addEventListener('keydown', onKey);

    const step = (now: number) => {
      if (!this.active || done) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      progress = Math.max(0.05, progress - dt * 0.18);
      fill.style.width = `${progress * 100}%`;
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  close(): void {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.container.innerHTML = '';
  }
}
