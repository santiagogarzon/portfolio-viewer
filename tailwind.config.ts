import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#071E3C",
          800: "#0B3B6B",
          700: "#174E89",
          600: "#1E5FA3",
        },
        "rc-blue": {
          500: "#2BA6EE",
          400: "#6CC3F5",
        },
        "rc-teal": {
          500: "#2DB3A8",
          400: "#3BC7B5",
        },
        paper: {
          DEFAULT: "#F6F8FB",
          2: "#EEF2F7",
        },
        ink: {
          900: "#0B1220",
          700: "#34415A",
          500: "#6B7896",
          400: "#8A97B4",
          300: "#B4BECF",
        },
        line: {
          DEFAULT: "#E4E9F0",
          2: "#D5DCE6",
        },
        pos: "#0E9F6E",
        neg: "#D7263D",
        // Keep brand alias for backward compat
        brand: {
          50: "#EEF2F7",
          100: "#D5DCE6",
          500: "#2BA6EE",
          600: "#174E89",
          700: "#0B3B6B",
          900: "#071E3C",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        serif: ["Instrument Serif", "Times New Roman", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: {
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "22px",
      },
      boxShadow: {
        card: "0 1px 0 rgba(11,59,107,0.04), 0 1px 2px rgba(11,59,107,0.04)",
        "card-md": "0 1px 0 rgba(11,59,107,0.04), 0 6px 18px -8px rgba(11,59,107,0.14)",
        "card-lg": "0 20px 40px -20px rgba(11,59,107,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
