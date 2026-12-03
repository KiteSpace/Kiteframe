import { afterEach, describe, expect, it, vi } from 'vitest';
import { executeAiChat } from '../aiChatExecutor';

describe('executeAiChat client guards', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  afterEach(() => fetchSpy.mockClear());
  const messages = [{ role: 'user', content: 'hi' }];

  it('rejects server-only task types, including as an array', async () => {
    for (const taskType of ['design_v2', ['design_v2'], 'wireframe', { k: 1 }]) {
      const r = await executeAiChat({ provider: 'anthropic', taskType, messages });
      expect(r).toMatchObject({ ok: false, status: 400, error: 'Unsupported task type.' });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps a retired client-picked model to its replacement, without temperature or up-front thinking', async () => {
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({
      content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'hello' }],
    }), { status: 200 }));
    const r = await executeAiChat(
      { provider: 'anthropic', taskType: 'general_chat', model: 'claude-sonnet-4-5-20250929', apiKey: 'test-only-key', temperature: 0.4, messages },
      undefined,
      { systemPrompt: 'trusted' },
    );
    expect(r).toMatchObject({ ok: true, text: 'hello', activeModel: 'claude-sonnet-5-5' });
    const sent = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(sent.model).toBe('claude-sonnet-5-5');
    expect(sent).not.toHaveProperty('temperature');
    expect(sent.thinking).toEqual({ type: 'between_tools' });
  });

  it('keeps temperature for Haiku 4.5 and leaves thinking unset', async () => {
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ content: [{ type: 'text', text: 'ok' }] }), { status: 200 }));
    await executeAiChat(
      { provider: 'anthropic', taskType: 'general_chat', apiKey: 'test-only-key', temperature: 0.4, messages },
      undefined,
      { systemPrompt: 'trusted' },
    );
    const sent = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(sent.model).toBe('claude-haiku-4-5-20251001');
    expect(sent.temperature).toBe(0.4);
    expect(sent).not.toHaveProperty('thinking');
  });

  it('leaves adaptive thinking on for the *_v2 tiers', async () => {
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ content: [{ type: 'text', text: '{}' }] }), { status: 200 }));
    await executeAiChat(
      { provider: 'anthropic', taskType: 'design_v2', apiKey: 'test-only-key', temperature: 0.2, messages },
      undefined,
      { systemBlocks: ['trusted'] },
    );
    const sent = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(sent.model).toBe('claude-sonnet-5-5');
    expect(sent).not.toHaveProperty('temperature');
    expect(sent).not.toHaveProperty('thinking');
  });
});
