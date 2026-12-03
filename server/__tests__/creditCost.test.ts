import { describe, expect, it, vi } from 'vitest';

vi.mock('../db', () => ({ db: {} }));
import { getCreditCost } from '../creditService';

describe('getCreditCost', () => {
  it('prices known task types and falls back to 1 for anything else', () => {
    expect(getCreditCost('vision_ingestion')).toBe(5);
    expect(getCreditCost('general_chat')).toBe(1);
    for (const t of [undefined, '', 'nope', 'constructor', '__proto__', 'toString']) expect(getCreditCost(t)).toBe(1);
  });
});
