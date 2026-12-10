import { expect, test } from "vitest";
import { makeDeviceId } from "../src/store/device";

test("makeDeviceId is platform plus 4 hex digits", () => {
  expect(makeDeviceId("mac", () => 0)).toBe("mac-0000");
  expect(makeDeviceId("ipad", () => 0.999999)).toBe("ipad-ffff");
  expect(makeDeviceId("mac", Math.random)).toMatch(/^[a-z]+-[0-9a-f]{4}$/);
});
