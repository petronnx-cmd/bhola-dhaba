import { gameState, getUnlockedDishes, type DishId } from '../core/GameState';
import { i18n } from '../core/I18n';
import { audio } from '../core/AudioManager';
import {
  DHABA_UPGRADES,
  HELPER_COST,
  RESTOCK_BUNDLE,
  getDishIcon,
} from '../scenes/dhaba/DhabaEconomy';

export class ShopUI {
  private container: HTMLElement;
  private tab: 'upgrades' | 'stock' | 'staff' = 'upgrades';

  constructor(
    parent: HTMLElement,
    private onChanged: () => void,
    private onToast: (msg: string, tone?: 'gold' | 'green' | 'warn') => void,
  ) {
    this.container = document.createElement('div');
    parent.appendChild(this.container);
  }

  open(): void {
    this.render();
  }

  close(): void {
    this.container.innerHTML = '';
  }

  private render(): void {
    const d = gameState.data.dhaba;
    const unlocked = getUnlockedDishes(d.upgrades.menu);

    let bodyHtml = '';
    if (this.tab === 'upgrades') {
      bodyHtml = DHABA_UPGRADES.map((u) => {
        const lvl = d.upgrades[u.key];
        const maxed = lvl >= 2;
        const cost = maxed ? 0 : u.costs[lvl];
        const canBuy = !maxed && d.money >= cost;
        return `
          <div class="setting-row">
            <div>
              <div>${i18n.t(u.labelKey)} <span style="color:#ffd866">(${lvl}/2)</span></div>
            </div>
            <button class="seg-btn ${canBuy ? 'active' : ''}" data-upg="${u.key}" ${!canBuy ? 'disabled' : ''}>
              ${maxed ? i18n.t('maxed') : `₹${cost}`}
            </button>
          </div>
        `;
      }).join('');
    } else if (this.tab === 'stock') {
      bodyHtml = unlocked
        .map((dish: DishId) => {
          const b = RESTOCK_BUNDLE[dish];
          const canBuy = d.money >= b.cost;
          return `
            <div class="setting-row">
              <div>${getDishIcon(dish)} ${i18n.t(dish)} <span style="color:#9fe8b5">(${d.stock[dish]})</span></div>
              <button class="seg-btn ${canBuy ? 'active' : ''}" data-stock="${dish}" ${!canBuy ? 'disabled' : ''}>
                +${b.qty} (₹${b.cost})
              </button>
            </div>
          `;
        })
        .join('');
    } else {
      const canHire = !d.helperHired && d.money >= HELPER_COST;
      bodyHtml = `
        <div class="setting-row" style="flex-direction:column;align-items:stretch;gap:8px">
          <div style="font-size:16px;font-weight:700">🧑‍🍳 ${i18n.t('helperName')}</div>
          <div style="font-size:13px;color:#ead4b0">${i18n.t('helperDesc')}</div>
          <button class="btn ${d.helperHired ? 'btn-secondary' : 'btn-primary'}" id="btn-hire-helper" ${!canHire ? 'disabled' : ''}>
            ${d.helperHired ? i18n.t('hired') : `${i18n.t('hire')} (₹${HELPER_COST})`}
          </button>
        </div>
      `;
    }

    this.container.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">🏪 ${i18n.t('shop')} — ₹${d.money}</div>
          <div class="seg-group" style="justify-content:center">
            <button class="seg-btn ${this.tab === 'upgrades' ? 'active' : ''}" data-tab="upgrades">${i18n.t('upgrades')}</button>
            <button class="seg-btn ${this.tab === 'stock' ? 'active' : ''}" data-tab="stock">${i18n.t('ingredients')}</button>
            <button class="seg-btn ${this.tab === 'staff' ? 'active' : ''}" data-tab="staff">${i18n.t('staff')}</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;max-height:260px;overflow-y:auto">
            ${bodyHtml}
          </div>
          <button class="btn btn-ghost" id="btn-close-shop">${i18n.t('close')}</button>
        </div>
      </div>
    `;

    this.container.querySelectorAll('[data-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        this.tab = (el as HTMLElement).dataset.tab as 'upgrades' | 'stock' | 'staff';
        this.render();
      });
    });

    this.container.querySelectorAll('[data-upg]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = (el as HTMLElement).dataset.upg as keyof typeof d.upgrades;
        const def = DHABA_UPGRADES.find((x) => x.key === key);
        if (!def) return;
        const lvl = d.upgrades[key];
        if (lvl >= 2) return;
        const cost = def.costs[lvl];
        if (d.money < cost) return;
        d.money -= cost;
        d.upgrades[key] = lvl + 1;
        gameState.save();
        audio.playFanfare();
        this.onToast(i18n.t('boughtToast', { item: i18n.t(def.labelKey) }), 'green');
        this.onChanged();
        this.render();
      });
    });

    this.container.querySelectorAll('[data-stock]').forEach((el) => {
      el.addEventListener('click', () => {
        const dish = (el as HTMLElement).dataset.stock as DishId;
        const b = RESTOCK_BUNDLE[dish];
        if (d.money < b.cost) return;
        d.money -= b.cost;
        d.stock[dish] += b.qty;
        gameState.save();
        audio.playCoin();
        this.onToast(i18n.t('boughtToast', { item: i18n.t(dish) }), 'green');
        this.onChanged();
        this.render();
      });
    });

    this.container.querySelector('#btn-hire-helper')?.addEventListener('click', () => {
      if (d.helperHired || d.money < HELPER_COST) return;
      d.money -= HELPER_COST;
      d.helperHired = true;
      gameState.save();
      audio.playFanfare();
      this.onToast(i18n.t('boughtToast', { item: i18n.t('helperName') }), 'green');
      this.onChanged();
      this.render();
    });

    this.container.querySelector('#btn-close-shop')?.addEventListener('click', () => {
      this.close();
    });
  }
}
