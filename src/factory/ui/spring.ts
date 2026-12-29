export interface SpringState { x: number; v: number }

export const SPRINGS = {
  follow: { stiffness: 900, damping: 60, stopsAtTarget: true },
  release: { stiffness: 280, damping: 22, stopsAtTarget: false },
  glide: { stiffness: 260, damping: 33, stopsAtTarget: true },
} as const;
export type SpringName = keyof typeof SPRINGS;

const STEP = 1 / 240;

export function springStep({ x, v }: SpringState, target: number, name: SpringName, seconds: number): SpringState {
  const { stiffness, damping, stopsAtTarget } = SPRINGS[name];
  const steps = Math.max(1, Math.ceil(Math.min(seconds, 0.1) / STEP));
  const dt = Math.min(seconds, 0.1) / steps;
  let [nextX, nextV] = [x, v];
  for (let i = 0; i < steps; i++) {
    nextV += (stiffness * (target - nextX) - damping * nextV) * dt;
    const before = target - nextX;
    nextX += nextV * dt;
    if (stopsAtTarget && before * (target - nextX) < 0) return { x: target, v: 0 };
  }
  return { x: nextX, v: nextV };
}

export const isAtRest = ({ x, v }: SpringState, target: number, precision: number) => Math.abs(x - target) < precision && Math.abs(v) < precision * 10;

export const innerRadius = (outer: number, padding: number) => Math.max(4, outer - padding);

export type DigitCell = { place: number; digit: number } | { place: number; text: string };

export function digitCells(text: string): DigitCell[] {
  const characters = [...text];
  return characters.map((character, index) => {
    const place = characters.length - index;
    return /^[0-9]$/.test(character) ? { place, digit: Number(character) } : { place, text: character };
  });
}
