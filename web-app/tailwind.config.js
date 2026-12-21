/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#020604',
        panel: '#041008',
        neon: '#2dff8f',
        bright: '#00ff41',
        muted: '#7d9688',
        faint: '#55705f',
        amber: '#ffb02e',
        danger: '#ff5470',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        term: ['"JetBrains Mono"', 'ui-monospace', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
