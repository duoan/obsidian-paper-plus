import { spawn } from "node:child_process";
import { expect, test } from "vitest";
import { runProcess } from "../src/ai/process";

const node = process.execPath;

test("runProcess: writes stdin, collects stdout, stderr and the exit code", async () => {
  const script = "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{process.stdout.write(s.toUpperCase());process.stderr.write('note');process.exit(3)})";
  const r = await runProcess(spawn, node, ["-e", script], "hello", { cwd: process.cwd(), env: process.env, timeoutMs: 10_000 });
  expect(r).toEqual({ code: 3, stdout: "HELLO", stderr: "note", timedOut: false });
});

test("runProcess: a run past the timeout is killed and reported", async () => {
  const r = await runProcess(spawn, node, ["-e", "setTimeout(()=>{}, 60000)"], "", { cwd: process.cwd(), env: process.env, timeoutMs: 300 });
  expect(r.timedOut).toBe(true);
});

test("runProcess: a program that can't start rejects with the reason", async () => {
  await expect(runProcess(spawn, "/nonexistent/claude", [], "", { cwd: process.cwd(), env: process.env, timeoutMs: 1000 })).rejects.toThrow(/ENOENT/);
});
