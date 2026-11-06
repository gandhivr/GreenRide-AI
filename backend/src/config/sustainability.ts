/**
 * GreenRide Application Sustainability & Environmental Factor Assumptions
 *
 * METHODOLOGY & TRANSPARENCY DISCLAIMER:
 * Calculations represent modeled engineering estimates of avoided private vehicular trips
 * and environmental equivalencies, not certified physical offset certificates or laboratory audits.
 *
 * Assumptions & Engineering Approximation Model:
 * 1. Counterfactual Baseline:
 *    - Modeled assuming passenger carpooling avoids an individual motorized commuter trip
 *      (e.g., student using a personal two-wheeler or entry-level compact car).
 *    - In reality, a portion of students might counterfactually commute by mass transit
 *      (AMTS/BRTS buses) or walking. The factor 0.100 kg CO2e/km represents a blended
 *      literature-based engineering approximation for Indian tier-1/tier-2 urban commutes
 *      (compact petrol car ~0.130-0.140 kg CO2e/km, 4-stroke two-wheeler ~0.040-0.045 kg CO2e/km).
 *
 * 2. Pickup Detours:
 *    - Driver pickup detour distance (typically 0.5 - 1.5 km) is not dynamically deducted,
 *      so figures represent an idealized gross avoided commute metric.
 *
 * 3. Tree Sequestration Equivalence:
 *    - "Tree-days" represents a mathematical environmental equivalence (based on widely
 *      referenced forestry estimates of ~20 to 22 kg CO2 absorbed per mature broadleaf tree per year),
 *      NOT physical trees planted on the ground.
 */
export const SUSTAINABILITY_CONFIG = {
  // Modeled avoided individual passenger commute emission factor (kg CO2e per passenger-km)
  ESTIMATED_AVOIDED_COMMUTE_EMISSION_FACTOR_KG_CO2_PER_KM: 0.100,
  AVOIDED_COMMUTE_EMISSION_FACTOR_KG_CO2_PER_KM: 0.100, // Alias for backward compatibility

  // Legacy compatibility fields (delta 0.120 - 0.020 = 0.100)
  CAR_EMISSION_FACTOR_KG_CO2_PER_KM: 0.120,
  EV_EMISSION_FACTOR_KG_CO2_PER_KM: 0.020,

  // Modeled fuel saved in urban traffic (liters per avoided km ~ 12.5 km/L)
  ESTIMATED_FUEL_SAVED_LITERS_PER_KM: 0.08,
  FUEL_SAVED_LITERS_PER_KM: 0.08, // Alias for backward compatibility

  // Annual CO2 sequestration equivalence factor (kg CO2 / tree / year)
  ESTIMATED_TREE_ANNUAL_SEQUESTRATION_KG_CO2: 20.0,
  TREE_ANNUAL_SEQUESTRATION_KG_CO2: 20.0, // Alias for backward compatibility

  // Formal model transparency notice
  MODEL_DISCLAIMER:
    'Calculations represent modeled engineering estimates of avoided private vehicular trips and environmental equivalencies, not certified physical carbon credits.',

  // Reward Points Allocation Rules (Non-monetary campus gamification)
  PASSENGER_BASE_POINTS: 20,
  DRIVER_BASE_POINTS: 30,
  POINTS_PER_KM: 2,
};
