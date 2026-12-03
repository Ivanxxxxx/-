/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Outfit', 'PingFang SC', 'Microsoft YaHei', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: '#1f1c18', soft: '#575146', mute: '#918a7e' },
        paper: '#f6f4ee',
        surface: { DEFAULT: '#ffffff', 2: '#fbfaf6' },
        line: { DEFAULT: '#e8e3d9', strong: '#d7d0c2' },
        accent: { DEFAULT: '#c2623f', soft: '#f8ece6', deep: '#a04e2f' },
        moss: '#6f7f5c',
      },
      boxShadow: {
        card: '0 1px 2px rgba(31,28,24,0.06)',
        pop: '0 12px 32px rgba(31,28,24,0.14), 0 2px 8px rgba(31,28,24,0.06)',
      },
    },
  },
  plugins: [],
};
