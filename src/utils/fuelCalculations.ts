import type {
  CityFuelEntry,
  FuelKind,
  IslandGroup,
  PhilippineRegionId,
  PriceDirection,
  TransportMode,
  VehicleImpactInput,
  VehicleImpactResult,
} from '../types/fuel.js';

export function formatPhp(amount: number, showSign = false): string {
  const absFormatted = Math.abs(amount).toFixed(2);
  if (!showSign) {
    return `₱${amount.toFixed(2)}`;
  }
  if (amount > 0.005) {
    return `+₱${absFormatted}`;
  }
  if (amount < -0.005) {
    return `-₱${absFormatted}`;
  }
  return `₱0.00`;
}

export function computeDirectionFromDeltas(deltas: {
  diesel: number;
  unleaded: number;
  premium: number;
}): PriceDirection {
  const avg = (deltas.diesel + deltas.unleaded + deltas.premium) / 3;
  if (avg >= 0.15) return 'up';
  if (avg <= -0.15) return 'down';
  return 'hold';
}

export function searchLuzonCities(
  entries: CityFuelEntry[],
  query: string,
  regionFilter: PhilippineRegionId | 'ALL' = 'ALL',
  islandFilter: IslandGroup | 'ALL' = 'ALL'
): CityFuelEntry[] {
  const trimmed = query.trim().toLowerCase();
  const filteredByScope = entries.filter((entry) => {
    if (islandFilter !== 'ALL' && entry.island !== islandFilter) return false;
    if (regionFilter !== 'ALL' && entry.region !== regionFilter) return false;
    return true;
  });

  if (!trimmed) {
    return filteredByScope;
  }

  return filteredByScope.filter((entry) => {
    const haystack = [
      entry.city,
      entry.province,
      entry.island,
      entry.region,
      entry.regionName,
      ...entry.aliases,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });
}

export function getDefaultPresetForMode(mode: TransportMode): {
  fuelKind: FuelKind;
  tankLiters: number;
  weeklyKm: number;
  kmPerLiter: number;
  commuterTripsPerWeek: number;
  baseFarePhp: number;
} {
  if (mode === 'car') {
    return {
      fuelKind: 'unleaded',
      tankLiters: 42,
      weeklyKm: 180,
      kmPerLiter: 11.5,
      commuterTripsPerWeek: 10,
      baseFarePhp: 15,
    };
  }
  if (mode === 'motorcycle') {
    return {
      fuelKind: 'unleaded',
      tankLiters: 5.5,
      weeklyKm: 120,
      kmPerLiter: 43,
      commuterTripsPerWeek: 10,
      baseFarePhp: 15,
    };
  }
  return {
    fuelKind: 'diesel',
    tankLiters: 40,
    weeklyKm: 120,
    kmPerLiter: 10,
    commuterTripsPerWeek: 12,
    baseFarePhp: 35,
  };
}

export function calculateVehicleImpact(input: VehicleImpactInput): VehicleImpactResult {
  const safePrice = Math.max(0, input.currentPrice);
  const safeTank = Math.max(1, input.tankLiters);
  const safeKm = Math.max(0, input.weeklyKm);
  const safeKpl = Math.max(1, input.kmPerLiter);

  if (input.mode === 'commuter') {
    const trips = Math.max(1, input.commuterTripsPerWeek);
    const fare = Math.max(13, input.baseFarePhp);
    const weeklySpend = Number((trips * fare).toFixed(2));
    // PUVs (jeepneys/buses run on diesel; tricycles/ride-hailing run on unleaded/premium).
    // A ₱1.00/L pump change typically translates to ~2.5% operating cost pressure on per-trip fares/surcharges.
    const sensitivityFactor = input.fuelKind === 'diesel' ? 0.028 : 0.022;
    const weeklyDelta = Number((weeklySpend * (input.deltaPhp * sensitivityFactor)).toFixed(2));
    const projectedWeeklySpend = Number(Math.max(0, weeklySpend + weeklyDelta).toFixed(2));
    const monthlySpend = Number((weeklySpend * 4.33).toFixed(2));

    let recommendation = 'Fares should stay about the same this week.';
    if (input.deltaPhp >= 0.5) {
      recommendation =
        input.fuelKind === 'diesel'
          ? 'Diesel is going up, so jeepney, bus and UV Express fares may rise. Set aside a little extra.'
          : 'Gas is going up, so Grab and motorcycle taxi rides may cost a bit more at rush hour.';
    } else if (input.deltaPhp <= -0.5) {
      recommendation = 'A price rollback is coming, so rides may get slightly cheaper.';
    }

    const commuterNote =
      input.fuelKind === 'diesel'
        ? 'For jeepneys, buses and UV Express.'
        : 'For tricycles, motorcycle taxis and Grab cars.';

    return {
      mode: input.mode,
      fuelKind: input.fuelKind,
      fullTankCost: fare,
      projectedFullTankCost: Number((fare + weeklyDelta / trips).toFixed(2)),
      fullTankDelta: Number((weeklyDelta / trips).toFixed(2)),
      weeklyLiters: Number((weeklySpend / Math.max(1, safePrice)).toFixed(1)),
      weeklySpend,
      projectedWeeklySpend,
      weeklyDelta,
      monthlySpend,
      recommendation,
      commuterNote,
    };
  }

  const fullTankCost = Number((safeTank * safePrice).toFixed(2));
  const projectedPrice = Math.max(0, safePrice + input.deltaPhp);
  const projectedFullTankCost = Number((safeTank * projectedPrice).toFixed(2));
  const fullTankDelta = Number((projectedFullTankCost - fullTankCost).toFixed(2));

  const weeklyLiters = Number((safeKm / safeKpl).toFixed(2));
  const weeklySpend = Number((weeklyLiters * safePrice).toFixed(2));
  const projectedWeeklySpend = Number((weeklyLiters * projectedPrice).toFixed(2));
  const weeklyDelta = Number((projectedWeeklySpend - weeklySpend).toFixed(2));
  const monthlySpend = Number((weeklySpend * 4.33).toFixed(2));

  let recommendation = 'Prices barely change next week. Fill up as usual.';
  if (input.deltaPhp >= 0.25) {
    recommendation =
      input.mode === 'motorcycle'
        ? `Prices go up on Tuesday. Fill up before then to save about ${formatPhp(Math.abs(fullTankDelta))} per tank.`
        : `Prices go up on Tuesday. Fill up before then to save about ${formatPhp(Math.abs(fullTankDelta))} per tank.`;
  } else if (input.deltaPhp <= -0.25) {
    recommendation = `A rollback of about ${formatPhp(Math.abs(input.deltaPhp))}/L is expected on Tuesday. If you can, wait until then to fill up.`;
  }

  const commuterNote =
    input.mode === 'car'
      ? ''
      : '';

  return {
    mode: input.mode,
    fuelKind: input.fuelKind,
    fullTankCost,
    projectedFullTankCost,
    fullTankDelta,
    weeklyLiters,
    weeklySpend,
    projectedWeeklySpend,
    weeklyDelta,
    monthlySpend,
    recommendation,
    commuterNote,
  };
}
