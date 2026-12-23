import { Dimensions } from "react-native";

const BASELINE_HEIGHT = 740;
const MAX_SCALE = 1.15;

/**
 * Baseline is the 360x740 acceptance phone: shorter screens keep the compact
 * base sizes, taller ones grow touch targets and rhythm up to +15%, never text.
 * Screen height (not window height) so the keyboard opening does not rescale.
 */
export const getLayoutScale = (): number =>
  Math.min(MAX_SCALE, Math.max(1, Dimensions.get("screen").height / BASELINE_HEIGHT));
