/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#050507",
        panel: "#151519",
        line: "#2a2631",
        neon: "#d400ff",
        flare: "#ff4fd8",
        mint: "#43e0a8"
      },
      boxShadow: {
        glow: "0 0 30px rgba(212, 0, 255, 0.24)"
      }
    }
  },
  plugins: []
};
