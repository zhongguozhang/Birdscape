import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [sveltekit()], build: { license: { fileName: 'DEPENDENCY_LICENSES.md' } } });
