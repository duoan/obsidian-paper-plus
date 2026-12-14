import { expect, test } from "vitest";
import { missingPdfjsFeatures, pageFromState, staleLeaves, wheelZoomFactor, resizeAction, zoomOrigin } from "../src/reader/viewHelpers";

test("wheelZoomFactor: trackpad pinch deltas zoom smoothly, mouse-wheel notches are capped", () => {
  expect(wheelZoomFactor({ deltaY: 0, deltaMode: 0 })).toBe(1);
  expect(wheelZoomFactor({ deltaY: -10, deltaMode: 0 })).toBeCloseTo(Math.exp(0.1));
  expect(wheelZoomFactor({ deltaY: 10, deltaMode: 0 }) * wheelZoomFactor({ deltaY: -10, deltaMode: 0 })).toBeCloseTo(1);
  expect(wheelZoomFactor({ deltaY: 300, deltaMode: 0 })).toBe(0.8);
  expect(wheelZoomFactor({ deltaY: -300, deltaMode: 0 })).toBe(1.25);
  expect(wheelZoomFactor({ deltaY: -1, deltaMode: 1 })).toBeCloseTo(Math.exp(0.16)); // one line ≈ 16 px
});

test("staleLeaves: placeholder views need rebuilding, deferred (not yet loaded) tabs and live views don't", () => {
  const live = { view: { live: true }, isDeferred: false };
  const placeholder = { view: { live: false }, isDeferred: false };
  const deferred = { view: { live: false }, isDeferred: true };
  expect(staleLeaves([live, placeholder, deferred], (v) => (v as { live: boolean }).live)).toEqual([placeholder]);
});

test("pageFromState reads a saved page number, ignoring junk", () => {
  expect(pageFromState({ file: "a.pdf", page: 7 })).toBe(7);
  expect(pageFromState({ file: "a.pdf" })).toBeUndefined();
  expect(pageFromState({ page: "7" })).toBeUndefined();
  expect(pageFromState({ page: 0 })).toBeUndefined();
  expect(pageFromState(null)).toBeUndefined();
});

test("missingPdfjsFeatures lists the built-ins our pdf.js needs and this runtime lacks", () => {
  const all = missingPdfjsFeatures({});
  const runtime = (lacking: string[]): Record<string, unknown> => {
    const g: Record<string, unknown> = {};
    for (const name of all) {
      if (lacking.includes(name)) continue;
      const path = name.split(".");
      let at = g;
      for (const key of path.slice(0, -1)) at = (at[key] ??= {}) as Record<string, unknown>;
      at[path[path.length - 1] ?? ""] = () => undefined;
    }
    return g;
  };
  expect(missingPdfjsFeatures(runtime([]))).toEqual([]);
  expect(missingPdfjsFeatures(runtime(["Promise.try", "AbortSignal.any"]))).toEqual(["Promise.try", "AbortSignal.any"]);
});

test("resizeAction: a hidden view (no size) is left alone; fit modes re-fit, other scales just update", () => {
  expect(resizeAction("page-width", 0, 600)).toBe("skip");
  expect(resizeAction("page-width", 800, 0)).toBe("skip");
  expect(resizeAction("page-width", 800, 600)).toBe("refit");
  expect(resizeAction("page-fit", 800, 600)).toBe("refit");
  expect(resizeAction("1.25", 800, 600)).toBe("update");
});

test("zoomOrigin: a client point in the frame pdf.js anchors zoom in (container offset by its offsetTop/offsetLeft)", () => {
  expect(zoomOrigin([350, 250], { left: 300, top: 150 }, [0, 0])).toEqual([50, 100]);
  expect(zoomOrigin([350, 250], { left: 300, top: 150 }, [40, 10])).toEqual([60, 140]);
});
