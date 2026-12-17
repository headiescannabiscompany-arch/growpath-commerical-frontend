const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const jestBin = path.join(root, "node_modules", "jest", "bin", "jest.js");
const batchSize = Math.max(1, Number(process.env.JEST_CI_BATCH_SIZE || 5));
const laneCount = Math.max(1, Number(process.env.JEST_CI_LANES || 5));
const heapMb = Math.max(1024, Number(process.env.JEST_CI_HEAP_MB || 12288));
const outputBufferMb = Math.max(8, Number(process.env.JEST_CI_OUTPUT_BUFFER_MB || 64));
const traceFile = process.env.JEST_CI_TRACE_FILE || "";
const collectFailures = process.env.JEST_CI_COLLECT_FAILURES === "1";
const onCI = Boolean(process.env.CI || process.env.GITHUB_ACTIONS);
const failedBatches = [];
const soloTestPatterns = [
  "CommercialWorkflowPages.test.tsx",
  "ContentMarketplaceScreen.test.tsx",
  "release.production-builds.test.js",
  "AutoGrowCalendarToolScreen.test.tsx"
];

function trace(message) {
  if (!traceFile) return;
  fs.appendFileSync(traceFile, `${message}\n`, "utf8");
}

// Return from the CommonJS entry point and let Node drain both output pipes.
function finish(code) {
  process.exitCode = code;
}

function run(command, args, options = {}) {
  const { echo = true, ...spawnOptions } = options;
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: outputBufferMb * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    ...spawnOptions
  });

  if (!onCI && echo && result.stdout) process.stdout.write(result.stdout);
  if (!onCI && echo && result.stderr) process.stderr.write(result.stderr);
  if (result.error) {
    const detail = onCI
      ? result.error.code || "unknown"
      : result.error.message || result.error;
    console.error(`[jest-batches] child process failed: ${detail}`);
  }

  return result;
}

function reportBatchFailure(result, label, tests = []) {
  console.error(
    `[jest-batches] ${label} failed ` +
      `(status=${String(result.status)}, signal=${String(result.signal || "none")})`
  );
  if (!onCI) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    return;
  }

  // Received values can include entire source files or private fixture data.
  // Only publish known test paths and numeric Jest summaries.
  const report = String(result.stderr || "").replace(/\x1b\[[0-9;]*m/g, "");
  const paths = tests.slice(0, 10).map((test) => {
    const file = path.relative(root, test).replace(/\\/g, "/");
    return /^[\w./-]{1,160}\.(test|spec)\.[jt]sx?$/.test(file) && !file.startsWith("../")
      ? file
      : "(path omitted)";
  });
  if (paths.length) {
    console.error(`[jest-batches] ${label} files: ${paths.join(", ")}`);
    const failed = new Set();
    for (const [, file] of report.matchAll(/^FAIL +(\S+)/gm)) {
      if (paths.includes(file)) failed.add(file);
    }
    for (const file of failed) console.error(`FAIL ${file}`);
  }
  for (const kind of ["Test Suites", "Tests"]) {
    const counts = report.match(
      new RegExp(
        `^${kind}: {1,12}(?:\\d{1,9} (?:failed|skipped|todo|passed), ){0,4}\\d{1,9} total$`,
        "m"
      )
    );
    if (counts) console.error(counts[0]);
  }
}

const listResult = run(process.execPath, [jestBin, "--listTests", "--json"], {
  echo: false
});
if (listResult.status !== 0) {
  reportBatchFailure(listResult, "test discovery");
  return finish(listResult.status || 1);
}

let tests;
try {
  tests = JSON.parse(String(listResult.stdout || "[]").trim() || "[]");
} catch (error) {
  console.error("Failed to parse Jest test list.");
  if (!onCI) console.error(error);
  return finish(1);
}

if (!Array.isArray(tests) || tests.length === 0) {
  console.log("No Jest tests found.");
  return finish(0);
}

if (traceFile) {
  fs.writeFileSync(traceFile, "", "utf8");
}

const soloTests = [];
const remainingTests = [];
for (const test of tests) {
  if (soloTestPatterns.some((pattern) => test.includes(pattern))) {
    soloTests.push(test);
  } else {
    remainingTests.push(test);
  }
}

const lanes = Array.from({ length: laneCount }, () => []);
for (let index = 0; index < remainingTests.length; index++) {
  lanes[index % laneCount].push(remainingTests[index]);
}

const totalBatches = lanes.reduce(
  (sum, lane) => sum + Math.ceil(lane.length / batchSize),
  soloTests.length
);

let batchNumber = 0;
for (const test of soloTests) {
  batchNumber += 1;
  console.log(`\n==> Jest batch ${batchNumber}/${totalBatches} (solo, 1 file)`);
  trace(
    JSON.stringify({
      batchNumber,
      totalBatches,
      kind: "solo",
      tests: [test]
    })
  );

  const result = run(
    process.execPath,
    [
      `--max-old-space-size=${heapMb}`,
      jestBin,
      "--runInBand",
      "--forceExit",
      "--runTestsByPath",
      test
    ],
    { echo: false }
  );

  if (result.status !== 0) {
    reportBatchFailure(result, `batch ${batchNumber}/${totalBatches}`, [test]);
    trace(
      JSON.stringify({
        batchNumber,
        totalBatches,
        kind: "solo",
        exitCode: result.status || 1,
        failed: true
      })
    );
    if (!collectFailures) return finish(result.status || 1);
    failedBatches.push(batchNumber);
    continue;
  }

  console.log(`✓ Jest batch ${batchNumber}/${totalBatches} passed`);

  trace(
    JSON.stringify({
      batchNumber,
      totalBatches,
      kind: "solo",
      exitCode: 0,
      failed: false
    })
  );
}

for (let laneIndex = 0; laneIndex < lanes.length; laneIndex++) {
  const lane = lanes[laneIndex];
  for (let index = 0; index < lane.length; index += batchSize) {
    const batch = lane.slice(index, index + batchSize);
    batchNumber += 1;

    console.log(
      `\n==> Jest batch ${batchNumber}/${totalBatches} ` +
        `(lane ${laneIndex + 1}/${lanes.length}, ${batch.length} files)`
    );
    trace(
      JSON.stringify({
        batchNumber,
        totalBatches,
        kind: "lane",
        lane: laneIndex + 1,
        lanes: lanes.length,
        tests: batch
      })
    );

    const result = run(
      process.execPath,
      [
        `--max-old-space-size=${heapMb}`,
        jestBin,
        "--runInBand",
        "--forceExit",
        "--runTestsByPath",
        ...batch
      ],
      { echo: false }
    );

    if (result.status !== 0) {
      reportBatchFailure(result, `batch ${batchNumber}/${totalBatches}`, batch);
      trace(
        JSON.stringify({
          batchNumber,
          totalBatches,
          kind: "lane",
          lane: laneIndex + 1,
          lanes: lanes.length,
          exitCode: result.status || 1,
          failed: true
        })
      );
      if (!collectFailures) return finish(result.status || 1);
      failedBatches.push(batchNumber);
      continue;
    }

    console.log(`✓ Jest batch ${batchNumber}/${totalBatches} passed`);

    trace(
      JSON.stringify({
        batchNumber,
        totalBatches,
        kind: "lane",
        lane: laneIndex + 1,
        lanes: lanes.length,
        exitCode: 0,
        failed: false
      })
    );
  }
}

if (failedBatches.length) {
  console.error(
    `[jest-batches] ${failedBatches.length}/${totalBatches} batches failed: ` +
      failedBatches.join(", ")
  );
  process.exitCode = 1;
}
