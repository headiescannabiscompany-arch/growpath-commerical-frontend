"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const SDK58_EXPO_PIN = "~58.1.3";
const SDK58_SPLASH_PIN = "~58.0.15";
const SDK58_DESIGN_SHA = "e7dafb86b721ffc62d81a4a478676e7dba967e80";
const APPROVED_SPLASH_PREIMAGE = "33903c1921c18d432d5d7956ac692a2892966c2e";
const APPROVED_SPLASH_POSTIMAGE = "750613cfbbb299d22d80cce879a99b1e47372531";
const dependencies = require("../package.json").dependencies;
const BASE_SHA = String(
  process.env.GROWPATH_INTERFACE_BASE_SHA ||
    // The owner approved the live December 12 design for this SDK 58 migration only.
    (dependencies?.expo === SDK58_EXPO_PIN
      ? SDK58_DESIGN_SHA
      : "302f5029ff824eee9ebf1627e249b25b6107fe29")
).trim();
const REJECTED_REDESIGN_SHA = "df50bf581bedf22c9cea0095d1d9d23ac7f68281";
const EXACT_REVERT_SHA = "5958ca6bc7d22abc73569db38ec7b104c7ae1b14";
const ROOT = path.resolve(__dirname, "..");

const PROTECTED_PATHS = [
  "app.json",
  "src/app/_layout.tsx",
  "src/app/index.tsx",
  "src/components/layout/",
  "src/components/navigation/",
  "src/theme/"
];

const PAGE_CHANGE_BUDGETS = new Map([
  ["src/app/account/billing.tsx", 80],
  // Owner-approved 2026-09-21 restricted-case ID/redaction fix adds 91 cumulative
  // lines beyond the reviewed passkey wiring. No shell, layout or style changes.
  ["src/app/admin/index.tsx", 231],
  ["src/app/home/commercial/profile.tsx", 80],
  ["src/app/offers/index.tsx", 160],
  ["src/app/profile/index.tsx", 80],
  ["src/app/marketplace.tsx", 30],
  ["src/app/store/[slug].tsx", 120],
  // Owner-approved 2026-09-27 shopping continuation includes the full-store link,
  // canonical signed-out Buy return, hydration guard and button accessibility.
  // Exact duplicate-description suppression brings the earlier total to 151.
  // Owner-authorized checkout safety adds the attempt scope and stale-result
  // checks: reviewed cumulative total 170 (160 added / 10 removed).
  // No layout or theme/style rewrite; payment/API rules remain unchanged.
  ["src/app/store/[slug]/products/[productId].tsx", 170],
  ["src/screens/MarketplaceScreen.js", 120],
  ["src/screens/LiveSessionScreen.js", 80],
  ["src/screens/AdminPayoutsScreen.js", 260],
  ["src/screens/CreatorPayoutScreen.js", 260],
  ["src/screens/EarningsScreen.js", 260]
]);

function git(args, { allowFailure = false, cwd = ROOT } = {}) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(
      String(result.stderr || result.stdout || "git command failed").trim()
    );
  }
  return result;
}

function protectedPath(path) {
  return PROTECTED_PATHS.some((entry) =>
    entry.endsWith("/") ? path.startsWith(entry) : path === entry
  );
}

function allowsApprovedSplashMigration({ baseSha, cwd }) {
  if (
    baseSha !== SDK58_DESIGN_SHA ||
    dependencies?.expo !== SDK58_EXPO_PIN ||
    dependencies?.["expo-splash-screen"] !== SDK58_SPLASH_PIN
  ) {
    return false;
  }

  const baseline = git(["ls-tree", baseSha, "--", "app.json"], { cwd }).stdout.trim();
  if (baseline !== `100644 blob ${APPROVED_SPLASH_PREIMAGE}\tapp.json`) return false;

  const index = git(["ls-files", "--stage", "--", "app.json"], { cwd }).stdout.trim();
  if (
    index !== `100644 ${APPROVED_SPLASH_PREIMAGE} 0\tapp.json` &&
    index !== `100644 ${APPROVED_SPLASH_POSTIMAGE} 0\tapp.json`
  ) {
    return false;
  }

  const stat = fs.lstatSync(path.join(cwd, "app.json"), { throwIfNoEntry: false });
  return (
    !!stat?.isFile() &&
    !(stat.mode & 0o111) &&
    git(["hash-object", "--no-filters", "--", "app.json"], { cwd }).stdout.trim() ===
      APPROVED_SPLASH_POSTIMAGE
  );
}

