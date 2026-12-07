import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#202124',
          secondary: '#5F6368',
        },
        line: '#DADCE0',
        primary: '#1A73E8',
        success: '#34A853',
        warning: '#FBBC04',
        danger: '#EA4335',
        fresh: {
          green: '#7CB342',
          carrot: '#FB8C00',
        },
      },
      borderRadius: {
        pill: '9999px',
        card: '16px',
      },
      boxShadow: {
        search: '0 1px 6px rgba(32, 33, 36, 0.14)',
        'search-hover': '0 2px 10px rgba(32, 33, 36, 0.2)',
        card: '0 1px 3px rgba(32, 33, 36, 0.08)',
      },
    },
  },
  plugins: [],
};

export default config;
