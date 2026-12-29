import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Marketing Suite front-end (React). Talks to the same Supabase backend
// and the existing /api OAuth proxy. Built output goes to dist/.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false },
})
