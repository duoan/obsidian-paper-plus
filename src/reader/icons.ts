import { setIcon } from "obsidian";

type Shape = [tag: "path" | "rect" | "circle", attr: Record<string, string>];

/** Paper+'s own icons, drawn the way Obsidian draws its Lucide icons: 24×24, stroked, round ends. */
const ICONS: Record<string, Shape[]> = {
  // A laser pointer as note apps draw theirs (Notability, GoodNotes): the pointer with its button, the beam, the dot.
  "pp-laser-pointer": [
    ["rect", { x: "9", y: "5.5", width: "13", height: "6", rx: "3", transform: "rotate(-45 15.5 8.5)" }],
    ["path", { d: "M17.6 6.4h.01" }],
    ["path", { d: "M10.9 13.1 7.3 16.7" }],
    ["circle", { cx: "5.5", cy: "18.5", r: "2.5" }],
  ],
  // Line widths, thin to thick, for the pen and highlighter.
  "pp-width-thin": [["path", { d: "M4 12h16", "stroke-width": "1.5" }]],
  "pp-width-medium": [["path", { d: "M4 12h16", "stroke-width": "3" }]],
  "pp-width-thick": [["path", { d: "M4 12h16", "stroke-width": "5" }]],
};

/** Like Obsidian's setIcon, also knowing Paper+'s own icons (ids starting "pp-"). */
export function setToolIcon(el: HTMLElement, id: string): void {
  const shapes = ICONS[id];
  if (!shapes) {
    setIcon(el, id);
    return;
  }
  el.empty();
  const svg = el.createSvg("svg", {
    cls: ["svg-icon", id],
    attr: {
      width: "24",
      height: "24",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
  });
  for (const [tag, attr] of shapes) svg.createSvg(tag, { attr });
}
