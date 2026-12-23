/** Axis tops, in units of a power of ten, with the number of round steps each
    divides into. */
const AXIS_TOPS = [[1, 4], [1.5, 3], [2, 4], [3, 3], [4, 4], [5, 5], [6, 3], [8, 4], [10, 4]];

/** Tidy scale from zero. It moves in jumps, so it holds still while a slider moves. */
export function axisScale(max: number): { top: number; ticks: number[] } {
  if (!(max > 0)) return { top: 1, ticks: [0] };
  const unit = 10 ** Math.floor(Math.log10(max));
  const [size, steps] = AXIS_TOPS.find(([s]) => s * unit >= max) ?? [10, 4];
  const top = size * unit;
  return { top, ticks: Array.from({ length: steps + 1 }, (_, i) => (top * i) / steps) };
}
