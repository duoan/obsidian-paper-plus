import { yamlString } from "../library/noteTemplate";
import type { Stroke } from "./model";

const FENCE = "```";
const round = (v: number): number => Math.round(v * 100) / 100;

function compact(s: Stroke): Stroke {
  if (s.deleted) return { id: s.id, ts: s.ts, deleted: true } as Stroke;
  return { ...s, points: s.points.map(([x, y, p]) => [round(x), round(y), round(p)]) };
}

function order(a: Stroke, b: Stroke): number {
  if (!!a.deleted !== !!b.deleted) return a.deleted ? 1 : -1;
  if (a.deleted) return a.id.localeCompare(b.id);
  return a.page - b.page || a.created - b.created || a.id.localeCompare(b.id);
}

/** This device's ink log: frontmatter, a sentence, and one JSON stroke per line in a pp-ink block. */
export function encodeInk(records: Stroke[], ctx: { paperKey: string; deviceId: string }): string {
  const lines = [...records].sort(order).map((s) => JSON.stringify(compact(s)));
  return [
    "---",
    "pp-data: ink",
    `pp-key: ${yamlString(ctx.paperKey)}`,
    `device: ${ctx.deviceId}`,
    "---",
    "",
    "Pen strokes written by Paper Plus on one device. Draw and erase them in the PDF.",
    "",
    FENCE + "pp-ink",
    ...lines,
    FENCE,
    "",
  ].join("\n");
}

function isPoint(p: unknown): p is [number, number, number] {
  return Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === "number" && Number.isFinite(v));
}

function valid(r: unknown): r is Stroke {
  const s = r as Partial<Stroke> | null;
  if (!s || typeof s.id !== "string" || !s.id || typeof s.ts !== "number") return false;
  if (s.deleted) return true;
  return typeof s.page === "number" && (s.tool === "pen" || s.tool === "highlighter") && Array.isArray(s.points) && s.points.length > 0 && s.points.every(isPoint);
}

/** Strokes from the first pp-ink block; malformed lines are skipped. */
export function decodeInk(text: string): Stroke[] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.trim() === FENCE + "pp-ink");
  if (start < 0) return [];
  const out: Stroke[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (line === FENCE) break;
    if (!line) continue;
    try {
      const r: unknown = JSON.parse(line);
      if (valid(r)) out.push(r.deleted ? ({ id: r.id, ts: r.ts, deleted: true } as Stroke) : r);
    } catch {
      // skip a damaged line, keep the rest
    }
  }
  return out;
}
