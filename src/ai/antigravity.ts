import { jsonLines, lastLine, parseJson, unixCandidates, type AgentSpec } from "./agent";
import { SummaryError, SummarySchema, summaryJsonSchema, textPrompt } from "./summary";

export const antigravityAgent: AgentSpec = {
  id: "antigravity",
  name: "Antigravity",
  command: "agy",
  input: "text",
  candidates: (home, platform) => (platform === "win32" ? [`${home}\\.local\\bin\\agy.exe`] : unixCandidates(home, "agy")),
  /**
   * agy's print mode over stream-json (it takes text blocks only), answering in the summary schema, with slash
   * commands off and its terminal sandboxed. The prompt comes on stdin, so --print gets an empty value, last.
   */
  job: ({ text, knownConcepts, model }) => ({
    args: [
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--json-schema", JSON.stringify(summaryJsonSchema()),
      "--disable-slash-commands",
      "--sandbox",
      "--print-timeout", "600s",
      ...(model ? ["--model", model] : []),
      "--print=",
    ],
    stdin: `${JSON.stringify({ event: "user", message: { content: textPrompt(text ?? "", knownConcepts) } })}\n`,
  }),
  parse: (stdout, stderr) => {
    const res = jsonLines(stdout)
      .filter((m) => m.event === "result")
      .map((m) => m.result as Record<string, unknown> | undefined)
      .pop();
    if (!res) throw new SummaryError("agent", lastLine(stderr) ?? "it stopped without an answer.");
    if (res.status !== "SUCCESS") throw new SummaryError("agent", (typeof res.error === "string" && res.error) || String(res.status));
    const parsed = SummarySchema.safeParse(res.structured_output ?? parseJson(typeof res.response === "string" ? res.response.trim() : undefined));
    if (!parsed.success) throw new SummaryError("unparsable");
    return parsed.data;
  },
  /** agy saves every print-mode conversation; the summary's is deleted afterwards. */
  cleanup: (stdout) => {
    for (const m of jsonLines(stdout)) {
      const id = m.conversation_id ?? (m.result as Record<string, unknown> | undefined)?.conversation_id;
      if (typeof id === "string" && id) return ["conversations", "clean", "--yes", id];
    }
    return null;
  },
};
