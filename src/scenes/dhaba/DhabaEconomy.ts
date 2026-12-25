import type { DhabaUpgrades, DishId } from '../../core/GameState';

export interface UpgradeDef {
  key: keyof DhabaUpgrades;
  labelKey: string;
  costs: [number, number];
}

export const DHABA_UPGRADES: UpgradeDef[] = [
  { key: 'charpai', labelKey: 'upgCharpai', costs: [180, 360] },
  { key: 'lights', labelKey: 'upgLights', costs: [150, 320] },
  { key: 'tandoor', labelKey: 'upgTandoor', costs: [220, 450] },
  { key: 'parking', labelKey: 'upgParking', costs: [200, 400] },
  { key: 'menu', labelKey: 'upgMenu', costs: [120, 300] },
];

export const HELPER_COST = 280;

export const RESTOCK_BUNDLE: Record<DishId, { qty: number; cost: number }> = {
  roti: { qty: 10, cost: 40 },
  chai: { qty: 10, cost: 35 },
  dal: { qty: 8, cost: 80 },
  lassi: { qty: 8, cost: 60 },
  paneer: { qty: 6, cost: 110 },
};

export type DhabaEvent = 'clear' | 'night_rush' | 'rain' | 'festival';

export function getDishIcon(dish: DishId): string {
  switch (dish) {
    case 'roti':
      return '🫓';
    case 'chai':
      return '☕';
    case 'dal':
      return '🍲';
    case 'lassi':
      return '🥛';
    case 'paneer':
      return '🍛';
  }
}
