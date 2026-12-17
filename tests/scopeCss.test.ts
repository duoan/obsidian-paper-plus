import { expect, test } from "vitest";
import { scopeSelector } from "../scripts/scope";

test("scopeSelector: plugin rules go under .pp-view; modals and the scope itself stay as they are", () => {
  expect(scopeSelector(".pp-toolbar")).toBe(".pp-view .pp-toolbar");
  expect(scopeSelector(".pp-modal .setting-item")).toBe(".pp-modal .setting-item");
  expect(scopeSelector(".nav-folder.pp-hidden-folder")).toBe(".nav-folder.pp-hidden-folder");
  expect(scopeSelector(".pp-hidden-folder")).toBe(".pp-hidden-folder");
  expect(scopeSelector(".pp-view.is-dark .page")).toBe(".pp-view.is-dark .page");
  expect(scopeSelector("body")).toBe(".pp-view");
  expect(scopeSelector(":root")).toBe(".pp-view");
});

test("scopeSelector: Obsidian's body classes (phone, tablet, theme) stay in front of the scope, where they are in the page", () => {
  expect(scopeSelector(".is-phone .pp-toolbar")).toBe(".is-phone .pp-view .pp-toolbar");
  expect(scopeSelector(".is-mobile .pp-toolbar-button")).toBe(".is-mobile .pp-view .pp-toolbar-button");
  expect(scopeSelector(".theme-dark .pp-annot")).toBe(".theme-dark .pp-view .pp-annot");
});

test("scopeSelector: rules for Paper+'s settings page stay global, since it lives outside any view", () => {
  expect(scopeSelector(".pp-settings-palette .setting-item-name")).toBe(".pp-settings-palette .setting-item-name");
  expect(scopeSelector(".pp-settingsx")).toBe(".pp-view .pp-settingsx");
});
