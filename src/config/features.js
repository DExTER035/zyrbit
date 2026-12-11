/**
 * Zyrbit — Global Feature Configuration & Experiment Flags
 */

export const FEATURES = {
  /**
   * Food Knowledge V2: Multi-tier canonical resolver, personal foods,
   * preparation states, provenance, nutrition snapshots, and ambiguity handling.
   * Enabled in browser for localhost testing; defaults to false in Node/test runner.
   */
  FOOD_KNOWLEDGE_V2: typeof window !== 'undefined'
    ? (window.localStorage?.getItem('ZYRBIT_FOOD_KNOWLEDGE_V2') !== 'false')
    : false,
};

/**
 * Materiality threshold for food ambiguity (caloric spread > 20% triggers clarification).
 */
export const FOOD_AMBIGUITY_CALORIE_THRESHOLD = 0.20;

/**
 * Module visibility flags.
 *
 * Every module is visible: Zyrbit keeps all of its modules (Health, Food,
 * Wealth, Growth, Zenith, Track, Insights) while each one is rebuilt.
 * A flag only exists so a module can be switched off deliberately later.
 */
const V1_MODULES = {
  food: true,
  health: true,
  wealth: true,
  track: true,
  insights: true,
  projects: true,
  goals: true,
  showcase: true,
  quickAddMenu: true,
};

const showAllOverride = () => {
  try {
    return typeof window !== 'undefined'
      && window.localStorage?.getItem('ZYRBIT_SHOW_ALL_MODULES') === 'true';
  } catch {
    return false;
  }
};

export const isModuleEnabled = (name) => {
  if (showAllOverride()) return true;
  return V1_MODULES[name] === true;
};

/** Route path for each module, used to redirect hidden ones home. */
export const MODULE_ROUTES = {
  '/food': 'food',
  '/health': 'health',
  '/wealth': 'wealth',
  '/track': 'track',
  '/insights': 'insights',
  '/showcase': 'showcase',
};

export const isRouteEnabled = (path) => {
  const name = MODULE_ROUTES[path.split('?')[0]];
  return name ? isModuleEnabled(name) : true;
};
