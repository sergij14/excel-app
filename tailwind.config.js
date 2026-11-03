const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: token("canvas"),
        surface: {
          DEFAULT: token("surface"),
          hover: token("surface-hover"),
        },
        line: {
          DEFAULT: token("line"),
          subtle: token("line-subtle"),
        },
        content: {
          DEFAULT: token("content"),
          muted: token("content-muted"),
        },
        accent: {
          DEFAULT: token("accent"),
          strong: token("accent-strong"),
          soft: token("accent-soft"),
        },
        danger: {
          DEFAULT: token("danger"),
          strong: token("danger-strong"),
        },
      },
      borderColor: {
        DEFAULT: "rgb(var(--color-line))",
      },
    },
  },
  plugins: [],
}
