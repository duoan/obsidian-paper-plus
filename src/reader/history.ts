/** A position in the document: the page at the top of the viewport and how far down that page it is (0–1). */
export interface ViewLocation {
  page: number;
  yRatio: number;
}

/** In-document back/forward stack for link jumps (like a browser's, bounded). */
export class NavigationHistory {
  private backStack: ViewLocation[] = [];
  private forwardStack: ViewLocation[] = [];

  constructor(private readonly capacity = 50) {}

  push(loc: ViewLocation): void {
    this.backStack.push(loc);
    this.trim();
    this.forwardStack = [];
  }

  back(current: ViewLocation): ViewLocation | null {
    const loc = this.backStack.pop();
    if (!loc) return null;
    this.forwardStack.push(current);
    return loc;
  }

  forward(current: ViewLocation): ViewLocation | null {
    const loc = this.forwardStack.pop();
    if (!loc) return null;
    this.backStack.push(current);
    this.trim();
    return loc;
  }

  clear(): void {
    this.backStack = [];
    this.forwardStack = [];
  }

  get canBack(): boolean {
    return this.backStack.length > 0;
  }

  get canForward(): boolean {
    return this.forwardStack.length > 0;
  }

  private trim(): void {
    while (this.backStack.length > this.capacity) this.backStack.shift();
  }
}
