import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [solid({ compiler: 'native' }), tailwindcss()],
	resolve: { tsconfigPaths: true },
	publicDir: 'public',
	build: { outDir: 'build', reportCompressedSize: false },
	server: {
		proxy: {
			'/api/ws': { target: 'ws://localhost:12345', ws: true, rewriteWsOrigin: true },
			'/api': 'http://localhost:12345'
		},
		host: true
	}
});
