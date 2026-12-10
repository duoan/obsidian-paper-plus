/** A record in a per-device log. The newest `ts` per id wins when logs are merged. */
export interface LogRecord {
  id: string;
  ts: number;
  deleted?: boolean;
}

export type LogKind = "annotations" | "ink";

/** Newest record per id across all logs; ties go to the larger JSON so every device picks the same one. */
export function mergeRecords<T extends LogRecord>(lists: T[][]): Map<string, T> {
  const merged = new Map<string, T>();
  for (const list of lists) {
    for (const rec of list) {
      const current = merged.get(rec.id);
      if (!current || rec.ts > current.ts || (rec.ts === current.ts && JSON.stringify(rec) > JSON.stringify(current))) {
        merged.set(rec.id, rec);
      }
    }
  }
  return merged;
}

export function liveRecords<T extends LogRecord>(merged: Map<string, T>): T[] {
  return [...merged.values()].filter((r) => !r.deleted);
}

/** A timestamp newer than `prev`, so an edit wins even over a peer whose clock runs ahead. */
export function nextTs(prev?: { ts: number }, now = Date.now()): number {
  return prev ? Math.max(now, prev.ts + 1) : now;
}

/** 8 random base36 characters. */
export function newId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export function ownLogFileName(kind: LogKind, deviceId: string): string {
  return `${kind}.${deviceId}.md`;
}

/** An iCloud conflict copy of this device's own file, like `<kind>.<device> 2.md`. */
export function isOwnConflictCopy(name: string, kind: LogKind, deviceId: string): boolean {
  const prefix = `${kind}.${deviceId}`;
  if (!name.startsWith(prefix) || !name.endsWith(".md")) return false;
  const rest = name.slice(prefix.length, -3);
  return /^[ (]/.test(rest);
}

/** `<kind>.<device>.md`, including iCloud conflict copies like `<kind>.<device> 2.md`. */
export function isLogFileName(name: string, kind: LogKind): boolean {
  return name.startsWith(`${kind}.`) && name.endsWith(".md") && name.length > kind.length + 4;
}
