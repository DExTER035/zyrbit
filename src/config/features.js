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
 * v1 scope flags: which modules are visible.
 *
 * Zyrbit v1 is one daily loop (Home, tasks, habits, Dex, focus). The other
 * modules stay in the codebase but are hidden until they earn their way back.
 * Flip a flag to `true` to bring a module back.
 *
 * Local override for development: run
 *   localStorage.setItem('ZYRBIT_SHOW_ALL_MODULES', 'true')
 * in the browser console and reload to see everything again.
 */
const V1_MODULES = {
  food: false,
  health: false,
  wealth: false,
  track: false,
  insights: false,
  projects: false,
  goals: false,
  showcase: false,
  quickAddMenu: false,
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
