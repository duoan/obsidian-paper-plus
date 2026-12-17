import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []));

// iOS before 16.4 can't parse a regex lookbehind; one built at load time stops Paper+ from loading at all. Lint only
// catches regex literals, so this also checks patterns written as strings for new RegExp().
test("no regex lookbehind anywhere in the plugin's source, literal or in a string", () => {
  const hits = files("src").flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .flatMap((line, i) => (/\(\?<[=!]/.test(line) ? [`${f}:${i + 1}`] : [])),
  );
  expect(hits).toEqual([]);
});
