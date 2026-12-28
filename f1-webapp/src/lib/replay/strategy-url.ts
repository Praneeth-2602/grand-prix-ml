export interface PitStop {
  lap: number;
  compound: string;
}

export interface Strategy {
  stops: PitStop[];
}

/**
 * encodeStrategy serializes a pit strategy into a compact URL query string.
 * Format: comma-separated `lap:compound` pairs, e.g. "5:SOFT,12:MEDIUM".
 */
export function encodeStrategy(strategy: Strategy): string {
  return strategy.stops.map((s) => `${s.lap}:${s.compound}`).join(',');
}

/**
 * decodeStrategy parses a compact strategy query string back into a Strategy.
 * Empty or invalid input yields an empty strategy.
 */
export function decodeStrategy(query: string): Strategy {
  if (!query || !query.trim()) return { stops: [] };
  const stops = query.split(',').map((part) => {
    const [lap, compound] = part.split(':');
    return { lap: parseInt(lap, 10), compound };
  });
  return { stops };
}

