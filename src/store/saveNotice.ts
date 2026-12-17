/** How a save notice names a paper: its PDF's name, or its key while no view has said which PDF it is. */
export function paperName(key: string, pdfPath: string): string {
  const name = pdfPath.slice(pdfPath.lastIndexOf("/") + 1).replace(/\.pdf$/i, "");
  return name || key;
}

/** A save error for a notice: quoted paths shortened to their file name (the console has the whole error). */
export function noticeError(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  return message.replace(/'[^']*\/([^/']+)'/g, "'$1'");
}
