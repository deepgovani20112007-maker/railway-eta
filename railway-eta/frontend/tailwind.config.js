const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: token("bg"), panel: token("panel"), panel2: token("panel2"), line: token("line"),
        ink: token("ink"), muted: token("muted"), accent: token("accent"),
        ok: token("ok"), warn: token("warn"), bad: token("bad"),
      },
      fontFamily: {
        sans: ["Barlow", "system-ui", "sans-serif"],
        display: ["'Barlow Condensed'", "Barlow", "system-ui", "sans-serif"],
      },
      keyframes: {
        ring: { "0%": { transform: "scale(.6)", opacity: ".9" }, "100%": { transform: "scale(2.4)", opacity: "0" } },
        flash: { "0%": { backgroundColor: "rgb(var(--accent) / .45)" }, "100%": { backgroundColor: "transparent" } },
        toast: { "0%": { transform: "translateY(-8px)", opacity: "0" }, "100%": { transform: "none", opacity: "1" } },
      },
      animation: { ring: "ring 1.6s ease-out infinite", flash: "flash 2.4s ease-out 1", toast: "toast .18s ease-out 1" },
    },
  },
  plugins: [],
};
