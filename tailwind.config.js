/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        burgundy: {
          950: '#160409',
          900: '#240710',
          800: '#3a0b1a',
          700: '#521124',
          600: '#6e1932',
          500: '#8b2442',
        },
        gold: {
          100: '#fbf3d5',
          200: '#f2dea0',
          300: '#e6c56e',
          400: '#d4af37',
          500: '#b89127',
          600: '#8e6e1b',
        },
        cream: {
          50: '#fffdf8',
          100: '#fbf6ec',
          200: '#f3e9d6',
          300: '#e6d6b8',
          400: '#d4be96',
        },
        blush: {
          100: '#fdf2f4',
          200: '#f7d6de',
          300: '#ebb0bf',
          400: '#d9849b',
          500: '#bf5d78',
        },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        script: ['"Great Vibes"', '"Cormorant Garamond"', 'cursive'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 0 30px rgba(212, 175, 55, 0.25)',
        'gold-lg': '0 0 50px rgba(212, 175, 55, 0.35)',
        luxury: '0 24px 60px rgba(10, 2, 5, 0.65)',
      },
    },
  },
  plugins: [],
};
