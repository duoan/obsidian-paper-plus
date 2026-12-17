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
  /** An existing file's contents, listed by the vault or not. */
  read(path: string): Promise<string>;
}

/**
 * Create or replace the file at `path`, creating its parent folders.
 *
 * Other saves can make the same folder between our check and our create: a new paper's annotations and ink are saved
 * together when its view closes, and an area's image goes into the same folder. Obsidian then throws "already exists".
 * That isn't a failure: the folder is there to use.
 *
 * A file is different: one found on disk only when we create it (iCloud putting it back before the vault lists it) has
 * contents we never read, so it is never overwritten as it is. With `merge`, its contents are merged into ours and
 * that is written; without, the write fails. Anything else, or a path still missing after the error, fails the write.
 */
export async function writeFile(ops: VaultOps, path: string, data: string, merge?: (existing: string) => string): Promise<void> {
  if (ops.hasFile(path)) {
    await ops.modify(path, data);
    return;
  }
  const parents = path.split("/").slice(0, -1).filter(Boolean);
  for (let i = 1; i <= parents.length; i++) await ensureFolder(ops, parents.slice(0, i).join("/"));
  try {
    await ops.create(path, data);
  } catch (e) {
    if (!merge || !(await ops.exists(path))) throw e;
    await ops.modify(path, merge(await ops.read(path)));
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
