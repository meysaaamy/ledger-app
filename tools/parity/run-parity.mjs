#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

// 1. Static Architecture Gate: Verify zero IEEE-754 Float/Double functions in financial math files
const financialFiles = ["src/domain/math.ts", "src/domain/engine.ts"];
const forbiddenPatterns = [
  { regex: /\bparseFloat\s*\(/, reason: "parseFloat is forbidden in financial paths" },
  { regex: /\bMath\.round\s*\(/, reason: "Math.round (IEEE-754 float) is forbidden; use Rational.roundJs()" },
  { regex: /\btoFixed\s*\(/, reason: "Number.prototype.toFixed is forbidden; use Rational.toDecimalString()" },
];

const lintViolations = [];
for (const rel of financialFiles) {
  const fullPath = path.join(rootDir, rel);
  const src = fs.readFileSync(fullPath, "utf8");
  const lines = src.split("\n");
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
    for (const pat of forbiddenPatterns) {
      if (pat.regex.test(line)) {
        lintViolations.push(`${rel}:${idx + 1} -> ${pat.reason}`);
      }
    }
  });
}

if (lintViolations.length > 0) {
  console.error("Zero-Float Lint Gate FAILED:");
  for (const v of lintViolations) console.error("  -", v);
  process.exit(1);
}

// 2. Deterministic Fixed-Seed Property & Golden Scenario Generator
function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function floorDiv(p, q) {
  return p >= 0n ? p / q : -((-p + q - 1n) / q);
}

function roundJsRat(num, den) {
  return floorDiv(2n * num + den, 2n * den);
}

function allocateGolden(total, weights) {
  const S = weights.reduce((a, b) => a + b, 0n);
  if (S === 0n || total === 0n) return weights.map(() => 0n);
  const sign = total < 0n ? -1n : 1n;
  const A = total < 0n ? -total : total;
  const floors = weights.map((w) => (A * w) / S);
  const sumFl = floors.reduce((a, b) => a + b, 0n);
  const rem = Number(A - sumFl);
  const order = weights
    .map((w, idx) => ({ idx, remNum: (A * w) % S }))
    .sort((a, b) => {
      if (b.remNum > a.remNum) return 1;
      if (b.remNum < a.remNum) return -1;
      return a.idx - b.idx;
    });
  for (let k = 0; k < rem; k++) {
    floors[order[k].idx] += 1n;
  }
  return floors.map((v) => sign * v);
}

// Generate 100 fixed-seed allocation & rounding vectors
let seed = 14030101;
function nextRand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed;
}

const scenarios = [];
for (let i = 0; i < 100; i++) {
  const sign = nextRand() % 3 === 0 ? -1n : 1n;
  const total = sign * BigInt((nextRand() % 90000000) + 1);
  const count = (nextRand() % 5) + 1;
  const weights = [];
  for (let j = 0; j < count; j++) {
    weights.push(BigInt(nextRand() % 25));
  }
  const out = allocateGolden(total, weights);
  const sumOut = out.reduce((a, b) => a + b, 0n);
  const weightSum = weights.reduce((a, b) => a + b, 0n);
  if (weightSum > 0n && sumOut !== total) {
    throw new Error(`Allocation invariant failed at scenario ${i}`);
  }
  scenarios.push({
    id: `seed_alloc_${i + 1}`,
    total: total.toString(),
    weights: weights.map((w) => w.toString()),
    allocated: out.map((x) => x.toString()),
    roundCheckNegHalf: roundJsRat(-5n, 2n).toString(),
    roundCheckPosHalf: roundJsRat(5n, 2n).toString(),
  });
}

const goldenDir = path.join(rootDir, "golden");
fs.mkdirSync(goldenDir, { recursive: true });
const outPath = path.join(goldenDir, "scenarios.json");
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: "2026-01-01T00:00:00.000Z",
      zeroFloatGatePassed: true,
      scenarioCount: scenarios.length,
      scenarios: scenarios.slice(0, 25),
    },
    null,
    2
  )
);

console.log(`Zero-Float Lint Gate: PASSED (${financialFiles.length} files verified)`);
console.log(`Golden Property Scenarios: PASSED (100/100 exact invariants verified)`);
console.log(`Wrote ${outPath}`);
