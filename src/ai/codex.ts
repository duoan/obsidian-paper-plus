import { jsonLines, lastLine, parseJson, unixCandidates, type AgentSpec } from "./agent";
import { SummaryError, SummarySchema, summaryJsonSchema, textPrompt } from "./summary";

/** Codex tools a summary never needs: no shell, browser, computer use, apps, plugins or images. */
const DISABLED_FEATURES = [
  "shell_tool",
  "unified_exec",
  "apps",
  "plugins",
  "browser_use",
  "browser_use_external",
  "in_app_browser",
  "computer_use",
  "image_generation",
  "view_image",
];

/** Codex also ships inside the Codex and ChatGPT apps on macOS. */
function macAppCandidates(home: string): string[] {
  const apps = ["/Applications", `${home}/Applications`];
  return apps.flatMap((a) => [
    `${a}/Codex.app/Contents/Resources/codex`,
    `${a}/Codex.app/Contents/MacOS/codex`,
    `${a}/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex`,
  ]);
}

export const codexAgent: AgentSpec = {
  id: "codex",
  name: "Codex",
  command: "codex",
  input: "text",
  candidates: (home, platform) =>
    platform === "win32" ? [`${home}\\.local\\bin\\codex.exe`] : [...unixCandidates(home, "codex"), ...(platform === "darwin" ? macAppCandidates(home) : [])],
  /**
   * One `codex exec` in the run folder, read-only, its tools and web search off, without saving the session or
   * loading the user's config (and so its MCP servers) or rules. The answer must match the schema file.
   */
  job: ({ text, knownConcepts, model, dir }) => ({
    args: [
      "exec",
      "--json",
      "--output-schema", `${dir}${dir.includes("\\") ? "\\" : "/"}schema.json`,
      "--sandbox", "read-only",
      "--skip-git-repo-check",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      ...DISABLED_FEATURES.flatMap((f) => ["--disable", f]),
      "-c", "web_search=disabled",
      "-C", dir,
      ...(model ? ["-m", model] : []),
      "-",
    ],
    stdin: textPrompt(text ?? "", knownConcepts),
    files: { "schema.json": JSON.stringify(summaryJsonSchema()) },
  }),
  /** The last agent message is the answer; a failed turn or error event, else stderr, says why there is none. */
  parse: (stdout, stderr) => {
    let message: string | undefined;
    let failure: string | undefined;
    for (const m of jsonLines(stdout)) {
      const item = m.item as Record<string, unknown> | undefined;
      if (m.type === "item.completed" && item?.type === "agent_message" && typeof item.text === "string") message = item.text;
      else if (m.type === "turn.failed") {
        const said = (m.error as Record<string, unknown> | undefined)?.message;
        failure = typeof said === "string" && said ? said : "the turn failed";
      }
      else if (m.type === "error" && typeof m.message === "string") failure = m.message;
    }
    if (message === undefined) throw new SummaryError("agent", failure ?? lastLine(stderr) ?? "it stopped without an answer.");
    const parsed = SummarySchema.safeParse(parseJson(message.trim()));
    if (!parsed.success) throw new SummaryError("unparsable");
    return parsed.data;
  },
};
