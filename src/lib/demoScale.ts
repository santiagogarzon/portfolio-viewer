/**
 * Demo multiplier for dollar amounts in the UI (fmtMoney + chart series). Percentages and share quantities stay real.
 * Default 1 (real values). Set NEXT_PUBLIC_DEMO_SCALE=10 in .env.local for a 10× demo.
 */
const parsed = Number(process.env.NEXT_PUBLIC_DEMO_SCALE ?? 1);
export const DEMO_SCALE = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;

export function demoScale(n: number | null | undefined): number | null {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return null;
  return Number(n) * DEMO_SCALE;
}
