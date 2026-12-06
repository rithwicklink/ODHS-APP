// Environment variables for the web app (SvelteKit 3: read them from `$app/env/public`).
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_API_BASE_URL: {
		public: true,
		description: 'Base URL of the Need backend API, including /v1. Example: https://api.need.example/v1',
		schema: (value) => (value?.trim() || 'http://localhost:8000/v1').replace(/\/+$/, '')
	}
});
