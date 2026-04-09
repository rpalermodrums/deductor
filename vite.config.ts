import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

export default defineConfig({
  server: {
    port: 3000,
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tanstackStart(),
    // React's Vite plugin must come after Start's Vite plugin
    viteReact(),
  ],
  ssr: {
    // Ensure Node-only packages are never bundled into the client
    noExternal: [],
  },
  optimizeDeps: {
    exclude: [
      "better-sqlite3",
      "googleapis",
      "openai",
      "pdf-parse",
    ],
  },
})
