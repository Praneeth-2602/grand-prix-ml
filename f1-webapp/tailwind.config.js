/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        f1: {
          dark: '#0b0b0f',
          panel: '#121218',
          surface: '#191922',
          border: '#262632',
          accent: '#e10600',
          neon: '#f2f2f5',
          success: '#16a34a',
          warning: '#d97706',
          danger: '#ef4444',
          muted: '#8f90a2',
          text: '#f1f1f5',
          red: '#e10600',
        },
        team: {
          'red-bull': '#3671c6',
          mclaren: '#ff8000',
          ferrari: '#e8002d',
          mercedes: '#27f4d2',
          'aston-martin': '#229971',
          alpine: '#0093cc',
          williams: '#64c4ff',
          'racing-bulls': '#6692ff',
          haas: '#b6babd',
          sauber: '#52e252',
        },
        compound: {
          soft: '#e8002d',
          medium: '#f5b800',
          hard: '#e8e8ec',
          intermediate: '#16a34a',
          wet: '#2563eb',
        },
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1rem' }],
        sm: ['0.875rem', { lineHeight: '1.25rem' }],
        base: ['1rem', { lineHeight: '1.5rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.5rem', { lineHeight: '2rem' }],
        '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
      },
      borderRadius: {
        sm: '4px',
        md: '6px',
        lg: '8px',
        xl: '10px',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
