import type { Config } from 'tailwindcss'

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 新方向浅底设计系统(Pinterest 式产品发现)。旧深色页面不受影响。
        brand: { DEFAULT: '#0e7c66', soft: '#e3f0ea', ink: '#0a5f4d' },
        sand: { DEFAULT: '#f4f2ee', surface: '#ffffff', s2: '#faf8f4', chip: '#f1efe8' },
        ink: { DEFAULT: '#1c201d', dim: '#61695f', faint: '#9aa197' },
        line: { DEFAULT: '#e7e3da', strong: '#dcd7cc' },
      },
      fontFamily: {
        sans: [
          '-apple-system', 'Segoe UI', 'system-ui', 'PingFang SC',
          'Microsoft YaHei', 'Hiragino Sans GB', 'sans-serif',
        ],
        mono: ['ui-monospace', 'SF Mono', 'Cascadia Code', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(30,40,30,0.04), 0 1px 0 rgba(30,40,30,0.02)',
        lift: '0 20px 50px -24px rgba(25,45,35,0.34)',
      },
    },
  },
  plugins: [],
} satisfies Config
