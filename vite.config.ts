import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/')
          if (!normalized.includes('node_modules')) return undefined
          if (
            normalized.includes('@dimforge/rapier3d-compat') ||
            normalized.includes('@react-three/rapier')
          ) {
            return 'vendor-rapier'
          }
          if (
            normalized.includes('/node_modules/three/') ||
            normalized.includes('/node_modules/three-stdlib/') ||
            normalized.includes('@monogrid/gainmap-js')
          ) {
            return 'vendor-three'
          }
          if (
            normalized.includes('@react-three/fiber') ||
            normalized.includes('@react-three/drei') ||
            normalized.includes('react-reconciler') ||
            normalized.includes('its-fine') ||
            normalized.includes('zustand') ||
            normalized.includes('suspend-react') ||
            normalized.includes('react-use-measure')
          ) {
            return 'vendor-r3f'
          }
          if (
            normalized.includes('/node_modules/postprocessing/') ||
            normalized.includes('@react-three/postprocessing')
          ) {
            return 'vendor-postprocessing'
          }
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react'
          }
          return undefined
        },
      },
    },
  },
})
