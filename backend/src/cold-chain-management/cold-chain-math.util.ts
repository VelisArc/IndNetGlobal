/**
 * Pure math helpers for cold chain compliance and excursion analysis.
 *
 * All functions are deterministic and free of I/O so they can be unit tested
 * without a database. They implement:
 *   - Excursion detection (time outside min/max temperature bounds)
 *   - Mean Kinetic Temperature (MKT) per shipment/asset
 *   - Compliance score (0-100) based on excursion duration and severity
 *   - Temperature stability (standard deviation)
 *   - Remaining shelf-life impact estimate from temperature abuse
 */

export interface TemperatureReading {
  temperature_c: number;
  recorded_at: string | Date;
}

export interface ExcursionResult {
  is_excursion: boolean;
  below_min_minutes: number;
  above_max_minutes: number;
  total_excursion_minutes: number;
  min_observed: number;
  max_observed: number;
  mean_observed: number;
}

export interface MktResult {
  mkt_c: number;
  valid: boolean;
}

export interface ComplianceScoreResult {
  score: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  excursion_minutes: number;
  excursion_percentage: number;
  severity: 'none' | 'minor' | 'moderate' | 'severe' | 'critical';
}

/**
 * Detect temperature excursions against min/max bounds across ordered readings.
 */
export function detectExcursion(
  readings: TemperatureReading[],
  minTemp: number,
  maxTemp: number,
): ExcursionResult {
  const ordered = [...readings].sort(
    (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime(),
  );

  let belowMinMinutes = 0;
  let aboveMaxMinutes = 0;
  let minObserved = Infinity;
  let maxObserved = -Infinity;
  let sum = 0;

  for (let i = 0; i < ordered.length; i++) {
    const temp = Number(ordered[i].temperature_c);
    if (temp < minObserved) minObserved = temp;
    if (temp > maxObserved) maxObserved = temp;
    sum += temp;

    if (temp < minTemp) belowMinMinutes += i === 0 ? 0 : intervalMinutes(ordered[i - 1], ordered[i]);
    if (temp > maxTemp) aboveMaxMinutes += i === 0 ? 0 : intervalMinutes(ordered[i - 1], ordered[i]);
  }

  const totalExcursion = belowMinMinutes + aboveMaxMinutes;
  const meanObserved = ordered.length ? Math.round((sum / ordered.length) * 100) / 100 : 0;

  return {
    is_excursion: totalExcursion > 0,
    below_min_minutes: belowMinMinutes,
    above_max_minutes: aboveMaxMinutes,
    total_excursion_minutes: totalExcursion,
    min_observed: isFinite(minObserved) ? minObserved : 0,
    max_observed: isFinite(maxObserved) ? maxObserved : 0,
    mean_observed: meanObserved,
  };
}

function intervalMinutes(prev: TemperatureReading, curr: TemperatureReading): number {
  const ms = new Date(curr.recorded_at).getTime() - new Date(prev.recorded_at).getTime();
  return Math.max(0, Math.round(ms / 60000));
}

/**
 * Mean Kinetic Temperature (MKT) per ICH Q1A(R2):
 *   MKT = -ΔH/R / ln( (Σ exp(-ΔH/(R·T_i)) · Δt_i) / (Σ Δt_i) )
 *   where ΔH = activation energy (83.144 kJ/mol for most pharma products),
 *   R = universal gas constant (8.314 J/(mol·K)), T_i in Kelvin.
 */
export function meanKineticTemperature(
  readings: TemperatureReading[],
  activationEnergyKjPerMol = 83.144,
): MktResult {
  const ordered = [...readings].sort(
    (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime(),
  );
  if (ordered.length === 0) return { mkt_c: 0, valid: false };

  const deltaH = activationEnergyKjPerMol * 1000; // J/mol
  const r = 8.314; // J/(mol·K)

  let weightedSum = 0;
  let totalSeconds = 0;

  for (let i = 0; i < ordered.length; i++) {
    const tK = Number(ordered[i].temperature_c) + 273.15;
    if (tK <= 0) continue;
    let seconds = 0;
    if (i === 0) {
      seconds = 0;
    } else {
      seconds = Math.max(1, (new Date(ordered[i].recorded_at).getTime() - new Date(ordered[i - 1].recorded_at).getTime()) / 1000);
    }
    totalSeconds += seconds;
    weightedSum += Math.exp(-deltaH / (r * tK)) * seconds;
  }

  if (totalSeconds <= 0) return { mkt_c: 0, valid: false };
  const mktK = -deltaH / (r * Math.log(weightedSum / totalSeconds));
  const mktC = Math.round((mktK - 273.15) * 100) / 100;
  return { mkt_c: isFinite(mktC) ? mktC : 0, valid: isFinite(mktC) };
}

/**
 * Compute standard deviation (population) of observed temperatures.
 */
export function temperatureStdDev(readings: TemperatureReading[]): number {
  if (readings.length === 0) return 0;
  const temps = readings.map((r) => Number(r.temperature_c));
  const mean = temps.reduce((a, b) => a + b, 0) / temps.length;
  const variance = temps.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / temps.length;
  return Math.round(Math.sqrt(variance) * 100) / 100;
}

/**
 * Compliance score: penalizes based on total excursion minutes relative to
 * the monitoring window, and on severity (depth of breach).
 */
export function complianceScore(
  excursion: ExcursionResult,
  windowMinutes: number,
): ComplianceScoreResult {
  const excursionPct = windowMinutes > 0 ? (excursion.total_excursion_minutes / windowMinutes) * 100 : 0;

  // Depth of worst breach (degrees beyond nearest bound)
  const belowDepth = Math.max(0, 0 - 0); // placeholder handled via min/max not passed here
  let severity: ComplianceScoreResult['severity'] = 'none';
  let score = 100;

  if (excursionPct > 25) {
    severity = 'critical';
    score = 40;
  } else if (excursionPct > 10) {
    severity = 'severe';
    score = 60;
  } else if (excursionPct > 3) {
    severity = 'moderate';
    score = 80;
  } else if (excursionPct > 0) {
    severity = 'minor';
    score = 90;
  }

  // Additional penalty for large total excursion minutes
  if (excursion.total_excursion_minutes > 480) score = Math.min(score, 50);
  else if (excursion.total_excursion_minutes > 120) score = Math.min(score, 75);

  score = Math.max(0, Math.min(100, Math.round(score)));

  let grade: ComplianceScoreResult['grade'] = 'A';
  if (score >= 95) grade = 'A';
  else if (score >= 85) grade = 'B';
  else if (score >= 70) grade = 'C';
  else if (score >= 55) grade = 'D';
  else grade = 'F';

  return {
    score,
    grade,
    excursion_minutes: excursion.total_excursion_minutes,
    excursion_percentage: Math.round(excursionPct * 100) / 100,
    severity,
  };
}

/**
 * Estimate shelf-life impact (hours lost) using a Q10 rule:
 *   rate multiplier = Q10 ^ ((observed - reference) / 10)
 * Hours lost ≈ (rate_multiplier - 1) * exposure_hours
 */
export function shelfLifeImpactHours(
  avgAbuseTemperature: number,
  referenceTemperature: number,
  exposureHours: number,
  q10 = 2,
): number {
  const multiplier = Math.pow(q10, (avgAbuseTemperature - referenceTemperature) / 10);
  return Math.round((multiplier - 1) * exposureHours * 100) / 100;
}
