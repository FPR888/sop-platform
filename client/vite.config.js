import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
  build: {
    target: 'esnext',
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  },
  server: {
    port: 5102,
    proxy: {
      '/api': {
        target: 'http://localhost:3102',
        changeOrigin: true,
      },
      '/sop-docs': {
        target: 'http://localhost:3102',
        changeOrigin: true,
      }
    }
  }
})
