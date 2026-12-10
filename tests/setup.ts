// Code under test uses window timers (as Obsidian's lint rules require); in node, window is the global object.
const g = globalThis as unknown as { window?: unknown };
g.window ??= globalThis;
