interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const MARGIN = 8;
const GAP = 4;

/** Where a popover of `size` goes for a button at `anchor`, in `host` coordinates: under it, else above, inside the host. */
export function popoverPosition(anchor: { left: number; top: number; bottom: number }, host: Box, size: { width: number; height: number }): { left: number; top: number } {
  const left = Math.max(MARGIN, Math.min(anchor.left - host.left, host.width - size.width - MARGIN));
  const below = anchor.bottom - host.top + GAP;
  const top = below + size.height <= host.height - MARGIN ? below : anchor.top - host.top - size.height - GAP;
  return { left, top: Math.max(MARGIN, top) };
}
