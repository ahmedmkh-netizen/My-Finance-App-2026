// Tailwind is compiled at build time (scripts/build.js) into tailwind.css.
// Same theme the app used to give the Play CDN through `tailwind.config = {...}` in index.src.html.
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./index.src.html"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#F4F7FB", 100: "#E4EBF5", 200: "#C5D3E8", 300: "#9AAED0",
          400: "#6884B5", 500: "#47629A", 600: "#364C7E", 700: "#2A3C66",
          800: "#1E2B4A", 900: "#0F1B33", 950: "#050A14",
        },
        accent: { DEFAULT: "#635BFF", light: "#8B84FF", dark: "#4A42E5", soft: "#EEEDFF" },
        mint: { DEFAULT: "#059669", light: "#10B981", soft: "#ECFDF5" },
      },
      fontFamily: {
        sans: ["Cairo", "Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
