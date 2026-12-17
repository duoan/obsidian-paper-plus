import { expect, test } from "vitest";
import { AreaImageJobs, type ImageFiles, type ImageView } from "../src/annotations/areaImageJobs";
import type { Annotation } from "../src/annotations/model";

const PATH = "Papers/_data/k/images/a1.png";
const PNG = new ArrayBuffer(8);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The vault as Obsidian behaves: a new file is listed a moment after it's on disk, and creating it again throws. */
function vault() {
  const listed = new Map<string, ArrayBuffer>();
  const onDisk = new Set<string>();
  const files: ImageFiles = {
    has: (p) => listed.has(p),
    async write(p, png) {
      if (listed.has(p)) {
        listed.set(p, png);
        return;
      }
      if (onDisk.has(p)) throw new Error("File already exists.");
      onDisk.add(p);
      await tick();
      listed.set(p, png);
    },
    trash: (p) => {
      listed.delete(p);
      onDisk.delete(p);
      return Promise.resolve();
    },
  };
  return { files, listed };
}

const area = (id: string): Annotation => ({ id, ts: 1, kind: "image", page: 1, rects: [[10, 10, 50, 50]], color: "#2ea8e5", created: 1, author: "mac-aaaa" });

/** A PDF view showing paper "k"; its cuts finish when the test says so. Views of one paper share its areas. */
function view(areas: Map<string, Annotation>) {
  let shown: { key: string; doc: object } | null = { key: "k", doc: {} };
  const cuts: { resolve: (png: ArrayBuffer) => void; reject: (e: Error) => void }[] = [];
  const saved: string[] = [];
  const failures: unknown[] = [];
  const v: ImageView<object> = {
    showing: () => shown,
    area: (key, id) => (shown?.key === key ? areas.get(id) : undefined),
    cut: () => new Promise<ArrayBuffer>((resolve, reject) => cuts.push({ resolve, reject })),
    saved: (a) => saved.push(a.id),
    failed: (e) => failures.push(e),
  };
  return { v, cuts, saved, failures, show: (s: { key: string; doc: object } | null) => (shown = s) };
}

test("a second pane opening while the first still cuts an area's image waits for it: one cut, no failure", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files); // the plugin's, shared by every view
  const areas = new Map([["a1", area("a1")]]);
  const first = view(areas);
  const second = view(areas);
  const made = jobs.save(first.v, "k", "a1", PATH, false); // the area was just made in the first pane
  await tick();
  const opened = jobs.save(second.v, "k", "a1", PATH, false); // the second pane opens: missing images get cut
  await tick();
  first.cuts[0]!.resolve(PNG);
  await tick(); // the first pane's file is on disk, not listed yet...
  for (const c of second.cuts) c.resolve(PNG); // ...when a cut of the second pane would finish
  await Promise.all([made, opened]);
  expect(first.failures).toEqual([]);
  expect(second.failures).toEqual([]);
  expect(second.cuts).toHaveLength(0);
  expect(first.saved).toEqual(["a1"]);
  expect(listed.has(PATH)).toBe(true);
});

test("an image that's there isn't cut again, unless it's replaced after a move", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files);
  const one = view(new Map([["a1", area("a1")]]));
  listed.set(PATH, new ArrayBuffer(1));
  await jobs.save(one.v, "k", "a1", PATH, false);
  expect(one.cuts).toHaveLength(0);
  const moved = jobs.save(one.v, "k", "a1", PATH, true);
  await tick();
  one.cuts[0]!.resolve(PNG);
  await moved;
  expect(listed.get(PATH)).toBe(PNG);
  expect(one.saved).toEqual(["a1"]);
});

test("an area deleted while its image was cut leaves no image behind", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files);
  const areas = new Map([["a1", area("a1")]]);
  const one = view(areas);
  const job = jobs.save(one.v, "k", "a1", PATH, false);
  await tick();
  areas.delete("a1");
  one.cuts[0]!.resolve(PNG);
  await job;
  expect(listed.has(PATH)).toBe(false);
  expect(one.saved).toEqual([]);
});

test("a trash waits for the image's write, and is skipped when the area is back by then", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files);
  const areas = new Map([["a1", area("a1")]]);
  const one = view(areas);
  const write = jobs.save(one.v, "k", "a1", PATH, false);
  const trash = jobs.trash(one.v, "k", "a1", PATH); // undo, then redo at once: the area is back
  await tick();
  one.cuts[0]!.resolve(PNG);
  await Promise.all([write, trash]);
  expect(listed.has(PATH)).toBe(true);
  areas.delete("a1");
  await jobs.trash(one.v, "k", "a1", PATH);
  expect(listed.has(PATH)).toBe(false);
});

test("switching to another PDF while an area's image is cut is no failure: its document was closed", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files);
  const one = view(new Map([["a1", area("a1")]]));
  const job = jobs.save(one.v, "k", "a1", PATH, false);
  await tick();
  one.show({ key: "other", doc: {} }); // the view opened another PDF and destroyed this one's document...
  one.cuts[0]!.reject(new Error("Worker was destroyed")); // ...so the render fails
  await job;
  expect(one.failures).toEqual([]);
  expect(listed.has(PATH)).toBe(false); // cut again when the paper next opens here
});

test("closing the tab, or reopening the same paper, while an image is cut is no failure either", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs(files);
  const areas = new Map([["a1", area("a1")]]);
  const closed = view(areas);
  const reopened = view(areas);
  const jobs1 = [jobs.save(closed.v, "k", "a1", PATH, false), jobs.save(reopened.v, "k", "a1", "Papers/_data/k/images/b.png", false)];
  await tick();
  closed.show(null);
  reopened.show({ key: "k", doc: {} }); // the same paper, opened again: a new document
  closed.cuts[0]!.reject(new Error("Worker was destroyed"));
  reopened.cuts[0]!.reject(new Error("Worker was destroyed"));
  await Promise.all(jobs1);
  expect(closed.failures).toEqual([]);
  expect(reopened.failures).toEqual([]);
});

