/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0A0A0B',
        paper: '#F4F2EC',
        surface: '#FBFAF6',
        fog: '#DFDDD4',
        slate: '#6D6B64',
        signal: '#FF4D00',
        'signal-deep': '#B83800',
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        sharp: '2px',
      },
    },
  },
  plugins: [],
};
