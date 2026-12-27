/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        agency: {
          bg: 'rgb(var(--c-bg) / <alpha-value>)',
          bgSecondary: 'rgb(var(--c-bg-secondary) / <alpha-value>)',
          card: 'rgb(var(--c-card) / <alpha-value>)',
          surface: 'rgb(var(--c-surface) / <alpha-value>)',
          navy: 'rgb(var(--c-navy) / <alpha-value>)',
          accent: 'rgb(var(--c-accent) / <alpha-value>)',
          accentHover: 'rgb(var(--c-accent-hover) / <alpha-value>)',
          accentText: 'rgb(var(--c-on-accent) / <alpha-value>)',
          accentGlow: 'var(--c-accent-glow)',
          warning: 'rgb(var(--c-danger) / <alpha-value>)',
          danger: 'rgb(var(--c-danger) / <alpha-value>)',
          amber: 'rgb(var(--c-amber) / <alpha-value>)',
          border: 'rgb(var(--c-border) / <alpha-value>)',
          borderLight: 'rgb(var(--c-border-light) / <alpha-value>)',
          text: 'rgb(var(--c-text) / <alpha-value>)',
          muted: 'rgb(var(--c-muted) / <alpha-value>)',
          dark: 'rgb(var(--c-on-accent) / <alpha-value>)',
          ink: 'rgb(var(--c-text) / <alpha-value>)',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'SF Mono', 'Menlo', 'Monaco', 'Courier New', 'monospace'],
        sans: ['Avenir Next', 'Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Iowan Old Style', 'Palatino Linotype', 'Georgia', 'serif'],
      },
      boxShadow: {
        'glow-sm': 'var(--shadow-accent-sm)',
        'glow-md': 'var(--shadow-accent-md)',
        'glow-lg': 'var(--shadow-accent-lg)',
        'card-dark': 'var(--shadow-card)',
        'card-soft': '0 10px 30px -12px rgba(23, 28, 36, 0.10), 0 1px 3px rgba(23, 28, 36, 0.06)',
      },
      backgroundImage: {
        'radar-grid': 'radial-gradient(circle at 50% 50%, var(--c-radar-tint) 0%, transparent 70%)',
        'grid-pattern': 'linear-gradient(to right, rgba(23, 28, 36, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(23, 28, 36, 0.04) 1px, transparent 1px)',
      },
      animation: {
        'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'radar-spin': 'radarSpin 8s linear infinite',
        'spin-slow': 'spin 6s linear infinite',
        'fade-in': 'fadeIn 0.25s ease-out',
      },
      keyframes: {
        radarSpin: {
          'from': { transform: 'rotate(0deg)' },
          'to': { transform: 'rotate(360deg)' },
        },
        fadeIn: {
          'from': { opacity: '0' },
          'to': { opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
