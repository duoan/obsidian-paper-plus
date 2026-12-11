import { Notice } from "obsidian";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type PaperPlusPlugin from "../main";
import { obsidianHttp, type Http } from "../net/http";
import { identifyDocument } from "../reader/identify";
import type { PaperView } from "../reader/PaperView";
import { S } from "../strings";
import { parseBibliography } from "./bibliography";
import { decideCitationClick, destPoint, dropInternalLinkTitles, hideLinkBorders, type Dest } from "./click";
import { classifyNamedDest, destNames, findReferencesRegion, isCitationDestName, isInReferencesRegion, type RefRegion } from "./detect";
import { extractEntry } from "./extract";
import { LinkPreview } from "./preview";
import { CitationResolver, type ResolvedCitation } from "./resolve";
import { TextCitations, type TextBibliography } from "./textLinks";
import { toItems, type TextItemLite } from "./types";

/** How many trailing pages are searched for the References heading. */
const HEADING_SEARCH_PAGES = 15;
/** How many pages are searched for a link into the reference list before deciding the PDF has none. */
const LINK_SEARCH_PAGES = 100;
/** A pointer press this recent supplies the modifier keys for a link click. */
const MODIFIER_WINDOW_MS = 500;
const TITLED_LINKS = ".annotationLayer .linkAnnotation > a[title]";
const LINKS = ".annotationLayer .linkAnnotation";

interface Target {
  page: number;
  left: number | null;
  top: number | null;
}

/**
 * Decides what an internal link click does (open the cited paper in the browser, or jump) and
 * turns citation destinations into reference entries and resolved URLs. One per PaperView; caches
 * are per document and dropped by `reset()`.
 */
export class CitationController {
  /** Replaceable for tests and debugging. */
  http: Http = obsidianHttp();

