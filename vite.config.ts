import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: [
      'react',
      'react-dom',
      'three',
      '@react-three/fiber',
      '@react-three/rapier',
      '@dimforge/rapier3d-compat',
      '@pinkaphant/ecctrl',
    ],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/@react-three/fiber') ||
            id.includes('node_modules/@react-three/drei') ||
            id.includes('node_modules/three-stdlib') ||
            id.includes('node_modules/maath') ||
            id.includes('node_modules/its-fine')
          ) {
            return 'r3f-ecosystem';
          }
          if (id.includes('node_modules/three/') || id.includes('node_modules/three-mesh-bvh')) {
            return 'three-core';
          }
          return undefined;
        },
      },
    },
  },
});
