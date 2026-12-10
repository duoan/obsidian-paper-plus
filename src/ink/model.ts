import type { LogRecord } from "../store/log";

export type InkTool = "pen" | "highlighter";

/** A freehand stroke in PDF user space of its page. Points are [x, y, pressure 0–1]. */
export interface Stroke extends LogRecord {
  page: number;
  tool: InkTool;
  color: string;
  /** Nominal width in PDF points. */
  width: number;
  opacity: number;
  points: Array<[number, number, number]>;
  created: number;
  author: string;
}
