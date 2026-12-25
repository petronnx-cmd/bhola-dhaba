import { gameState, type DishId, type GraphicsQuality } from '../core/GameState';
import { i18n, type Language } from '../core/I18n';
import { audio } from '../core/AudioManager';
import { input } from '../core/InputManager';
import { getDishIcon, type DhabaEvent } from '../scenes/dhaba/DhabaEconomy';
import type { ActivePrompt, ScreenBadge } from '../scenes/dhaba/DhabaScene';
import type { DriveControls, HighwayHudState } from '../scenes/highway/HighwayScene';
import { MiniGameUI } from './MiniGameUI';
import { ShopUI } from './ShopUI';
import { TutorialUI } from './TutorialUI';

export interface UICallbacks {
  onStartDhaba: () => void;
  onStartDriver: () => void;
  onPauseToggle: (paused: boolean) => void;
  onReturnMenu: () => void;
  onQualityChange: (q: GraphicsQuality) => void;
  onResetSave: () => void;
  onActionClick: () => void;
  onShopChanged: () => void;
  onDriverHorn: () => void;
  onDriverTouch: (patch: Partial<DriveControls>) => void;
  getHeldDish: () => DishId | null;
  getActiveEvent: () => DhabaEvent;
}

export class UIManager {
  private root: HTMLElement;
  private menuEl: HTMLElement;
  private hudEl: HTMLElement;
  private badgesEl: HTMLElement;
  private toastEl: HTMLElement;
  private promptEl: HTMLElement;
  private modalEl: HTMLElement;
  private pickerEl: HTMLElement;
  private mobileEl: HTMLElement;
  readonly miniGame: MiniGameUI;
  readonly shop: ShopUI;
  readonly tutorial: TutorialUI;

  private mode: 'menu' | 'dhaba' | 'driver' | 'paused' = 'menu';
  private showSettings = false;
  private currentPrompt: ActivePrompt | null = null;
  private badgePool = new Map<number, HTMLElement>();
  private driverHud: HighwayHudState | null = null;

  constructor(root: HTMLElement, private cb: UICallbacks) {
    this.root = root;
    this.menuEl = document.createElement('div');
    this.hudEl = document.createElement('div');
    this.badgesEl = document.createElement('div');
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast-container';
    this.promptEl = document.createElement('div');
    this.modalEl = document.createElement('div');
    this.pickerEl = document.createElement('div');
    this.mobileEl = document.createElement('div');
    this.mobileEl.className = 'mobile-controls';

    this.root.append(
      this.badgesEl,
      this.hudEl,
      this.toastEl,
      this.promptEl,
      this.mobileEl,
      this.menuEl,
      this.pickerEl,
      this.modalEl,
    );
    this.miniGame = new MiniGameUI(this.root);
    this.shop = new ShopUI(
      this.root,
      () => {
        this.cb.onShopChanged();
        this.updateHud();
      },
      (msg, tone) => this.showToast(msg, tone),
    );
    this.tutorial = new TutorialUI(this.root);

    this.buildMobileControls();
    this.render();
  }