test("a cut that fails while its view still shows the document is reported", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs(files);
  const one = view(new Map([["a1", area("a1")]]));
  const job = jobs.save(one.v, "k", "a1", PATH, false);
  await tick();
  one.cuts[0]!.reject(new Error("bad page"));
  await job;
  expect(one.failures).toHaveLength(1);
});

test("a save the vault refuses is reported", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs({ ...files, write: () => Promise.reject(new Error("disk full")) });
  const one = view(new Map([["a1", area("a1")]]));
  const job = jobs.save(one.v, "k", "a1", PATH, false);
  await tick();
  one.cuts[0]!.resolve(PNG);
  await job;
  expect(one.failures.map((e) => (e as Error).message)).toEqual(["disk full"]);
});

test("a save the vault refuses is reported even if the view has reopened the paper meanwhile", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs({ ...files, write: () => Promise.reject(new Error("disk full")) });
  const one = view(new Map([["a1", area("a1")]]));
  const job = jobs.save(one.v, "k", "a1", PATH, false);
  await tick();
  one.show({ key: "k", doc: {} });
  one.cuts[0]!.resolve(PNG);
  await job;
  expect(one.failures.map((e) => (e as Error).message)).toEqual(["disk full"]);
});

test("a moved area's new image, dropped when its view moved on, replaces the old one when the paper opens again", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files);
  const old = new ArrayBuffer(4);
  listed.set(PATH, old); // the image of where the area was
  const areas = new Map([["a1", area("a1")]]);
  const one = view(areas);
  const moved = jobs.save(one.v, "k", "a1", PATH, true); // moved: cut it again over the old one...
  await tick();
  one.show({ key: "other", doc: {} }); // ...but the view opened another PDF first
  one.cuts[0]!.reject(new Error("Worker was destroyed"));
  await moved;
  expect(listed.get(PATH)).toBe(old);
  const again = view(areas); // the paper opens again: its missing images are cut, and this one isn't missing
  const opened = jobs.save(again.v, "k", "a1", PATH, false);
  await tick();
  again.cuts[0]!.resolve(PNG);
  await opened;
  expect(listed.get(PATH)).toBe(PNG);
  const later = view(areas); // and once replaced, it isn't cut again
  await jobs.save(later.v, "k", "a1", PATH, false);
  expect(later.cuts).toHaveLength(0);
});

test("a cut dropped when its view moved on is handed to another view still showing the paper", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs(files);
  const handed: string[] = [];
  jobs.onDropped = (key, id) => handed.push(`${key}/${id}`);
  const one = view(new Map([["a1", area("a1")]]));
  const job = jobs.save(one.v, "k", "a1", PATH, false);
  await tick();
  one.show(null); // its pane closed while the cut ran
  one.cuts[0]!.reject(new Error("Worker was destroyed"));
  await job;
  expect(handed).toEqual(["k/a1"]);
});

test("a cut dropped because its view moved on before the job's turn is handed on too", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs(files);
  const handed: string[] = [];
  jobs.onDropped = (key, id) => handed.push(`${key}/${id}`);
  const areas = new Map([["a1", area("a1")]]);
  const one = view(areas);
  const two = view(areas);
  const first = jobs.save(one.v, "k", "a1", PATH, false);
  const moved = jobs.save(two.v, "k", "a1", PATH, true); // moved in another pane: waits behind the first
  await tick();
  two.show({ key: "other", doc: {} }); // that pane moves on before its job's turn
  one.cuts[0]!.resolve(PNG);
  await Promise.all([first, moved]);
  expect(two.cuts).toHaveLength(0);
  expect(handed).toEqual(["k/a1"]);
});

test("an image whose cut was dropped is known as such until it's cut, so the paper's next opening redoes it", async () => {
  const { files } = vault();
  const jobs = new AreaImageJobs(files);
  const areas = new Map([["a1", area("a1")]]);
  const one = view(areas);
  const job = jobs.save(one.v, "k", "a1", PATH, true); // an area drawn on another device, moved here
  await tick();
  one.show(null);
  one.cuts[0]!.reject(new Error("Worker was destroyed"));
  await job;
  expect(jobs.wasDropped(PATH)).toBe(true);
  const again = view(areas);
  const redo = jobs.save(again.v, "k", "a1", PATH, false);
  await tick();
  again.cuts[0]!.resolve(PNG);
  await redo;
  expect(jobs.wasDropped(PATH)).toBe(false);
});

test("a replace stays a replace when its redo is dropped again", async () => {
  const { files, listed } = vault();
  const jobs = new AreaImageJobs(files);
  const old = new ArrayBuffer(4);
  listed.set(PATH, old);
  const areas = new Map([["a1", area("a1")]]);
  const one = view(areas);
  const moved = jobs.save(one.v, "k", "a1", PATH, true);
  await tick();
  one.show(null);
  one.cuts[0]!.reject(new Error("Worker was destroyed"));
  await moved;
  const two = view(areas);
  two.show(null); // closed again before its turn
  await jobs.save(two.v, "k", "a1", PATH, false);
  const three = view(areas);
  const redo = jobs.save(three.v, "k", "a1", PATH, false);
  await tick();
  three.cuts[0]!.resolve(PNG);
  await redo;
  expect(listed.get(PATH)).toBe(PNG);
});
