import { i18n } from '../core/I18n';
import type { GameRole } from '../core/GameState';

const DHABA_STEPS_EN = [
  '1/3: Walk to a seated customer and press E (or tap) to take their order.',
  '2/3: Cook Roti / Dal / Paneer at the Tandoor (left) or Chai / Lassi at the Stall (right).',
  '3/3: Serve hot food for tips, clean dirty tables, and open the Shop (M) to upgrade!',
];

const DHABA_STEPS_HI = [
  '1/3: Baithe grahak ke paas jao aur E / tap karke order lo.',
  '2/3: Tandoor (left) pe Roti/Dal/Paneer ya Stall (right) pe Chai/Lassi banao.',
  '3/3: Garam khana paroso, table saaf karo, aur Dukaan (M) se dhaba upgrade karo!',
];

const DRIVER_STEPS_EN = [
  '1/3: Use W/S (or Gas/Brake) to drive and A/D (or arrows) to steer NH-44.',
  '2/3: Press H for your air horn and avoid traffic to protect truck health.',
  '3/3: Stop at Bhola Dhaba (E) to eat and boost its reputation in Owner Mode!',
];

const DRIVER_STEPS_HI = [
  '1/3: W/S (ya Gas/Brake) se chalao aur A/D se gaadi mode.',
  '2/3: H se Air Horn bajao aur traffic se bacho taaki puncture na ho.',
  '3/3: Bhola Dhaba pe ruk kar (E) khao — Dhaba Owner mode ka naam badhega!',
];

export class TutorialUI {
  private container: HTMLElement;

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    parent.appendChild(this.container);
  }

  show(role: GameRole, onDone: () => void): void {
    const isHi = i18n.getLanguage() === 'hinglish';
    const steps =
      role === 'dhaba'
        ? isHi
          ? DHABA_STEPS_HI
          : DHABA_STEPS_EN
        : isHi
          ? DRIVER_STEPS_HI
          : DRIVER_STEPS_EN;
    let idx = 0;

    const render = () => {
      this.container.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="modal-title">${role === 'dhaba' ? '🔥' : '🚚'} ${i18n.t('tutorial')}</div>
            <p style="font-size:15px;line-height:1.5;text-align:center;color:#fff0cf">${steps[idx]}</p>
            <div style="display:flex;gap:10px">
              <button class="btn btn-ghost" style="flex:1" id="tut-skip">${i18n.t('skip')}</button>
              <button class="btn btn-primary" style="flex:2" id="tut-next">
                ${idx < steps.length - 1 ? i18n.t('next') : i18n.t('gotIt')}
              </button>
            </div>
          </div>
        </div>
      `;
      this.container.querySelector('#tut-skip')?.addEventListener('click', () => {
        this.close();
        onDone();
      });
      this.container.querySelector('#tut-next')?.addEventListener('click', () => {
        if (idx < steps.length - 1) {
          idx++;
          render();
        } else {
          this.close();
          onDone();
        }
      });
    };
    render();
  }

  close(): void {
    this.container.innerHTML = '';
  }
}
