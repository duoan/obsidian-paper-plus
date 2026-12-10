export interface OutlineRow {
  title: string;
  dest: string | unknown[] | null;
  depth: number;
}

export interface OutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items: OutlineNode[];
}

/** Depth-first list of a pdf.js outline (`doc.getOutline()`), for a flat sidebar. */
export function flattenOutline(nodes: OutlineNode[] | null): OutlineRow[] {
  const rows: OutlineRow[] = [];
  const walk = (list: OutlineNode[], depth: number) => {
    for (const node of list) {
      rows.push({ title: node.title, dest: node.dest, depth });
      if (node.items?.length) walk(node.items, depth + 1);
    }
  };
  if (nodes) walk(nodes, 0);
  return rows;
}
