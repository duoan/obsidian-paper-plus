import { expect, test } from "vitest";
import { decideCitationClick, destFromHref, destPoint } from "../src/citations/click";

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
