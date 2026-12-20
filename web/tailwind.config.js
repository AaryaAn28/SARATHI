/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        midnight: {
          DEFAULT: '#040812',
          surface: '#0A1120',
          elevated: '#101B33',
          card: '#0D1629',
        },
        cyanpulse: {
          DEFAULT: '#06B6D4',
          bright: '#22D3EE',
          soft: '#67E8F9',
        },
        genji: {
          jade: '#10F5A6',
          cyan: '#22D3EE',
          amber: '#F59E0B',
          crimson: '#F43F5E',
          violet: '#A78BFA',
        },
      },
    },
  },
  plugins: [],
};