  private buildMobileControls(): void {
    this.mobileEl.innerHTML = '';
    if (this.mode === 'driver') {
      this.mobileEl.innerHTML = `
        <div style="display:flex;gap:10px;pointer-events:auto">
          <button class="mobile-action-btn" id="drv-left" style="width:68px;height:68px;font-size:22px">◀</button>
          <button class="mobile-action-btn" id="drv-right" style="width:68px;height:68px;font-size:22px">▶</button>
        </div>
        <div style="display:flex;gap:10px;align-items:flex-end;pointer-events:auto">
          <button class="mobile-action-btn" id="drv-horn" style="width:58px;height:58px;font-size:12px;background:#0e5a5c;color:#fff">📯</button>
          <button class="mobile-action-btn" id="drv-brake" style="width:66px;height:66px;font-size:12px;background:#b83823;color:#fff">${i18n.t('brake')}</button>
          <button class="mobile-action-btn" id="drv-gas" style="width:80px;height:80px;font-size:14px">${i18n.t('gas')}</button>
        </div>
      `;
      const bindHold = (id: string, key: keyof DriveControls) => {
        const el = this.mobileEl.querySelector(`#${id}`);
        if (!el) return;
        const set = (v: boolean) => this.cb.onDriverTouch({ [key]: v });
        el.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          audio.unlock();
          set(true);
        });
        el.addEventListener('pointerup', () => set(false));
        el.addEventListener('pointercancel', () => set(false));
        el.addEventListener('pointerleave', () => set(false));
      };
      bindHold('drv-left', 'left');
      bindHold('drv-right', 'right');
      bindHold('drv-brake', 'brake');
      bindHold('drv-gas', 'throttle');
      this.mobileEl.querySelector('#drv-horn')?.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.cb.onDriverHorn();
      });
      return;
    }

    this.mobileEl.innerHTML = `
      <div class="joystick-base" id="joy-base">
        <div class="joystick-knob" id="joy-knob"></div>
      </div>
      <button class="mobile-action-btn" id="mob-act">TAP</button>
    `;
    const base = this.mobileEl.querySelector('#joy-base') as HTMLElement;
    const knob = this.mobileEl.querySelector('#joy-knob') as HTMLElement;
    const actBtn = this.mobileEl.querySelector('#mob-act') as HTMLButtonElement;

    let activeId: number | null = null;
    const radius = 38;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > radius) {
        dx = (dx / d) * radius;
        dy = (dy / d) * radius;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      input.setTouchMove(dx / radius, dy / radius);
    };

    base.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      activeId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      e.stopPropagation();
      updateStick(e.clientX, e.clientY);
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      input.setTouchMove(0, 0);
    };
    base.addEventListener('pointerup', endStick);
    base.addEventListener('pointercancel', endStick);

    actBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audio.unlock();
      this.cb.onActionClick();
    });
  }

  setMode(mode: 'menu' | 'dhaba' | 'driver' | 'paused'): void {
    this.mode = mode;
    if (mode !== 'dhaba') {
      this.updateBadges([]);
    }
    if (mode === 'menu' || mode === 'paused') {
      this.setPrompt(null);
    }
    this.buildMobileControls();
    this.render();
  }

  setPrompt(prompt: ActivePrompt | null): void {
    this.currentPrompt = prompt;
    if (!prompt || (this.mode !== 'dhaba' && this.mode !== 'driver')) {
      this.promptEl.innerHTML = '';
      return;
    }
    this.promptEl.innerHTML = `
      <button class="action-prompt" id="ctx-prompt-btn">
        <span class="key-cap">E</span>
        <span>${prompt.label}</span>
      </button>
    `;
    const btn = this.promptEl.querySelector('#ctx-prompt-btn');
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      this.cb.onActionClick();
    });
  }

  openStationPicker(dishes: DishId[], onPick: (dish: DishId) => void, onCancel?: () => void): void {
    const stock = gameState.data.dhaba.stock;
    this.pickerEl.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">👨‍🍳 Menu</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${dishes
              .map(
                (dish) => `
                <button class="btn btn-secondary" data-pick="${dish}">
                  ${getDishIcon(dish)} ${i18n.t(dish)} (${stock[dish]})
                </button>`,
              )
              .join('')}
          </div>
          <button class="btn btn-ghost" id="btn-pick-cancel">${i18n.t('close')}</button>
        </div>
      </div>
    `;
    this.pickerEl.querySelectorAll('[data-pick]').forEach((el) => {
      el.addEventListener('click', () => {
        const d = (el as HTMLElement).dataset.pick as DishId;
        this.pickerEl.innerHTML = '';
        onPick(d);
      });
    });
    this.pickerEl.querySelector('#btn-pick-cancel')?.addEventListener('click', () => {
      this.pickerEl.innerHTML = '';
      onCancel?.();
    });
  }

  showFamilyCall(message: string): void {
    audio.playOrderBell();
    this.modalEl.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">📞 ${i18n.t('familyCall')}</div>
          <p style="text-align:center;font-size:15px;line-height:1.5;color:#fff0cf">"${message}"</p>
          <button class="btn btn-primary" id="btn-family-ok">${i18n.t('familyReply')}</button>
        </div>
      </div>
    `;
    this.modalEl.querySelector('#btn-family-ok')?.addEventListener('click', () => {
      this.modalEl.innerHTML = '';
    });
  }

  updateDriverHud(state: HighwayHudState): void {
    this.driverHud = state;
    if (this.mode === 'driver') {
      this.updateHud();
      if (state.stopPrompt) {
        this.setPrompt(state.stopPrompt);
      } else if (this.currentPrompt) {
        this.setPrompt(null);
      }
    }
  }

  updateHud(): void {
    if (this.mode === 'menu') {
      this.hudEl.innerHTML = '';
      return;
    }

    if (this.mode === 'driver') {
      const drv = gameState.data.driver;
      const st = this.driverHud;
      const pct = st ? Math.min(100, Math.round((st.distanceM / Math.max(1, st.goalM)) * 100)) : 0;
      const canBuyOwned = drv.truckTier === 'rented' && drv.money >= 2500;
      const canBuyFleet = drv.truckTier === 'owned' && drv.money >= 6000;

      this.hudEl.innerHTML = `
        <div class="hud-top">
          <div class="hud-stats">
            <div class="hud-pill money">₹${drv.money}</div>
            <div class="hud-pill">🚚 ${st?.speedKmh ?? 0} km/h</div>
            <div class="hud-pill">📦 ${st?.cargoName ?? ''} (${pct}%)</div>
            <div class="hud-pill">⛽ ${Math.round(drv.fuel * 100)}%</div>
            <div class="hud-pill">🍛 ${Math.round(drv.hunger * 100)}%</div>
            <div class="hud-pill">🔧 ${Math.round(drv.truckHealth * 100)}%</div>
            <div class="hud-pill">🏠 Lv.${drv.homeLevel}</div>
          </div>
          <div class="hud-right">
            ${canBuyOwned ? `<button class="btn btn-primary" style="padding:8px 12px;font-size:12px" id="btn-upg-truck">${i18n.t('upgradeTruck')}</button>` : ''}
            ${canBuyFleet ? `<button class="btn btn-primary" style="padding:8px 12px;font-size:12px" id="btn-upg-fleet">${i18n.t('upgradeFleet')}</button>` : ''}
            <button class="hud-icon-btn" id="btn-settings" title="${i18n.t('settings')}">⚙️</button>
            <button class="hud-icon-btn" id="btn-pause" title="${i18n.t('paused')}">⏸</button>
          </div>
        </div>
        <div class="controls-hint">${i18n.t('driverHudHint')}</div>
      `;

      this.hudEl.querySelector('#btn-upg-truck')?.addEventListener('click', () => {
        drv.money -= 2500;
        drv.truckTier = 'owned';
        drv.homeLevel = Math.max(drv.homeLevel, 2);
        gameState.save();
        audio.playFanfare();
        this.showToast(i18n.t('tierOwned'), 'green');
        this.updateHud();
      });
      this.hudEl.querySelector('#btn-upg-fleet')?.addEventListener('click', () => {
        drv.money -= 6000;
        drv.truckTier = 'fleet';
        drv.homeLevel = 4;
        gameState.save();
        audio.playFanfare();
        this.showToast(i18n.t('tierFleet'), 'green');
        this.updateHud();
      });
      this.hudEl.querySelector('#btn-settings')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showSettings = true;
        this.renderModal();
      });
      this.hudEl.querySelector('#btn-pause')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb.onPauseToggle(true);
      });
      return;
    }

    const d = gameState.data.dhaba;
    const held = this.cb.getHeldDish();
    const heldLabel = held ? `${getDishIcon(held)} ${i18n.t(held)}` : i18n.t('emptyHands');
    const ev = this.cb.getActiveEvent();
    const evBadge =
      ev === 'rain' ? '🌧️ Rain' : ev === 'festival' ? '🪔 Festival x2' : ev === 'night_rush' ? '🌙 Rush' : '';

    this.hudEl.innerHTML = `
      <div class="hud-top">
        <div class="hud-stats">
          <div class="hud-pill money">₹${d.money}</div>
          <div class="hud-pill">🍽️ ${d.servedCount}</div>
          <div class="hud-pill">⭐ ${d.reputation.toFixed(1)}</div>
          <div class="hud-pill holding">${heldLabel}</div>
          ${evBadge ? `<div class="hud-pill">${evBadge}</div>` : ''}
        </div>
        <div class="hud-right">
          <button class="hud-icon-btn" id="btn-shop" title="${i18n.t('shop')}">🏪</button>
          <button class="hud-icon-btn" id="btn-settings" title="${i18n.t('settings')}">⚙️</button>
          <button class="hud-icon-btn" id="btn-pause" title="${i18n.t('paused')}">⏸</button>
        </div>
      </div>
      <div class="controls-hint">${i18n.t('controlsHint')}</div>
    `;

    this.hudEl.querySelector('#btn-shop')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.shop.open();
    });
    this.hudEl.querySelector('#btn-settings')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.showSettings = true;
      this.renderModal();
    });
    this.hudEl.querySelector('#btn-pause')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onPauseToggle(this.mode !== 'paused');
    });
  }

  updateBadges(badges: ScreenBadge[]): void {
    const seen = new Set<number>();
    for (const b of badges) {
      seen.add(b.id);
      let el = this.badgePool.get(b.id);
      if (!el) {
        el = document.createElement('div');
        this.badgesEl.appendChild(el);
        this.badgePool.set(b.id, el);
      }
      if (!b.visible) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
      el.className = `world-badge ${b.kind}`;
      el.style.left = `${b.x}px`;
      el.style.top = `${b.y}px`;

      const barColor = b.patience > 0.5 ? '#6ee69d' : b.patience > 0.25 ? '#ffc857' : '#ff6b52';
      const showBar = b.kind === 'order' || b.kind === 'waiting';
      el.innerHTML = `
        <div>${b.text}</div>
        ${showBar ? `<div class="patience-bar"><div class="patience-fill" style="width:${Math.round(b.patience * 100)}%;background:${barColor}"></div></div>` : ''}
      `;
    }

    for (const [id, el] of this.badgePool.entries()) {
      if (!seen.has(id)) {
        el.remove();
        this.badgePool.delete(id);
      }
    }
  }

  showToast(message: string, tone: 'gold' | 'green' | 'warn' = 'gold'): void {
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.textContent = message;
    this.toastEl.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2200);
  }

  private renderMenu(): void {
    if (this.mode !== 'menu') {
      this.menuEl.innerHTML = '';
      return;
    }
    const lang = gameState.data.settings.language;
    this.menuEl.innerHTML = `
      <div class="menu-overlay">
        <div class="menu-brand">
          <div class="menu-badge">${i18n.t('subtitle')}</div>
          <h1 class="menu-title">${i18n.t('title')}</h1>
        </div>
        <div class="menu-actions">
          <button class="btn btn-primary" id="btn-play-dhaba">🔥 ${i18n.t('playDhaba')}</button>
          <button class="btn btn-secondary" id="btn-play-driver">🚚 ${i18n.t('playDriver')}</button>
          <div class="menu-row">
            <button class="btn btn-ghost" id="btn-lang-toggle">${lang === 'en' ? 'EN / Hinglish' : 'Hinglish / EN'}</button>
            <button class="btn btn-ghost" id="btn-menu-settings">⚙️ ${i18n.t('settings')}</button>
          </div>
        </div>
      </div>
    `;

    this.menuEl.querySelector('#btn-play-dhaba')?.addEventListener('click', () => {
      audio.unlock();
      audio.playOrderBell();
      this.cb.onStartDhaba();
    });
    this.menuEl.querySelector('#btn-play-driver')?.addEventListener('click', () => {
      audio.unlock();
      audio.playTruckHorn();
      this.cb.onStartDriver();
    });
    this.menuEl.querySelector('#btn-lang-toggle')?.addEventListener('click', () => {
      const next: Language = gameState.data.settings.language === 'en' ? 'hinglish' : 'en';
      gameState.data.settings.language = next;
      i18n.setLanguage(next);
      gameState.save();
      this.render();
    });
    this.menuEl.querySelector('#btn-menu-settings')?.addEventListener('click', () => {
      this.showSettings = true;
      this.renderModal();
    });
  }

  private renderModal(): void {
    if (this.showSettings) {
      const s = gameState.data.settings;
      this.modalEl.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-title">${i18n.t('settings')}</div>
            <div class="setting-row">
              <span>${i18n.t('language')}</span>
              <div class="seg-group">
                <button class="seg-btn ${s.language === 'en' ? 'active' : ''}" id="lang-en">English</button>
                <button class="seg-btn ${s.language === 'hinglish' ? 'active' : ''}" id="lang-hi">Hinglish</button>
              </div>
            </div>
            <div class="setting-row">
              <span>${i18n.t('graphics')}</span>
              <div class="seg-group">
                <button class="seg-btn ${s.graphics === 'high' ? 'active' : ''}" id="gfx-high">${i18n.t('high')}</button>
                <button class="seg-btn ${s.graphics === 'low' ? 'active' : ''}" id="gfx-low">${i18n.t('low')}</button>
              </div>
            </div>
            <div class="setting-row">
              <span>${i18n.t('musicVol')}</span>
              <input type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" id="vol-music" />
            </div>
            <div class="setting-row">
              <span>${i18n.t('sfxVol')}</span>
              <input type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" id="vol-sfx" />
            </div>
            <button class="btn btn-secondary" id="btn-reset">${i18n.t('resetSave')}</button>
            <button class="btn btn-primary" id="btn-close-settings">OK</button>
          </div>
        </div>
      `;

      this.modalEl.querySelector('#lang-en')?.addEventListener('click', () => {
        s.language = 'en';
        i18n.setLanguage('en');
        gameState.save();
        this.render();
      });
      this.modalEl.querySelector('#lang-hi')?.addEventListener('click', () => {
        s.language = 'hinglish';
        i18n.setLanguage('hinglish');
        gameState.save();
        this.render();
      });
      this.modalEl.querySelector('#gfx-high')?.addEventListener('click', () => {
        s.graphics = 'high';
        gameState.save();
        this.cb.onQualityChange('high');
        this.renderModal();
      });
      this.modalEl.querySelector('#gfx-low')?.addEventListener('click', () => {
        s.graphics = 'low';
        gameState.save();
        this.cb.onQualityChange('low');
        this.renderModal();
      });
      this.modalEl.querySelector('#vol-music')?.addEventListener('input', (e) => {
        s.musicVolume = Number((e.target as HTMLInputElement).value);
        audio.applyVolumes();
        gameState.markDirty();
      });
      this.modalEl.querySelector('#vol-sfx')?.addEventListener('input', (e) => {
        s.sfxVolume = Number((e.target as HTMLInputElement).value);
        audio.applyVolumes();
        gameState.markDirty();
      });
      this.modalEl.querySelector('#btn-reset')?.addEventListener('click', () => {
        this.cb.onResetSave();
        this.showSettings = false;
        this.render();
      });
      this.modalEl.querySelector('#btn-close-settings')?.addEventListener('click', () => {
        this.showSettings = false;
        this.renderModal();
      });
      return;
    }

    if (this.mode === 'paused') {
      this.modalEl.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-title">${i18n.t('paused')}</div>
            <button class="btn btn-primary" id="btn-resume">${i18n.t('resume')}</button>
            <button class="btn btn-secondary" id="btn-pause-settings">⚙️ ${i18n.t('settings')}</button>
            <button class="btn btn-ghost" id="btn-main-menu">${i18n.t('mainMenu')}</button>
          </div>
        </div>
      `;
      this.modalEl.querySelector('#btn-resume')?.addEventListener('click', () => {
        this.cb.onPauseToggle(false);
      });
      this.modalEl.querySelector('#btn-pause-settings')?.addEventListener('click', () => {
        this.showSettings = true;
        this.renderModal();
      });
      this.modalEl.querySelector('#btn-main-menu')?.addEventListener('click', () => {
        this.cb.onReturnMenu();
      });
      return;
    }

    this.modalEl.innerHTML = '';
  }

  render(): void {
    this.mobileEl.classList.toggle('visible', this.mode === 'dhaba' || this.mode === 'driver');
    this.renderMenu();
    this.updateHud();
    this.renderModal();
    if ((this.mode === 'dhaba' || this.mode === 'driver') && this.currentPrompt) {
      this.setPrompt(this.currentPrompt);
    }
  }
}
