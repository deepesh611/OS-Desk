import typography from '@tailwindcss/typography'

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#111827',
        surface: {
          1: 'rgba(30, 41, 59, 0.35)',
          2: 'rgba(51, 65, 85, 0.38)',
          3: 'rgba(15, 23, 42, 0.65)',
        },
        brand: {
          50:  '#ecfeff',
          100: '#cffafe',
          200: '#a5f3fc',
          300: '#67e8f9',
          400: '#22d3ee',
          500: '#06b6d4',
          600: '#0891b2',
          700: '#0e7490',
          800: '#155e75',
          900: '#164e63',
        },
      },
      fontFamily: {
        sans: ['Outfit', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'ui-serif', 'Georgia', 'serif'],
      },
      fontSize: {
        micro:   ['0.6875rem', { lineHeight: '1rem',     letterSpacing: '0.04em' }],
        label:   ['0.75rem',   { lineHeight: '1.1rem',   letterSpacing: '0.02em' }],
        body:    ['0.9375rem', { lineHeight: '1.65rem' }],
        lede:    ['1.0625rem', { lineHeight: '1.75rem' }],
        title:   ['1.375rem',  { lineHeight: '1.75rem',  letterSpacing: '-0.01em' }],
        display: ['2.75rem',   { lineHeight: '1.05',     letterSpacing: '-0.022em' }],
      },
      boxShadow: {
        glass:  '0 18px 40px rgba(12, 16, 32, 0.28), inset 0 1px 0 rgba(255,255,255,0.16)',
        'elev-1': '0 1px 2px rgba(8, 11, 22, 0.28), inset 0 1px 0 rgba(255,255,255,0.07)',
        'elev-2': '0 12px 28px -10px rgba(8, 11, 22, 0.55), inset 0 1px 0 rgba(255,255,255,0.10)',
        'elev-3': '0 28px 60px -16px rgba(8, 11, 22, 0.70), inset 0 1px 0 rgba(255,255,255,0.14)',
        'glow-brand': '0 8px 30px -8px rgba(6, 182, 212, 0.45)',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      transitionDuration: {
        fast: '150ms',
        base: '250ms',
        slow: '400ms',
      },
      keyframes: {
        'fade-rise': {
          '0%':   { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-rise': 'fade-rise 400ms cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.8s linear infinite',
      },
      typography: {
        invert: {
          css: {
            '--tw-prose-body': '#d1d5db',
            '--tw-prose-headings': '#f9fafb',
            '--tw-prose-links': '#22d3ee',
            '--tw-prose-bold': '#f9fafb',
            '--tw-prose-code': '#67e8f9',
            '--tw-prose-bullets': '#6b7280',
          },
        },
      },
    },
  },
  plugins: [typography],
}
