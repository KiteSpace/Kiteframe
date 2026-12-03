import express from 'express';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { interfacePlanningFixtures } from '../../shared/__tests__/fixtures/interfacePlanningFixtures';

const { refundCredit, deductCreditAtomic } = vi.hoisted(() => ({
  refundCredit: vi.fn().mockResolvedValue(undefined),
  deductCreditAtomic: vi.fn().mockResolvedValue({ success: true, remainingCredits: 4 }),
}));
vi.mock('../db', () => {
  const chain: any = new Proxy(function () {}, {
    get: (_t, prop) => (prop === 'then' ? (resolve: (v: unknown) => void) => resolve([]) : chain),
    apply: () => chain,
  });
  return { db: chain, pool: chain };
});
vi.mock('../replitAuth', () => ({
  setupAuth: async () => {},
  getSession: () => (_req: any, _res: any, next: any) => next(),
  isAuthenticated: (req: any, _res: any, next: any) => { req.user = { id: 'u1' }; next(); },
}));
vi.mock('../creditService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../creditService')>()),
  creditService: new Proxy({
    refundCredit,
    deductCreditAtomic,
    getUserIdentifier: () => 'user:u1',
    isAuthenticatedUser: () => true,
    getOrCreateUserCredits: vi.fn().mockResolvedValue({}),
  } as Record<string, unknown>, { get: (t, p: string) => t[p] ?? vi.fn().mockResolvedValue(undefined) }),
  getCreditCost: () => 1,
}));

let server: Server;
let base = '';
beforeAll(async () => {
  const { registerRoutes } = await import('../routes');
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  server = await registerRoutes(app);
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60_000);
afterAll(() => new Promise<void>(r => server.close(() => r())));

const realFetch = globalThis.fetch;
let anthropicCalls = 0;
let remoteImageStatus = 500;
beforeEach(() => {
  refundCredit.mockClear(); deductCreditAtomic.mockClear(); anthropicCalls = 0; remoteImageStatus = 500;
  vi.stubGlobal('fetch', vi.fn(async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (url.startsWith(base)) return realFetch(input, init);
    if (url.includes('api.anthropic.com')) { anthropicCalls++; return new Response('{}', { status: 500 }); }
    return new Response('', { status: remoteImageStatus });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const post = (path: string, body: unknown, background = false) => realFetch(`${base}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(background ? { 'X-AI-Background': '1' } : {}) },
  body: JSON.stringify(body),
});
const settle = async () => { await new Promise(r => setTimeout(r, 50)); };
const plan = interfacePlanningFixtures.short.plan;
const noPages = { ...plan, screens: plan.screens.map(s => ({ ...s, selected: false })) };

describe('route rejections before any Claude call are refunded', () => {
  it.each([
    ['design: Zod 400', '/api/ai/design', {}, 400],
    ['design: approved plan on a chat edit (400)', '/api/ai/design', { prompt: 'x', interfacePlan: plan, source: 'chat' }, 400],
    ['design: approved plan with no pages selected (422)', '/api/ai/design', { prompt: 'x', interfacePlan: noPages, source: 'workflow' }, 422],
    ['design-from-image: Zod 400', '/api/ai/design-from-image', { mimeType: 'image/png' }, 400],
    ['design-edit-from-image: Zod 400', '/api/ai/design-edit-from-image', { imageBase64: 'aGk=' }, 400],
    ['design-from-url: invalid URL (400)', '/api/ai/design-from-url', { imageUrl: 'not a url' }, 400],
    ['design-from-url: non-http URL (400)', '/api/ai/design-from-url', { imageUrl: 'ftp://example.com/a.png' }, 400],
    ['design-from-figma: Zod 400', '/api/ai/design-from-figma', { fileKey: 'k', frameIds: [] }, 400],
  ])('%s', async (_name, path, body, status) => {
    const response = await post(path, body);
    expect(response.status).toBe(status);
    await settle();
    expect(deductCreditAtomic).toHaveBeenCalledTimes(1);
    expect(anthropicCalls).toBe(0);
    expect(refundCredit).toHaveBeenCalledTimes(1);
  });

  it('refunds a validation rejection on the background (202) path', async () => {
    const response = await post('/api/ai/design-from-url', { imageUrl: 'not a url' }, true);
    expect(response.status).toBe(202);
    await vi.waitFor(() => expect(refundCredit).toHaveBeenCalledTimes(1));
    expect(anthropicCalls).toBe(0);
  });
});

describe('URL-fetch failures stay charged (the server already fetched)', () => {
  it.each([
    ['private address', { imageUrl: 'http://127.0.0.1/a.png' }, 'That URL is not publicly accessible'],
    ['remote error', { imageUrl: 'http://93.184.216.34/a.png' }, 'Remote server responded with 500'],
  ])('%s', async (_name, body, error) => {
    const response = await post('/api/ai/design-from-url', body);
    expect(response.status).toBe(422);
    expect((await response.json()).error).toBe(error);
    await settle();
    expect(deductCreditAtomic).toHaveBeenCalledTimes(1);
    expect(refundCredit).not.toHaveBeenCalled();
  });

  it('on the background (202) path too', async () => {
    const response = await post('/api/ai/design-from-url', { imageUrl: 'http://127.0.0.1/a.png' }, true);
    expect(response.status).toBe(202);
    const { jobId } = await response.json();
    const { getJob } = await import('../aiJobStore');
    await vi.waitFor(() => expect(getJob(jobId)?.status).toBe('failed'));
    await settle();
    expect(refundCredit).not.toHaveBeenCalled();
  });
});
