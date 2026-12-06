import { describe, expect, it } from 'vitest';

import {
  isLikelyReasoningModel,
  MAX_REQUEST_OUTPUT_TOKENS,
  REASONING_HEADROOM_TOKENS,
  withReasoningHeadroom,
} from './reasoning-budget.js';

describe('reasoning budget', () => {
  it('detects reasoning models by capability or by name', () => {
    expect(isLikelyReasoningModel('gpt-like-small', true)).toBe(true);
    expect(isLikelyReasoningModel('deepseek-flash', false)).toBe(true);
    expect(isLikelyReasoningModel('deepseek-v4-flash', false)).toBe(true);
    expect(isLikelyReasoningModel('qwen3.7-plus', false)).toBe(true);
    expect(isLikelyReasoningModel('vendor/r1-distill', false)).toBe(true);
    expect(isLikelyReasoningModel('llama3.1:8b', false)).toBe(false);
    expect(isLikelyReasoningModel('mistral-r10', false)).toBe(false);
  });

  it('adds headroom only for reasoning models and caps the total', () => {
    expect(withReasoningHeadroom(800, 'llama3.1:8b', false)).toBe(800);
    expect(withReasoningHeadroom(4_096, 'deepseek-flash', false)).toBe(
      4_096 + REASONING_HEADROOM_TOKENS,
    );
    expect(withReasoningHeadroom(30_000, 'any', true)).toBe(MAX_REQUEST_OUTPUT_TOKENS);
  });

  it('rejects invalid budgets', () => {
    expect(() => withReasoningHeadroom(0, 'deepseek-flash', false)).toThrow(RangeError);
    expect(() => withReasoningHeadroom(1.5, 'deepseek-flash', false)).toThrow(RangeError);
  });
});
