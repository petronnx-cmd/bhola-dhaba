import type { Language } from './I18n';

export type GraphicsQuality = 'high' | 'low';
export type GameRole = 'dhaba' | 'driver';
export type DishId = 'roti' | 'dal' | 'paneer' | 'chai' | 'lassi';
export type TruckTier = 'rented' | 'owned' | 'fleet';

export interface DhabaUpgrades {
  charpai: number; // 0..2
  lights: number; // 0..2
  tandoor: number; // 0..2
  parking: number; // 0..2
  menu: number; // 0..2 (0: roti+chai, 1: +dal+lassi, 2: +paneer)
}

export interface DhabaSaveData {
  money: number;
  servedCount: number;
  reputation: number; // 1.0 - 5.0
  day: number;
  cleanStreak: number;
  helperHired: boolean;
  stock: Record<DishId, number>;
  prices: Record<DishId, number>;
  upgrades: DhabaUpgrades;
  tutorialDone: boolean;
}

export interface DriverSaveData {
  money: number;
  fuel: number; // 0..1
  hunger: number; // 0..1
  sleep: number; // 0..1
  truckHealth: number; // 0..1
  dhabaVisits: number;
  deliveries: number;
  truckTier: TruckTier;
  homeLevel: number; // 1..4
  savingsGoal: number;
  punctured: boolean;
  tutorialDone: boolean;
}

export interface SettingsData {
  language: Language;
  graphics: GraphicsQuality;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export interface SaveSchema {
  version: number;
  lastRole: GameRole;
  dhaba: DhabaSaveData;
  driver: DriverSaveData;
  settings: SettingsData;
}

const SAVE_KEY = 'bhola_dhaba_save_v2';

function detectDefaultGraphics(): GraphicsQuality {
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 768;
  return isTouch && narrow ? 'low' : 'high';
}

export const DISH_BASE_PRICE: Record<DishId, number> = {
  roti: 20,
  chai: 15,
  dal: 65,
  lassi: 40,
  paneer: 110,
};

export function createDefaultSave(): SaveSchema {
  return {
    version: 2,
    lastRole: 'dhaba',
    dhaba: {
      money: 320,
      servedCount: 0,
      reputation: 3.6,
      day: 1,
      cleanStreak: 0,
      helperHired: false,
      stock: {
        roti: 18,
        chai: 18,
        dal: 10,
        lassi: 10,
        paneer: 8,
      },
      prices: { ...DISH_BASE_PRICE },
      upgrades: {
        charpai: 0,
        lights: 0,
        tandoor: 0,
        parking: 0,
        menu: 1, // start with roti, chai, dal, lassi accessible or unlockable
      },
      tutorialDone: false,
    },
    driver: {
      money: 1200,
      fuel: 0.88,
      hunger: 0.82,
      sleep: 0.88,
      truckHealth: 0.92,
      dhabaVisits: 0,
      deliveries: 0,
      truckTier: 'rented',
      homeLevel: 1,
      savingsGoal: 2500,
      punctured: false,
      tutorialDone: false,
    },
    settings: {
      language: 'en',
      graphics: detectDefaultGraphics(),
      musicVolume: 0.35,
      sfxVolume: 0.75,
    },
  };
}

export function getUnlockedDishes(menuLevel: number): DishId[] {
  if (menuLevel <= 0) return ['roti', 'chai'];
  if (menuLevel === 1) return ['roti', 'chai', 'dal', 'lassi'];
  return ['roti', 'chai', 'dal', 'lassi', 'paneer'];
}

export class GameStateManager {
  data: SaveSchema;
  private autosaveTimer = 0;
  private dirty = false;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveSchema {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveSchema>;
      const def = createDefaultSave();
      return {
        version: 2,
        lastRole: parsed.lastRole === 'driver' ? 'driver' : 'dhaba',
        dhaba: {
          ...def.dhaba,
          ...(parsed.dhaba ?? {}),
          stock: { ...def.dhaba.stock, ...(parsed.dhaba?.stock ?? {}) },
          prices: { ...def.dhaba.prices, ...(parsed.dhaba?.prices ?? {}) },
          upgrades: { ...def.dhaba.upgrades, ...(parsed.dhaba?.upgrades ?? {}) },
        },
        driver: { ...def.driver, ...(parsed.driver ?? {}) },
        settings: { ...def.settings, ...(parsed.settings ?? {}) },
      };
    } catch {
      return createDefaultSave();
    }
  }

  markDirty(): void {
    this.dirty = true;
  }

  save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      this.dirty = false;
    } catch {
      // Storage unavailable
    }
  }

  tick(dt: number): void {
    this.autosaveTimer += dt;
    if (this.dirty && this.autosaveTimer >= 2.5) {
      this.autosaveTimer = 0;
      this.save();
    }
  }

  reset(): void {
    const keepSettings = { ...this.data.settings };
    this.data = createDefaultSave();
    this.data.settings = keepSettings;
    this.save();
  }
}

export const gameState = new GameStateManager();
