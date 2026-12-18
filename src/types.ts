export type Winner = "A" | "B" | "tie";
export type RuleCode = "S" | "I" | "C" | "L";
export type OperatingGroup = "all" | "nu=0.005" | "nu=0.5" | "nu=1.0";

export interface BranchFit {
  u: [number, number];
  weights: [number, number];
  rss: number;
}

export interface SweepKnot {
  lambda: number;
  lambdaStr: string;
  atCrossing: boolean;
  A: BranchFit;
  B: BranchFit;
  deltaRss: number;
  winner: Winner;
}

export interface BranchScenario {
  cluster: "pair";
  z: number;
  trueComponents: Array<{
    u: number;
    weight?: number;
    weightScale?: number;
    role: "cluster" | "remote";
  }>;
  lambdaC: string;
  lambdaL: string;
  crossingKnotIndex: number;
  knots: SweepKnot[];
}

export interface BranchSweepData {
  schemaVersion: 1;
  model: {
    sampleCount: 21;
    sampleTimes: number[];
    b: number;
    basis: string;
    costConvention: "unscaled_rss_21";
    branchArcs: { A: [number, number]; B: [number, number] };
  };
  scenarios: BranchScenario[];
}

export interface FreshCellRow {
  cluster: "pair" | "sym3";
  z: number;
  nu: number;
  position: number;
  rule: RuleCode;
  n: number;
  correct: number;
  wrong: number;
  abstain: number;
  wrongLow: number | null;
  wrongHigh: number | null;
}

export interface FreshCellsData {
  schemaVersion: 1;
  study: "fresh";
  alpha: 0.05;
  rows: FreshCellRow[];
}

export interface OperatingCurvePoint {
  group: OperatingGroup;
  rule: RuleCode;
  alpha: number;
  n: number;
  pCorrect: number;
  pWrong: number;
  pAbstain: number;
}

export interface MatchedBudgetEntry {
  group: OperatingGroup;
  budget: number;
  n: number;
  pCorrectByRule: {
    S: number | null;
    I: number | null;
    C: number | null;
  };
}

export interface MatchedComparison {
  group: OperatingGroup;
  budget: number;
  ruleA: RuleCode;
  ruleB: RuleCode;
  difference: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  bootstrapAttainable: number;
  bootstrapTotal: number;
}

export interface FreshOperatingData {
  schemaVersion: 1;
  study: "fresh";
  curves: OperatingCurvePoint[];
  matched: MatchedBudgetEntry[];
  comparisons: MatchedComparison[];
}

export interface ManifestData {
  schemaVersion: 1;
  exporterVersion: string;
  generatedAtUtc: string | null;
  attribution: {
    author: string;
    orcid: string;
    codeLicense: string;
    dataLicense: string;
    adaptationNote: string;
  };
  upstreams: Array<{
    name: string;
    tag: string;
    commit: string;
    url: string;
  }>;
  inputs: Array<{ repo: string; path: string; sha256: string }>;
  outputs: Array<{ file: string; sha256: string }>;
}
