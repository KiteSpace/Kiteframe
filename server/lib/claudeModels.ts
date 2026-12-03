/** Default Sonnet model. Sonnet 4.5 (`claude-sonnet-4-5-20250929`) was retired on 2026-11-30. */
export const SONNET_MODEL = 'claude-sonnet-5-5';
export const HAIKU_MODEL = 'claude-haiku-4-5-20251001';
/** Opus 4.5 is deprecated and retires 2027-01-22. */
export const OPUS_MODEL = 'claude-opus-5-5';

/** Retired model IDs (still saved in old client settings) mapped to their active replacement. */
const RETIRED_MODELS: Record<string, string> = {
  'claude-sonnet-4-5-20250929': SONNET_MODEL,
  'claude-sonnet-4-5': SONNET_MODEL,
  'claude-sonnet-4-20250514': SONNET_MODEL,
  'claude-3-7-sonnet-20250219': SONNET_MODEL,
  'claude-3-5-haiku-20241022': HAIKU_MODEL,
  'claude-3-haiku-20240307': HAIKU_MODEL,
  'claude-opus-4-5-20251101': OPUS_MODEL,
  'claude-opus-4-5': OPUS_MODEL,
};

export function replaceRetiredModel<T>(model: T): T | string {
  return typeof model === 'string' && Object.hasOwn(RETIRED_MODELS, model) ? RETIRED_MODELS[model] : model;
}

/**
 * 5-series models reject `temperature`/`top_p`/`top_k` and assistant prefill (HTTP 400),
 * and think by default, which eats into `max_tokens`.
 */
export function isCurrentGenModel(model: unknown): boolean {
  return typeof model === 'string' && /^claude-[a-z]+-5(-|$)/.test(model);
}

/**
 * Request fields for a call that should run like the pre-5-series models: no up-front thinking.
 * Only Sonnet 5.5 accepts `between_tools`; Opus 5.5 can't turn thinking off, so it gets nothing.
 */
export function noUpfrontThinking(model: unknown): { thinking?: { type: 'between_tools' } } {
  return model === 'claude-sonnet-5-5' ? { thinking: { type: 'between_tools' } } : {};
}

/** `temperature`, only for models that still accept it. */
export function temperatureFor(model: unknown, temperature: number): { temperature?: number } {
  return isCurrentGenModel(model) ? {} : { temperature };
}

/** 5-series safety classifiers can decline a request: HTTP 200, `stop_reason: "refusal"`, no text. */
export function isRefusal(json: any): boolean {
  return json?.stop_reason === 'refusal';
}

export const REFUSAL_ERROR = 'Claude declined this request. Try rephrasing it.';

/** All text blocks of a Messages API response; thinking blocks can come first. */
export function responseText(json: any): string {
  return Array.isArray(json?.content)
    ? json.content.filter((b: any) => b?.type === 'text').map((b: any) => b.text || '').join('')
    : '';
}
