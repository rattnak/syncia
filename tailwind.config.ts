import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./components/**/*.{ts,tsx}', './app/**/*.{ts,tsx}', './lib/**/*.ts'],
  theme: { extend: {} },
  plugins: [],
}
export default config
