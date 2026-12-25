import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // pré-empacota tudo de uma vez; sem isso o Vite reotimiza no meio do carregamento e duplica o React
  optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-dev-runtime', 'lucide-react', 'country-flag-icons/string/3x2', 'three', 'three/addons/controls/OrbitControls.js'] },
  test: { include: ['src/**/*.test.ts'] },
});
