// src/design/tokens.ts
// Team and compound colour tokens shared across Replay Studio, Tyre Lab,
// Strategy Lab and the MLOps Console. Dark mode by default.

export const teamColors: Record<string, string> = {
  'Red Bull': '#0600EF',
  'McLaren': '#FF8700',
  'Ferrari': '#DC0000',
  'Mercedes': '#00D2BE',
  'Aston Martin': '#006F62',
  'Alpine': '#00DFFC',
  'Williams': '#005AFF',
  'Racing Bulls': '#2B4599',
  'Haas': '#FFFFFF',
  'Sauber': '#52E252',
  // Driver-keyed aliases used by Replay Theatre components
  VER: '#0600EF',
  NOR: '#FF8700',
  LEC: '#DC0000',
  PIA: '#FF8700',
  SAI: '#DC0000',
};

export const compoundColors: Record<string, string> = {
  SOFT: "#ef4444",
  MEDIUM: "#fbbf24",
  HARD: "#ffffff",
  INTERMEDIATE: "#22c55e",
  WET: "#3b82f6",
};
