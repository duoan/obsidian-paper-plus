import type { spawn as nodeSpawn } from "child_process";

export interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/**
 * Run a program without a shell (arguments go to it as they are), feed it `input` on stdin, and collect
 * what it prints. A run past `timeoutMs` is killed and reported as timed out; a program that can't start rejects.
 * Node's spawn is passed in so this file loads nothing at import time (it is bundled into the iPad build too).
 */
export function runProcess(
  spawn: typeof nodeSpawn,
  bin: string,
  args: string[],
  input: string,
  opts: { cwd: string; env: Record<string, string | undefined>; timeoutMs: number },
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: opts.cwd, env: opts.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      child.kill();
    }, opts.timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (e) => {
      window.clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(e);
    });
    child.on("close", (code) => {
      window.clearTimeout(timer);
      if (settled) return;
      settled = true;
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.on("error", () => {}); // EPIPE when the program exits without reading its input; the close event reports it
    child.stdin.end(input);
  });
}
