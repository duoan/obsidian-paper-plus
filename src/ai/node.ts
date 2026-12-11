/** Node's modules the local-agent summaries use (Paper+ is desktop only, where Obsidian has Node). */
export interface NodeModules {
  fs: typeof import("fs");
  os: typeof import("os");
  path: typeof import("path");
  childProcess: typeof import("child_process");
}

/** Loaded once when the plugin loads, by dynamic import() as Obsidian's guidelines ask for Node modules. */
export async function loadNodeModules(): Promise<NodeModules> {
  const [fs, os, path, childProcess] = await Promise.all([import("fs"), import("os"), import("path"), import("child_process")]);
  return { fs, os, path, childProcess };
}
