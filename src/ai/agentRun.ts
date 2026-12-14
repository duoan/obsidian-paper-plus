import type { AgentInfo, AgentRequest, AgentsBridge } from "./bridge";
import { checkPdfLimits, parseSummaryOutput, SUMMARY_SYSTEM_PROMPT, SummaryError, summaryInstruction, summaryJsonSchema, textPrompt, toBase64, type PaperSummary } from "./summary";
import { S } from "../strings";

/**
 * One summary through a local agent, run by Paper+ Agents: the PDF for agents that read it, else its text (a
 * scanned PDF has none, so it never reaches them). The answer is checked like the API's.
 */
export async function summarizeWithAgent(
  bridge: AgentsBridge,
  agent: AgentInfo,
  path: string,
  paper: { pdf: ArrayBuffer; pages?: number; text: () => Promise<string> },
  opts: { model: string; knownConcepts: string[] },
): Promise<PaperSummary> {
  checkPdfLimits(paper.pdf, paper.pages);
  const request: AgentRequest = { model: opts.model, system: SUMMARY_SYSTEM_PROMPT, prompt: "", schema: summaryJsonSchema() };
  if (agent.input === "pdf") {
    request.pdfBase64 = toBase64(paper.pdf);
    request.prompt = summaryInstruction(opts.knownConcepts);
  } else {
    const text = await paper.text();
    if (!text.replace(/--- Page \d+ ---/g, "").trim()) throw new SummaryError("no-text");
    request.prompt = textPrompt(text, opts.knownConcepts);
  }
  const result = await bridge.run(agent.id, path, request);
  if (!result.ok) {
    if (result.failure === "timeout" || result.failure === "refusal" || result.failure === "max_tokens") throw new SummaryError(result.failure);
    if (result.failure === "agent-start") throw new SummaryError("agent-start", S.summaryAgentStart(agent.name, path, result.message));
    throw new SummaryError("agent", result.message);
  }
  return parseSummaryOutput(result.output);
}
