import { expect, test } from "vitest";
import { decideCitationClick, destFromHref, destPoint, dropInternalLinkTitles, hideLinkBorders } from "../src/citations/click";

const none = { meta: false, ctrl: false };
const mod = { meta: true, ctrl: false };

test("decideCitationClick: citations follow the setting, modifier flips it, other links always jump", () => {
  expect(decideCitationClick(false, none, "browser")).toBe("jump"); // figures/sections untouched
  expect(decideCitationClick(false, mod, "browser")).toBe("jump");
  expect(decideCitationClick(true, none, "browser")).toBe("browser");
  expect(decideCitationClick(true, mod, "browser")).toBe("jump");
  expect(decideCitationClick(true, none, "jump")).toBe("jump");
  expect(decideCitationClick(true, { meta: false, ctrl: true }, "jump")).toBe("browser");
});

test("destFromHref decodes named and explicit destinations from pdf.js link hrefs", () => {
  expect(destFromHref("#cite.vaswani2017")).toBe("cite.vaswani2017");
  expect(destFromHref("#" + encodeURIComponent(JSON.stringify([{ num: 5, gen: 0 }, { name: "XYZ" }, 72, 700, null])))).toEqual([
    { num: 5, gen: 0 },
    { name: "XYZ" },
    72,
    700,
    null,
  ]);
  // pdf.js uses escape(), which writes Latin-1 bytes that decodeURIComponent rejects
  expect(destFromHref("#cite.M%FCller2020")).toBe("cite.Müller2020");
  expect(destFromHref("https://example.com")).toBeNull();
  expect(destFromHref("#")).toBeNull();
  expect(destFromHref(null)).toBeNull();
});

test("destPoint reads the target point for each destination type", () => {
  const ref = { num: 1, gen: 0 };
  expect(destPoint([ref, { name: "XYZ" }, 72, 700, null])).toEqual({ left: 72, top: 700 });
  expect(destPoint([ref, { name: "XYZ" }, null, null, null])).toEqual({ left: null, top: null });
  expect(destPoint([ref, { name: "FitH" }, 500])).toEqual({ left: null, top: 500 });
  expect(destPoint([ref, { name: "FitBV" }, 40])).toEqual({ left: 40, top: null });
  expect(destPoint([ref, { name: "FitR" }, 10, 20, 300, 400])).toEqual({ left: 10, top: 400 });
  expect(destPoint([ref, { name: "Fit" }])).toEqual({ left: null, top: null });
});

/** Just enough of an <a> for dropInternalLinkTitles: its attributes. */
function anchor(attrs: Record<string, string>) {
  const map = new Map(Object.entries(attrs));
  return { map, getAttribute: (n: string) => map.get(n) ?? null, removeAttribute: (n: string) => void map.delete(n) };
}

test("links inside the PDF lose the title pdf.js copies from the link's own text, which would cover the citation card", () => {
  const cite = anchor({ href: "#cite.lepikhin2020gshard", title: "21" });
  const section = anchor({ href: "#section.3", title: "3" });
  const explicit = anchor({ href: "#%5B%7B%22num%22%3A12%7D%5D", title: "4" });
  expect(dropInternalLinkTitles([cite, section, explicit])).toBe(3);
  expect([cite, section, explicit].map((a) => a.map.has("title"))).toEqual([false, false, false]);
  expect(cite.map.get("href")).toBe("#cite.lepikhin2020gshard");
});

test("links that leave the PDF keep their URL tooltip", () => {
  const web = anchor({ href: "https://github.com/mistralai/mistral-src", title: "https://github.com/mistralai/mistral-src" });
  const untitled = anchor({ href: "#cite.x" });
  expect(dropInternalLinkTitles([web, untitled])).toBe(0);
  expect(web.map.get("title")).toBe("https://github.com/mistralai/mistral-src");
});

test("the coloured boxes LaTeX's hyperref draws around links (red, green, cyan) are not shown", () => {
  // pdf.js draws them as inline border styles. With the border style cleared it falls back to none: no border.
  // The community directory's scan rejects writing element.style directly, even to clear it, so this style changes
  // only through setCssStyles, which (as in Obsidian) writes each property onto the element's style.
  const section = (borderStyle: string, borderBottomStyle = "") => {
    const css: Record<string, string> = { borderWidth: "1px", borderStyle, borderBottomStyle };
    const style = new Proxy(css, {
      set: () => {
        throw new Error("element.style written directly");
      },
    });
    const setCssStyles = (props: Record<string, string>): void => void Object.assign(css, props);
    return { style, setCssStyles } as unknown as Pick<HTMLElement, "style" | "setCssStyles">;
  };
  const solid = section("solid");
  const dashed = section("dashed");
  const underline = section("", "solid");
  const plain = section("");
  hideLinkBorders([solid, dashed, underline, plain]);
  expect([solid, dashed, underline, plain].map((s) => [s.style.borderStyle, s.style.borderBottomStyle])).toEqual([
    ["", ""],
    ["", ""],
    ["", ""],
    ["", ""],
  ]);
});