  private mods = { meta: false, ctrl: false, t: 0 };
  private doc: PDFDocumentProxy | null = null;
  private region: Promise<RefRegion | null> | null = null;
  private citeNames: Promise<boolean> | null = null;
  private readonly pageItems = new Map<number, Promise<TextItemLite[]>>();
  private readonly entries = new Map<string, Promise<string | null>>();
  private readonly resolved = new Map<string, Promise<ResolvedCitation | null>>();
  private resolver: Promise<CitationResolver> | null = null;
  private textBib: Promise<TextBibliography | null> | null = null;
  private readonly preview: LinkPreview;
  private readonly textCites: TextCitations;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
  ) {
    const remember = (e: MouseEvent): void => {
      this.mods = { meta: e.metaKey, ctrl: e.ctrlKey, t: Date.now() };
    };
    // Capture phase: runs before pdf.js's own onclick on the link element.
    view.registerDomEvent(view.container, "pointerdown", remember, { capture: true });
    view.registerDomEvent(view.container, "click", remember, { capture: true });
    // Links look plain, as in a browser's PDF viewer: no "21" tooltip (pdf.js titles every internal link with its own
    // text) and no coloured hyperref boxes around them.
    const plainLinks = (root: ParentNode): void => {
      dropInternalLinkTitles(root.querySelectorAll(TITLED_LINKS));
      hideLinkBorders(root.querySelectorAll<HTMLElement>(LINKS));
    };
    plainLinks(view.container);
    const onLinks = ({ source }: { source: { div: HTMLElement } }): void => plainLinks(source.div);
    view.eventBus.on("annotationlayerrendered", onLinks);
    view.register(() => view.eventBus.off("annotationlayerrendered", onLinks));
    this.preview = new LinkPreview(view, plugin, (dest) => this.target(dest));
    this.textCites = new TextCitations(view, () => this.textBibliography(), (dest) => {
      this.handleDestination(dest);
    });
  }

  /** Forget everything about the previous document. */
  reset(doc: PDFDocumentProxy | null = null): void {
    this.preview.reset();
    this.doc = doc;
    this.region = null;
    this.citeNames = null;
    this.pageItems.clear();
    this.entries.clear();
    this.resolved.clear();
    this.resolver = null;
    this.textBib = null;
    this.textCites.reset();
  }

  /** Whether a destination points into the reference list. */
  async isCitation(dest: Dest): Promise<boolean> {
    if (typeof dest === "string") {
      const kind = classifyNamedDest(dest, await this.hasCiteNames());
      if (kind !== "unknown") return kind === "citation";
    }
    const target = await this.target(dest);
    if (!target) return false;
    const [region, size] = await Promise.all([this.referencesRegion(), this.pageSize(target.page)]);
    return isInReferencesRegion({ page: target.page, y: target.top ?? size.height, x: target.left }, region, size.width);
  }

  /**
   * For a PDF whose citations aren't links (no cite.* names, no link into the reference list): the list read from its
   * text, to put links on the citations. Null when the PDF has its own links or no list is found.
   */
  textBibliography(): Promise<TextBibliography | null> {
    const doc = this.doc;
    this.textBib ??= (async () => {
      if (!doc || (await this.hasCiteNames()) || (await this.hasCitationLinks())) return null;
      const region = await this.referencesRegion();
      if (!region) return null;
      const pages: TextItemLite[][] = Array.from({ length: doc.numPages }, () => []);
      const widths: number[] = Array.from({ length: doc.numPages }, () => 612);
      for (let p = region.start.page; p <= (region.end?.page ?? doc.numPages); p++) {
        pages[p - 1] = await this.itemsOf(p);
        widths[p - 1] = (await this.pageSize(p)).width;
      }
      const bib = parseBibliography(pages, region, widths);
      return bib ? { bib, region } : null;
    })().catch((e: unknown) => {
      if (this.doc === doc) console.warn("Paper+: reading the reference list failed", e); // else: closed while reading
      return null;
    });
    return this.textBib;
  }

  /** Whether any internal link (in the first pages) points into the reference list. */
  private async hasCitationLinks(): Promise<boolean> {
    const doc = this.requireDoc();
    for (let p = 1; p <= Math.min(doc.numPages, LINK_SEARCH_PAGES); p++) {
      const annotations = (await (await doc.getPage(p)).getAnnotations()) as Array<{ subtype?: string; dest?: Dest | null }>;
      for (const a of annotations) {
        if (a.subtype === "Link" && a.dest && (await this.isCitation(a.dest).catch(() => false))) return true;
      }
    }
    return false;
  }

  /** Whether the document names its citation destinations cite.* (hyperref/natbib). */
  private hasCiteNames(): Promise<boolean> {
    this.citeNames ??= this.requireDoc()
      .getDestinations()
      .then((dests) => destNames(dests).some(isCitationDestName))
      .catch(() => false);
    return this.citeNames;
  }

  /** The reference entry text a citation destination points at. */
  entryFor(dest: Dest): Promise<string | null> {
    const key = JSON.stringify(dest);
    let entry = this.entries.get(key);
    if (!entry) {
      entry = this.loadEntry(dest).catch(() => null);
      this.entries.set(key, entry);
    }
    return entry;
  }

  /** Resolve a citation destination to a URL (and metadata when available). Degraded answers aren't kept. */
  resolve(dest: Dest): Promise<ResolvedCitation | null> {
    const key = JSON.stringify(dest);
    let result = this.resolved.get(key);
    if (!result) {
      const pending = this.loadResolved(dest).catch(() => null);
      this.resolved.set(key, pending);
      void pending.then((resolved) => {
        if ((!resolved || resolved.degraded) && this.resolved.get(key) === pending) this.resolved.delete(key);
      });
      result = pending;
    }
    return result;
  }

  /** Link-service hook: always claims the click, then decides asynchronously whether to jump or open. */
  handleDestination(dest: Dest): boolean {
    const recent = Date.now() - this.mods.t < MODIFIER_WINDOW_MS;
    const mods = recent ? this.mods : { meta: false, ctrl: false };
    this.mods = { meta: false, ctrl: false, t: 0 };
    void this.route(dest, mods);
    return true;
  }

  /** Open the cited paper in the system browser; falls back to jumping if nothing resolves. */
  async openInBrowser(dest: Dest): Promise<void> {
    // Shown only if the lookup is slow, and kept until it finishes (up to the resolver's deadline).
    let notice: Notice | null = null;
    const slow = window.setTimeout(() => {
      notice = new Notice(S.citationResolving, 0);
    }, 600);
    let resolved: ResolvedCitation | null = null;
    try {
      resolved = await this.resolve(dest);
    } finally {
      window.clearTimeout(slow);
      (notice as Notice | null)?.hide();
    }
    if (resolved) window.open(resolved.url, "_blank");
    else this.view.jumpTo(dest);
  }

  private async route(dest: Dest, mods: { meta: boolean; ctrl: boolean }): Promise<void> {
    let citation = false;
    try {
      citation = await this.isCitation(dest);
    } catch (e) {
      console.warn("Paper+: citation check failed", e);
    }
    if (decideCitationClick(citation, mods, this.plugin.settings.citationClick) === "jump") this.view.jumpTo(dest);
    else await this.openInBrowser(dest);
  }

  private async loadEntry(dest: Dest): Promise<string | null> {
    const target = await this.target(dest);
    if (!target) return null;
    const [items, size] = await Promise.all([this.itemsOf(target.page), this.pageSize(target.page)]);
    const entry = extractEntry(items, target.left ?? 0, target.top ?? size.height, size.width);
    return entry || null;
  }

  private async loadResolved(dest: Dest): Promise<ResolvedCitation | null> {
    const entry = await this.entryFor(dest);
    if (!entry) return null;
    return (await this.getResolver()).resolve(entry);
  }

  private getResolver(): Promise<CitationResolver> {
    this.resolver ??= this.createResolver();
    return this.resolver;
  }

  private async createResolver(): Promise<CitationResolver> {
    const paper = await identifyDocument(this.requireDoc(), this.view.file?.name ?? "");
    const secretName = this.plugin.settings.s2ApiKeySecret;
    const apiKey = secretName ? (this.plugin.app.secretStorage.getSecret(secretName) ?? undefined) : undefined;
    return new CitationResolver(this.http, paper, apiKey);
  }

  private requireDoc(): PDFDocumentProxy {
    if (!this.doc) throw new Error("No document");
    return this.doc;
  }

  /** Page number and point of a named or explicit destination. */
  private async target(dest: Dest): Promise<Target | null> {
    const doc = this.requireDoc();
    const explicit = typeof dest === "string" ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(explicit)) return null;
    const ref: unknown = explicit[0];
    let page: number;
    if (typeof ref === "number" && Number.isInteger(ref)) page = ref + 1;
    else if (ref && typeof ref === "object") page = (await doc.getPageIndex(ref as { num: number; gen: number })) + 1;
    else return null;
    return { page, ...destPoint(explicit) };
  }

  private referencesRegion(): Promise<RefRegion | null> {
    this.region ??= (async () => {
      const doc = this.requireDoc();
      const first = Math.max(1, doc.numPages - HEADING_SEARCH_PAGES + 1);
      const pages: TextItemLite[][] = Array.from({ length: doc.numPages }, () => []);
      for (let p = first; p <= doc.numPages; p++) pages[p - 1] = await this.itemsOf(p);
      return findReferencesRegion(pages);
    })().catch(() => null);
    return this.region;
  }

  private itemsOf(page: number): Promise<TextItemLite[]> {
    let items = this.pageItems.get(page);
    if (!items) {
      const doc = this.requireDoc();
      items = doc.getPage(page).then(async (p) => toItems(await p.getTextContent()));
      this.pageItems.set(page, items);
    }
    return items;
  }

  private async pageSize(page: number): Promise<{ width: number; height: number }> {
    const p = await this.requireDoc().getPage(page);
    const [x0 = 0, y0 = 0, x1 = 612, y1 = 792] = p.view;
    return { width: x1 - x0, height: y1 - y0 };
  }
}
