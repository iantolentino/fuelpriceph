import type { TransportMode } from '../types/fuel.js';

const WEEKS_PER_MONTH = 4.33;

const money = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPhp(amount: number): string {
  return `₱${money(amount)}`;
}

export interface BudgetInputs {
  tankLiters: number;
  weeklyKm: number;
  kmPerLiter: number;
  ridesPerWeek: number;
  fare: number;
}

/** Typical starting values. The visitor changes them to their own. */
export const BUDGET_PRESETS: Record<TransportMode, BudgetInputs> = {
  motorcycle: { tankLiters: 5.5, weeklyKm: 120, kmPerLiter: 43, ridesPerWeek: 12, fare: 35 },
  car: { tankLiters: 42, weeklyKm: 180, kmPerLiter: 11.5, ridesPerWeek: 12, fare: 35 },
  commuter: { tankLiters: 40, weeklyKm: 120, kmPerLiter: 10, ridesPerWeek: 12, fare: 35 },
};

/** Weekly and monthly spend in pesos. Commuters pay fares, drivers pay for liters. */
export function calculateBudget(mode: TransportMode, inputs: BudgetInputs, pricePerLiter: number) {
  const weekly =
    mode === 'commuter'
      ? inputs.ridesPerWeek * inputs.fare
      : (inputs.weeklyKm / inputs.kmPerLiter) * pricePerLiter;
  return { weekly, monthly: weekly * WEEKS_PER_MONTH, fullTank: inputs.tankLiters * pricePerLiter };
}
