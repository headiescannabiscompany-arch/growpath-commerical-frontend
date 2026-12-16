const fs = require("fs");
const path = require("path");

describe("personal navigation release surface", () => {
  const layout = fs.readFileSync(
    path.join(process.cwd(), "src/app/home/personal/(tabs)/_layout.tsx"),
    "utf8"
  );
  const more = fs.readFileSync(
    path.join(process.cwd(), "src/app/home/personal/(tabs)/more.tsx"),
    "utf8"
  );
  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const detailOptions =
    /options=\s*\{\s*(?:detailTabOptions\s*\}|\{[^}]*\.\.\.detailTabOptions\b)/;

  function screen(name) {
    const entry = layout.match(
      new RegExp(`<Tabs\\.Screen\\s+name="${escapeRegExp(name)}"[\\s\\S]*?\\/>`)
    );
    expect(entry).not.toBeNull();
    return entry[0];
  }

  test("keeps the compact personal destinations in the bottom tabs", () => {
    for (const name of ["index", "grows", "community", "discover", "more", "profile"]) {
      expect(screen(name)).not.toMatch(detailOptions);
    }
  });

  test("keeps contextual destinations out of primary bottom navigation", () => {
    for (const name of [
      "tools",
      "courses",
      "ai",
      "forum",
      "diagnose",
      "logs",
      "tasks",
      "field-studies/index",
      "field-studies/[studyId]"
    ]) {
      expect(screen(name)).toMatch(detailOptions);
    }
  });

  test("keeps overflow destinations reachable from More", () => {
    for (const href of [
      "/home/personal/tools",
      "/home/personal/diagnose",
      "/field-observations",
      "/courses?from=personal-more",
      "/videos?tab=library&from=personal-more",
      "/home/personal/grows",
      "/home/personal/tasks",
      "/home/personal/profile",
      "/account/mode"
    ]) {
      expect(more).toContain(`href: "${href}"`);
    }
  });
});
