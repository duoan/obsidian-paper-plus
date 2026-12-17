// How build-css.mjs scopes a CSS selector to the reader, so Obsidian's built-in PDF viewer (which
// also uses pdf.js class names) is untouched.

export const SCOPE = ".pp-view";

/** Classes Obsidian puts on <body>: a rule that starts with one keeps it in front of the scope. */
const BODY_CLASS = /^\.(is-phone|is-mobile|is-tablet|is-ios|is-android|theme-dark|theme-light)(?![\w-])\s*/;

export function scopeSelector(selector: string, scope = SCOPE): string {
  if (selector.startsWith(scope) && !/^[\w-]/.test(selector.slice(scope.length))) return selector;
  // Our modals live outside any view; their rules start with .pp-modal and stay global.
  if (/^\.pp-modal(?![\w-])/.test(selector)) return selector;
  // Paper+'s settings page is outside any view too; its rules start with a .pp-settings… class.
  if (/^\.pp-settings(?:-[\w-]+)?(?![\w-])/.test(selector)) return selector;
  // The data folder's entry in Obsidian's file list is hidden by a class on it, outside any view.
  if (/^[^\s>+~]*\.pp-hidden-folder(?![\w-])/.test(selector)) return selector;
  if (selector === ":root" || selector === "html" || selector === "body") return scope;
  if (/^(:root|html|body)\b/.test(selector)) return scope + selector.replace(/^(:root|html|body)/, "");
  const body = BODY_CLASS.exec(selector);
  if (body) return `${body[0].trim()} ${scope} ${selector.slice(body[0].length)}`;
  return `${scope} ${selector}`;
}
