import { defineConfig } from '@playwright/test';
export default defineConfig({
	testDir: './tests/e2e',
	use: {
		baseURL: 'http://127.0.0.1:4173',
		locale: 'zh-CN',
		timezoneId: 'Asia/Shanghai',
		launchOptions: { executablePath: process.env.CHROMIUM_PATH }
	},
	webServer: {
		command: 'bun run preview --host 127.0.0.1 --port 4173 --strictPort',
		url: 'http://127.0.0.1:4173'
	}
});
