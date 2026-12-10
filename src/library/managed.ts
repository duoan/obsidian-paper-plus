/**
 * Managed blocks: the parts of a paper note the plugin may rewrite, between `%% pp:begin <name> %%`
 * and `%% pp:end %%` lines. Everything outside them belongs to the user.
 */

const begin = (name: string): string => `%% pp:begin ${name} %%`;
const END = "%% pp:end %%";
const ANY_BEGIN = "\n%% pp:begin ";

/**
 * Where the block's content starts and ends (exclusive of the marker lines), or null. A block whose
 * end marker is gone has no end: the next end marker after another block's begin belongs to that block.
 */
function locate(text: string, name: string): { from: number; to: number } | null {
  const marker = begin(name);
  let at = -1;
  for (let i = text.indexOf(marker); i >= 0; i = text.indexOf(marker, i + 1)) {
    const lineStart = i === 0 || text[i - 1] === "\n";
    const lineEnd = i + marker.length === text.length || text[i + marker.length] === "\n";
    if (lineStart && lineEnd) {
      at = i;
      break;
    }
  }
  if (at < 0) return null;
  const from = at + marker.length + 1;
  const end = text.indexOf(`\n${END}`, from - 1);
  if (end < 0) return null;
  const nextBegin = text.indexOf(ANY_BEGIN, from - 1);
  if (nextBegin >= 0 && nextBegin < end) return null;
  return { from, to: Math.max(from, end + 1) };
}

/** Whether the named block is intact, absent, or has a begin marker without its end (left alone). */
export function managedBlockState(text: string, name: string): "ok" | "missing" | "broken" {
  if (locate(text, name)) return "ok";
  return text.includes(begin(name)) ? "broken" : "missing";
}

/** The text inside a managed block, without its surrounding newlines; null if there is none. */
export function readManagedBlock(text: string, name: string): string | null {
  const at = locate(text, name);
  return at ? text.slice(at.from, at.to).replace(/\n$/, "") : null;
}

/**
 * Put `content` into the named block. A missing block is appended under `## heading` when a fallback
 * is given (and otherwise nothing changes); a block whose end marker is missing is left alone, since
 * we can't tell where the user's text starts.
 */
export function replaceManagedBlock(text: string, name: string, content: string, fallback?: { heading: string }): string {
  const body = content.replace(/\n+$/, "");
  const at = locate(text, name);
  if (at) return `${text.slice(0, at.from)}${body}\n${text.slice(at.to)}`;
  if (!fallback || text.includes(begin(name))) return text;
  const sep = text.endsWith("\n") ? "" : "\n";
  return `${text}${sep}\n## ${fallback.heading}\n\n${begin(name)}\n${body}\n${END}\n`;
}
