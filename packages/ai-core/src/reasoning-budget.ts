/**
 * Reasoning ("thinking") models spend part of `max_tokens` on hidden reasoning
 * before they emit the visible answer. A task budget sized for the answer alone
 * then truncates the JSON mid-object (observed with DeepSeek-V4.1-Flash, which
 * reasons by default and used 2k-6k reasoning tokens on world generation).
 */
export const REASONING_HEADROOM_TOKENS = 12_288;

/** Largest `max_tokens` we ever request, well below common provider ceilings. */
export const MAX_REQUEST_OUTPUT_TOKENS = 32_768;

const REASONING_MODEL_PATTERN = /deepseek|reason|think|qwq|qwen3|(?:^|[-_/])r1(?:$|[-_:])/i;

export function isLikelyReasoningModel(modelName: string, declaredReasoning: boolean): boolean {
  return declaredReasoning || REASONING_MODEL_PATTERN.test(modelName);
}

export function withReasoningHeadroom(
  answerBudget: number,
  modelName: string,
  declaredReasoning: boolean,
): number {
  if (!Number.isSafeInteger(answerBudget) || answerBudget <= 0) {
    throw new RangeError('answerBudget must be a positive integer');
  }
  if (!isLikelyReasoningModel(modelName, declaredReasoning)) {
    return answerBudget;
  }
  return Math.min(answerBudget + REASONING_HEADROOM_TOKENS, MAX_REQUEST_OUTPUT_TOKENS);
}
