// 10-segment meter display math, mirroring mobile's budget card:
// filled segments = ceil(percent/10) clamped to [0, 10] for DISPLAY
// only (the percent text beside the meter stays uncapped). A
// zero-limit budget reports percent 0 from the service even when
// overspent, so it correctly fills nothing here.
export const METER_SEGMENTS = 10;
export const METER_PRIMARY_SEGMENTS = 7;

export const filledSegments = (percent: number): number =>
  Math.min(METER_SEGMENTS, Math.max(0, Math.ceil(percent / METER_SEGMENTS)));
