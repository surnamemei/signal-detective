import type { BranchFit } from "./types";

export function psi(u: number, s: number): number {
  return Math.cos(u * s) + Math.sin(u * s);
}

export function evalTruePairSignal(z: number, lam: number, b: number, s: number): number {
  return psi(-z, s) + psi(z, s) - lam * (2 * z * z) * psi(b, s);
}

export function evalBranchFit(fit: BranchFit, s: number): number {
  return fit.weights[0] * psi(fit.u[0], s) + fit.weights[1] * psi(fit.u[1], s);
}

export function computeSampleRss(
  sampleTimes: number[],
  z: number,
  lam: number,
  b: number,
  fit: BranchFit
): number {
  let rss = 0;
  for (const s of sampleTimes) {
    const diff = evalTruePairSignal(z, lam, b, s) - evalBranchFit(fit, s);
    rss += diff * diff;
  }
  return rss;
}
