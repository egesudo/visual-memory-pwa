import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  worker: { format: 'es' }, // the CLIP worker imports transformers.js, which splits into chunks
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: 'index.html', spike: 'spike.html', lab: 'lab.html' } },
  },
});
