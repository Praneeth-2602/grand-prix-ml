import { encodeStrategy, decodeStrategy, type Strategy } from '@/lib/replay/strategy-url';

describe('strategy-url', () => {
  it('encodes a strategy to a compact query string', () => {
    const strategy: Strategy = { stops: [{ lap: 5, compound: 'SOFT' }, { lap: 12, compound: 'MEDIUM' }] };
    expect(encodeStrategy(strategy)).toBe('5:SOFT,12:MEDIUM');
  });

  it('decodes a query string back to a strategy', () => {
    const result = decodeStrategy('5:SOFT,12:MEDIUM');
    expect(result.stops).toEqual([{ lap: 5, compound: 'SOFT' }, { lap: 12, compound: 'MEDIUM' }]);
  });

  it('round-trips a strategy through encode/decode', () => {
    const strategy: Strategy = { stops: [{ lap: 3, compound: 'HARD' }, { lap: 18, compound: 'SOFT' }] };
    expect(decodeStrategy(encodeStrategy(strategy))).toEqual(strategy);
  });

  it('handles an empty strategy', () => {
    expect(encodeStrategy({ stops: [] })).toBe('');
    expect(decodeStrategy('').stops).toEqual([]);
    expect(decodeStrategy('').stops.length).toBe(0);
  });

  it('parses a single stop', () => {
    const result = decodeStrategy('22:HARD');
    expect(result.stops).toEqual([{ lap: 22, compound: 'HARD' }]);
  });
});
