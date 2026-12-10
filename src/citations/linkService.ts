import type { PDFLinkService } from "pdfjs-dist/web/pdf_viewer.mjs";
import type { Dest } from "./click";

export interface CitationLinkService extends PDFLinkService {
  /** The plain pdf.js jump, bypassing the citation hook (used by outline, Back and "Go to reference"). */
  goToDestinationDirect(dest: Dest): Promise<void>;
}

type LinkServiceOptions = ConstructorParameters<typeof PDFLinkService>[0];

/**
 * A PDFLinkService whose goToDestination — what pdf.js calls when an internal link is clicked —
 * asks `onDestination` first; when it returns true the click is handled and pdf.js doesn't jump.
 */
export function createCitationLinkService(
  Base: typeof PDFLinkService,
  onDestination: (dest: Dest) => boolean,
): new (options?: LinkServiceOptions) => CitationLinkService {
  return class extends Base implements CitationLinkService {
    async goToDestination(dest: Dest): Promise<void> {
      if (onDestination(dest)) return;
      return super.goToDestination(dest);
    }

    goToDestinationDirect(dest: Dest): Promise<void> {
      return super.goToDestination(dest);
    }
  };
}
