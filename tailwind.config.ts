import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          0: "#06060b",
          1: "#0c0c14",
          2: "#12121e",
          3: "#1a1a2e",
          4: "#24243a",
        },
        border: {
          DEFAULT: "#1e1e32",
          hover: "#2a2a44",
        },
        accent: {
          emerald: "#00d4aa",
          "emerald-dim": "#00d4aa33",
          indigo: "#7c6cf0",
          "indigo-dim": "#7c6cf022",
          amber: "#f0a030",
          "amber-dim": "#f0a03033",
          red: "#f04444",
          "red-dim": "#f0444433",
          cyan: "#22d3ee",
        },
        text: {
          primary: "#e2e8f0",
          secondary: "#64748b",
          muted: "#3e4a5e",
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Fira Code"', "monospace"],
        sans: ['"Outfit"', '"DM Sans"', "system-ui", "sans-serif"],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "glow-emerald": "glow-emerald 2s ease-in-out infinite alternate",
        "slide-in": "slide-in 0.3s ease-out",
        "fade-in": "fade-in 0.4s ease-out",
      },
      keyframes: {
        "glow-emerald": {
          "0%": { boxShadow: "0 0 4px #00d4aa22" },
          "100%": { boxShadow: "0 0 16px #00d4aa44" },
        },
        "slide-in": {
          "0%": { transform: "translateX(-8px)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
