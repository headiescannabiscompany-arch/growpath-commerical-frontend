const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  assertCompleteHistory,
  verifyRedesignAncestry
} = require("../scripts/verify-recovered-interface-boundary.cjs");

function git(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(String(result.stderr || result.stdout || "git failed").trim());
  }
  return result.stdout.trim();
}

function createHistory() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "growpath-interface-guard-"));
  git(cwd, ["init"]);
  git(cwd, ["config", "user.email", "interface-guard@example.invalid"]);
  git(cwd, ["config", "user.name", "GrowPath Interface Guard"]);

  fs.writeFileSync(path.join(cwd, "README.md"), "recovered interface\n");
  git(cwd, ["add", "README.md"]);
  git(cwd, ["commit", "-m", "recovered interface"]);

  fs.writeFileSync(path.join(cwd, "redesign.txt"), "rejected redesign\n");
  git(cwd, ["add", "redesign.txt"]);
  git(cwd, ["commit", "-m", "rejected redesign"]);
  const redesignSha = git(cwd, ["rev-parse", "HEAD"]);

  git(cwd, ["revert", "--no-edit", redesignSha]);
  const revertSha = git(cwd, ["rev-parse", "HEAD"]);

  return { cwd, redesignSha, revertSha };
}

describe("recovered interface ancestry guard", () => {
  let history;

  beforeAll(() => {
    history = createHistory();
  });

  afterAll(() => {
    fs.rmSync(history.cwd, { force: true, recursive: true });
  });

  it("rejects a branch containing the redesign without the exact revert", () => {
    git(history.cwd, ["switch", "--detach", history.redesignSha]);

    expect(() =>
      verifyRedesignAncestry({
        cwd: history.cwd,
        rejectedRedesignSha: history.redesignSha,
        exactRevertSha: history.revertSha
      })
    ).toThrow(/without its reviewed exact revert/);
  });

  it("allows the redesign ancestry only after the exact revert", () => {
    git(history.cwd, ["switch", "--detach", history.revertSha]);

    expect(() =>
      verifyRedesignAncestry({
        cwd: history.cwd,
        rejectedRedesignSha: history.redesignSha,
        exactRevertSha: history.revertSha
      })
    ).not.toThrow();
  });

  it("fails closed when the repository history is shallow", () => {
    const shallow = createHistory();
    try {
      fs.writeFileSync(
        path.join(shallow.cwd, ".git", "shallow"),
        `${shallow.redesignSha}\n`
      );
      expect(() => assertCompleteHistory({ cwd: shallow.cwd })).toThrow(
        /requires complete Git history/
      );
    } finally {
      fs.rmSync(shallow.cwd, { force: true, recursive: true });
    }
  });

  it("fails closed when a pinned ancestry object is unavailable", () => {
    expect(() =>
      verifyRedesignAncestry({
        cwd: history.cwd,
        rejectedRedesignSha: "f".repeat(40),
        exactRevertSha: history.revertSha
      })
    ).toThrow(/Fetch the complete Git history/);
  });

  it("keeps the guard and complete history wired into release workflows", () => {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")
    );
    const ci = fs.readFileSync(
      path.join(__dirname, "..", ".github", "workflows", "ci.yml"),
      "utf8"
    );
    const productionPreflight = fs.readFileSync(
      path.join(
        __dirname,
        "..",
        ".github",
        "workflows",
        "production-build-preflight.yml"
      ),
      "utf8"
    );

    expect(packageJson.scripts.guard).toContain("npm run guard:recovered-interface");
    expect(ci).toMatch(/fetch-depth:\s*0/);
    expect(productionPreflight).toMatch(/fetch-depth:\s*0/);
  });
});

