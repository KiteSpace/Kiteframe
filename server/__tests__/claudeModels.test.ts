import { describe, expect, it } from 'vitest';
import { isCurrentGenModel, noUpfrontThinking, replaceRetiredModel, responseText, temperatureFor } from '../lib/claudeModels';

describe('claudeModels', () => {
  it('maps retired IDs to active ones and leaves others alone', () => {
    expect(replaceRetiredModel('claude-sonnet-4-5-20250929')).toBe('claude-sonnet-5-5');
    expect(replaceRetiredModel('claude-3-haiku-20240307')).toBe('claude-haiku-4-5-20251001');
    expect(replaceRetiredModel('claude-haiku-4-5-20251001')).toBe('claude-haiku-4-5-20251001');
    expect(replaceRetiredModel(undefined)).toBeUndefined();
  });

  it('treats only 5-series models as current-gen', () => {
    expect(isCurrentGenModel('claude-sonnet-5-5')).toBe(true);
    expect(isCurrentGenModel('claude-sonnet-5')).toBe(true);
    expect(isCurrentGenModel('claude-haiku-4-5-20251001')).toBe(false);
    expect(isCurrentGenModel('claude-opus-4-5-20251101')).toBe(false);
  });

  it('drops temperature and up-front thinking only on current-gen models', () => {
    expect(temperatureFor('claude-sonnet-5-5', 0.3)).toEqual({});
    expect(temperatureFor('claude-haiku-4-5-20251001', 0.3)).toEqual({ temperature: 0.3 });
    expect(noUpfrontThinking('claude-sonnet-5-5')).toEqual({ thinking: { type: 'between_tools' } });
    expect(noUpfrontThinking('claude-haiku-4-5-20251001')).toEqual({});
  });

  it('reads every text block, skipping thinking blocks', () => {
    expect(responseText({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'a' }, { type: 'text', text: 'b' }] })).toBe('ab');
    expect(responseText(null)).toBe('');
  });
});
