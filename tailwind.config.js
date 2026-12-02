/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Outfit', 'PingFang SC', 'Microsoft YaHei', 'sans-serif'],
      },
      colors: {
        ink: '#1a1a19',
        paper: '#faf9f5',
        accent: '#d97757',
      },
    },
  },
  plugins: [],
};