function assertCompleteHistory({ cwd = ROOT } = {}) {
  const result = git(["rev-parse", "--is-shallow-repository"], { cwd });
  if (String(result.stdout || "").trim() !== "false") {
    throw new Error(
      "Recovered interface ancestry requires complete Git history. Fetch the full history before running this guard."
    );
  }
}

function changedPaths({ baseSha = BASE_SHA, cwd = ROOT } = {}) {
  const tracked = git(["diff", "--name-only", baseSha, "--"], { cwd }).stdout;
  const untracked = git(["ls-files", "--others", "--exclude-standard"], {
    cwd
  }).stdout;
  return [
    ...new Set(
      `${tracked}\n${untracked}`
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean)
    )
  ];
}

function changedLineCounts({ baseSha = BASE_SHA, cwd = ROOT } = {}) {
  const counts = new Map();
  const output = git(["diff", "--numstat", baseSha, "--"], { cwd }).stdout;
  for (const line of output.split(/\r?\n/)) {
    const [addedRaw, deletedRaw, path] = line.split("\t");
    if (!path) continue;
    const added = Number(addedRaw);
    const deleted = Number(deletedRaw);
    counts.set(path, {
      added: Number.isFinite(added) ? added : Number.POSITIVE_INFINITY,
      deleted: Number.isFinite(deleted) ? deleted : Number.POSITIVE_INFINITY
    });
  }
  return counts;
}

function ancestorStatus(commitSha, { cwd = ROOT } = {}) {
  const result = git(["merge-base", "--is-ancestor", commitSha, "HEAD"], {
    allowFailure: true,
    cwd
  });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(
    `${String(result.stderr || "Unable to check interface ancestry.").trim()} ` +
      "Fetch the complete Git history before running this guard."
  );
}

function verifyRedesignAncestry({
  cwd = ROOT,
  rejectedRedesignSha = REJECTED_REDESIGN_SHA,
  exactRevertSha = EXACT_REVERT_SHA
} = {}) {
  if (!ancestorStatus(rejectedRedesignSha, { cwd })) return;

  if (!ancestorStatus(exactRevertSha, { cwd })) {
    throw new Error(
      `Rejected redesign commit ${rejectedRedesignSha} is in this branch's ancestry ` +
        `without its reviewed exact revert ${exactRevertSha}.`
    );
  }
}

function main({
  baseSha = BASE_SHA,
  cwd = ROOT,
  rejectedRedesignSha = REJECTED_REDESIGN_SHA,
  exactRevertSha = EXACT_REVERT_SHA
} = {}) {
  assertCompleteHistory({ cwd });
  git(["cat-file", "-e", `${baseSha}^{commit}`], { cwd });
  verifyRedesignAncestry({ cwd, rejectedRedesignSha, exactRevertSha });

  const paths = changedPaths({ baseSha, cwd });
  if (!paths.includes("app.json")) {
    // A worktree copy can conceal a different staged app.json from the ordinary diff.
    const staged = git(["diff", "--cached", "--name-only", baseSha, "--", "app.json"], {
      cwd
    }).stdout.trim();
    if (staged === "app.json") paths.push("app.json");
  }
  const protectedChanges = paths.filter(
    (file) => protectedPath(file) &&
      (file !== "app.json" || !allowsApprovedSplashMigration({ baseSha, cwd }))
  );
  if (protectedChanges.length) {
    throw new Error(
      `Recovered-interface boundary violation:\n${protectedChanges
        .map((path) => `- ${path}`)
        .join("\n")}`
    );
  }

  const counts = changedLineCounts({ baseSha, cwd });
  const oversizedPages = [];
  for (const [path, maximum] of PAGE_CHANGE_BUDGETS) {
    const count = counts.get(path);
    if (!count) continue;
    const total = count.added + count.deleted;
    if (total > maximum)
      oversizedPages.push(`${path}: ${total} changed lines > ${maximum}`);
  }
  if (oversizedPages.length) {
    throw new Error(
      `An existing owner-visible page exceeded its reviewed change budget:\n${oversizedPages
        .map((value) => `- ${value}`)
        .join("\n")}`
    );
  }

  process.stdout.write(
    `Recovered interface boundary PASS: ${paths.length} changed paths; global shell, layout, navigation, and theme remain untouched from ${baseSha}.\n`
  );
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`Recovered interface boundary FAIL: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { assertCompleteHistory, main, verifyRedesignAncestry };
