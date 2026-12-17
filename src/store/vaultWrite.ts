/** What a write needs from the vault (Obsidian's in the plugin, in memory in tests). */
export interface VaultOps {
  /** Whether the vault lists a file at `path`. */
  hasFile(path: string): boolean;
  /** Whether anything (file or folder) is at `path`. */
  exists(path: string): Promise<boolean>;
  /** Create a folder; like Obsidian's, throws if something is already there. */
  createFolder(path: string): Promise<void>;
  /** Create a file; like Obsidian's, throws if something is already there. */
  create(path: string, data: string): Promise<void>;
  /** Replace an existing file's contents. */
  modify(path: string, data: string): Promise<void>;
}

/**
 * Create or replace the file at `path`, creating its parent folders.
 *
 * Other saves can make the same folder or file between our check and our create: a new paper's annotations and ink
 * are saved together when its view closes, an area's image goes into the same folder, and a paper reopened while it
 * saves can save it again. Obsidian then throws "already exists". That isn't a failure: the folder is there to use, and
 * the file is replaced with ours. Anything else, or a path still missing after the error, fails the write.
 */
export async function writeFile(ops: VaultOps, path: string, data: string): Promise<void> {
  if (ops.hasFile(path)) {
    await ops.modify(path, data);
    return;
  }
  const parents = path.split("/").slice(0, -1).filter(Boolean);
  for (let i = 1; i <= parents.length; i++) await ensureFolder(ops, parents.slice(0, i).join("/"));
  try {
    await ops.create(path, data);
  } catch (e) {
    if (!(await ops.exists(path))) throw e;
    await ops.modify(path, data);
  }
}

async function ensureFolder(ops: VaultOps, folder: string): Promise<void> {
  if (await ops.exists(folder)) return;
  try {
    await ops.createFolder(folder);
  } catch (e) {
    if (!(await ops.exists(folder))) throw e;
  }
}
