/** Retired or deprecated model IDs that may still be saved in `ai_settings`, mapped to active ones. */
const RETIRED_MODELS: Record<string, string> = {
  'claude-sonnet-4-5-20250929': 'claude-sonnet-5-5',
  'claude-sonnet-4-5': 'claude-sonnet-5-5',
  'claude-sonnet-4-20250514': 'claude-sonnet-5-5',
  'claude-3-7-sonnet-20250219': 'claude-sonnet-5-5',
  'claude-3-5-haiku-20241022': 'claude-haiku-4-5-20251001',
  'claude-3-haiku-20240307': 'claude-haiku-4-5-20251001',
  'claude-opus-4-5-20251101': 'claude-opus-5-5',
  'claude-opus-4-5': 'claude-opus-5-5',
};

export function currentModelId(model: string): string {
  return Object.hasOwn(RETIRED_MODELS, model) ? RETIRED_MODELS[model] : model;
}
