import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Build estático para o Netlify. Cada página vira uma entrada.
export default defineConfig({
    base: './',
    build: {
        outDir: 'dist',
        target: 'es2020',
        rollupOptions: {
            input: {
                site: resolve(import.meta.dirname, 'index.html'),
                olho: resolve(import.meta.dirname, 'prototype/eye-clock.html'),
                orbita: resolve(import.meta.dirname, 'prototype/orbita.html')
            }
        }
    },
    server: { host: true }
});
