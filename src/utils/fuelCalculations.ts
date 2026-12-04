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
      tankLiters: 4.5,
      weeklyKm: 160,
      kmPerLiter: 42,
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

    let recommendation = 'Fare baseline steady for your weekly commute.';
    if (input.deltaPhp >= 0.5) {
      recommendation =
        input.fuelKind === 'diesel'
          ? 'Keep a small weekly buffer: diesel hikes put upward pressure on jeepney, UV Express, and bus operating costs.'
          : 'Expect slight ride-hailing (TNVS/MC taxi) surge pressure during peak rush hours if gasoline rises.';
    } else if (input.deltaPhp <= -0.5) {
      recommendation = 'Lower pump prices ease driver fuel costs and reduce peak-hour ride-hailing surge pressure.';
    }

    const commuterNote =
      input.fuelKind === 'diesel'
        ? 'Covers jeepneys, buses, and UV Express diesel-powered routes.'
        : 'Covers tricycles, motorcycle taxis (Angkas/JoyRide/Move It), and TNVS cars.';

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

  let recommendation = 'Pump movement is mild; follow your regular refueling schedule.';
  if (input.deltaPhp >= 0.25) {
    recommendation =
      input.mode === 'motorcycle'
        ? `Top up before Tuesday 6:00 AM to save about ${formatPhp(Math.abs(fullTankDelta))} per full tank.`
        : `Fill up before Tuesday 6:00 AM to save roughly ${formatPhp(Math.abs(fullTankDelta))} on a ${safeTank}L tank.`;
  } else if (input.deltaPhp <= -0.25) {
    recommendation = `Hold off if your tank can wait until Tuesday 6:00 AM to catch the projected ${formatPhp(Math.abs(input.deltaPhp))}/L rollback.`;
  }

  const commuterNote =
    input.mode === 'car'
      ? `Based on ${safeTank}L tank and ${safeKpl} km/L city-highway mix.`
      : `Based on ${safeTank}L scooter/underbone tank and ${safeKpl} km/L efficiency.`;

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
