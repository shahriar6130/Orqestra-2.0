// Provider interface (Plan 8.3, AI-03). A provider turns one prepared call into text.
// It never parses or validates: client.ts does that for every provider the same way.

export type TaskName = "draft-criteria" | "compile-agent" | "evaluate" | "interview-turn" | "interview-assess" | "assistant";

export type ProviderCall = {
  task: TaskName;
  system: string;
  user: string;
  model: string;
  timeoutMs: number;
  /** AI-06: always 0, set in buildCall so every provider reads the same value. */
  temperature: 0;
};

export type ProviderResult = { text: string; tokensIn: number; tokensOut: number };

export type Provider = (call: ProviderCall) => Promise<ProviderResult>;
