import { expect, test } from "vitest";
import { PdfTasks } from "../src/reader/pdfTasks";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** pdf.js shares one worker between documents, and won't open one while a closing document tears that worker down. */
function pdfjs() {
  let destroying = 0;
  const opened: string[] = [];
  const ends: (() => void)[] = [];
  return {
    opened,
    end: () => ends.shift()?.(),
    task: () => ({
      destroy: () => {
        destroying++;
        return new Promise<void>((resolve) => ends.push(() => (destroying--, resolve())));
      },
    }),
    open: (name: string) => {
      if (destroying) throw new Error("PDFWorker.create - the worker is being destroyed.");
      opened.push(name);
      return name;
    },
  };
}

test("a PDF opened while another tab's PDF is being closed waits for it instead of failing", async () => {
  const lib = pdfjs();
  const tasks = new PdfTasks();
  void tasks.destroy(lib.task()); // a tab closing
  const opening = tasks.open(() => lib.open("b.pdf")); // a new tab opening at that moment
  await tick();
  expect(lib.opened).toEqual([]);
  lib.end();
  expect(await opening).toBe("b.pdf");
});

test("it waits for every close in progress, also one that starts while it waits", async () => {
  const lib = pdfjs();
  const tasks = new PdfTasks();
  void tasks.destroy(lib.task());
  const opening = tasks.open(() => lib.open("b.pdf"));
  void tasks.destroy(lib.task());
  lib.end();
  await tick();
  expect(lib.opened).toEqual([]);
  lib.end();
  expect(await opening).toBe("b.pdf");
});

test("a close that fails doesn't keep PDFs from opening, and nothing waits when nothing closes", async () => {
  const tasks = new PdfTasks();
  await tasks.destroy({ destroy: () => Promise.reject(new Error("already gone")) });
  expect(await tasks.open(() => "a.pdf")).toBe("a.pdf");
});

test("a close that never ends holds opens back only for a while, not for good", async () => {
  const tasks = new PdfTasks(20, (ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  void tasks.destroy({ destroy: () => new Promise<void>(() => undefined) }); // pdf.js's worker never answers
  expect(await tasks.open(() => "a.pdf")).toBe("a.pdf");
});