describe("approved SDK 58 splash migration", () => {
  const design = "e7dafb86b721ffc62d81a4a478676e7dba967e80";
  const preimage = "33903c1921c18d432d5d7956ac692a2892966c2e";
  const postimage = "750613cfbbb299d22d80cce879a99b1e47372531";
  const redesign = "df50bf581bedf22c9cea0095d1d9d23ac7f68281";
  const revert = "5958ca6bc7d22abc73569db38ec7b104c7ae1b14";
  const ordinaryFile = { isFile: () => true, mode: 0o100644 };
  let approvedConfig;

  beforeAll(() => {
    approvedConfig = fs.readFileSync(path.join(__dirname, "..", "app.json"), "utf8");
  });

  function runGuard({
    baseSha = design,
    expo = "~58.1.4",
    splash = "~58.0.15",
    index = `100644 ${postimage} 0\tapp.json`,
    unstagedDiff = "app.json",
    cachedDiff = "app.json",
    untracked = "",
    stat = ordinaryFile,
    contents = approvedConfig
  } = {}) {
    const blob = createHash("sha1")
      .update(`blob ${Buffer.byteLength(contents)}\0`)
      .update(contents)
      .digest("hex");
    const results = new Map([
      ["rev-parse --is-shallow-repository", "false"],
      [`cat-file -e ${baseSha}^{commit}`, ""],
      [`merge-base --is-ancestor ${redesign} HEAD`, ""],
      [`merge-base --is-ancestor ${revert} HEAD`, ""],
      [`diff --name-only ${baseSha} --`, unstagedDiff],
      [`diff --cached --name-only ${baseSha} -- app.json`, cachedDiff],
      ["ls-files --others --exclude-standard", untracked],
      [`ls-tree ${baseSha} -- app.json`, `100644 blob ${preimage}\tapp.json`],
      ["ls-files --stage -- app.json", index],
      ["hash-object --no-filters -- app.json", blob],
      [`diff --numstat ${baseSha} --`, ""]
    ]);
    let main;
    try {
      jest.isolateModules(() => {
        jest.doMock("node:child_process", () => ({
          spawnSync: (_command, args) => {
            const operation = args.join(" ");
            if (!results.has(operation)) throw new Error(`Unexpected Git step: ${operation}`);
            return { status: 0, stdout: `${results.get(operation)}\n` };
          }
        }));
        jest.doMock("node:fs", () => ({ lstatSync: () => stat }));
        jest.doMock("../package.json", () => ({
          dependencies: { expo, "expo-splash-screen": splash }
        }));
        ({ main } = require("../scripts/verify-recovered-interface-boundary.cjs"));
      });
      main({ baseSha });
    } finally {
      jest.dontMock("node:child_process");
      jest.dontMock("node:fs");
      jest.dontMock("../package.json");
    }
  }

  it("accepts the exact approved splash config with its ordinary staged and unstaged forms", () => {
    expect(() => runGuard()).not.toThrow();
    expect(() => runGuard({ index: `100644 ${preimage} 0\tapp.json` })).not.toThrow();
  });

  it("rejects an unrelated app config edit alongside the approved splash migration", () => {
    const changed = approvedConfig.replace('"name": "GrowPath"', '"name": "Other App"');
    expect(changed).not.toBe(approvedConfig);
    expect(() => runGuard({ contents: changed })).toThrow(/boundary violation:\n- app\.json/);
  });

  it("rejects different splash artwork even with the approved plugin and other values", () => {
    const changed = approvedConfig.replace(
      '"image": "./assets/icon-white.png"',
      '"image": "./assets/other.png"'
    );
    expect(changed).not.toBe(approvedConfig);
    expect(() => runGuard({ contents: changed })).toThrow(/boundary violation:\n- app\.json/);
  });

  it.each([
    ["a deleted app config", { stat: null }],
    ["an untracked app config", { unstagedDiff: "", untracked: "app.json", index: "" }],
    ["a symlink in the worktree", { stat: { isFile: () => false, mode: 0o120777 } }],
    ["an executable file in the worktree", { stat: { isFile: () => true, mode: 0o100755 } }],
    ["an executable index entry", { index: `100755 ${postimage} 0\tapp.json` }],
    ["a different staged blob hidden by a worktree copy", {
      unstagedDiff: "", index: `100644 ${"a".repeat(40)} 0\tapp.json`
    }]
  ])("rejects %s", (_name, fixture) => {
    expect(() => runGuard(fixture)).toThrow(/boundary violation:\n- app\.json/);
  });

  it.each([
    ["a different design reference", { baseSha: "302f5029ff824eee9ebf1627e249b25b6107fe29" }],
    ["a different Expo pin", { expo: "~58.1.1" }],
    ["a different splash plugin pin", { splash: "~58.0.14" }]
  ])("keeps the app config protected for %s", (_name, fixture) => {
    expect(() => runGuard(fixture)).toThrow(/boundary violation:\n- app\.json/);
  });
});
