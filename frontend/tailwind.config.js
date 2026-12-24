/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ink: {
          DEFAULT: '#111110',
          secondary: '#575752',
          muted: '#8A8A84',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          rail: '#F7F7F5',
          subtle: '#FAFAF9',
        },
        line: {
          DEFAULT: '#E6E6E2',
          strong: '#D1D1CB',
        },
      },
    },
  },
  plugins: [],
};
