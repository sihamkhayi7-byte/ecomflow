import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    coverage: { reporter: ["text", "text-summary", "lcov", "json-summary"], include: ["src/**/*.{js,jsx}"], exclude: ["src/test/**", "**/*.test.*"] },
    setupFiles: ['./src/test/setup.js'],
  },
})
