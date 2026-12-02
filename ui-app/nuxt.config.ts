// https://nuxt.com/docs/api/configuration/nuxt-config

import { resolve } from 'path';

export default defineNuxtConfig({
	compatibilityDate: '2025-07-15',
	devtools: { enabled: true },
	alias: {
		'#': resolve(__dirname, '.'),
		'@': resolve(__dirname, 'app'),
		'~': resolve(__dirname, 'app'),
	},

	modules: ['@vueuse/nuxt', '@pinia/nuxt', 'vuetify-nuxt-module'],

	css: [
		'vuetify/styles',
		'~/assets/css/tailwind.css',
		'~/assets/scss/main.scss',
	],

	runtimeConfig: {
		sessionSecret: process.env.SESSION_SECRET || '',
		mongoUri: process.env.MONGODB_URI || '',
		mongoDbName: process.env.MONGODB_DB_NAME || '',
		gridFsBucketName: process.env.GRIDFS_BUCKET_NAME || 'resourceBucket',
		agentApiKey: process.env.OPENAI_API_KEY || '',
		agentModel: process.env.OPENAI_MODEL || '',
		agentPrompt: process.env.OPENAI_AGENT_PROMPT || '',
		agentSystemPrompt: process.env.OPENAI_SYSTEM_PROMPT || '',
		agentSkillPrompt: process.env.OPENAI_AGENT_SKILL_PROMPT || '',
		agentVectorStoreId: process.env.OPENAI_VECTOR_STORE_ID || '',
		agentSkillId: process.env.OPENAI_SKILL_ID || '',
		agentSkillVersion: process.env.OPENAI_SKILL_VERSION || '',
		public: {
			googleClientId: process.env.GOOGLE_CLIENT_ID || '',
		},
	},

	vite: {
		css: {
			preprocessorOptions: {
				scss: {
					additionalData: '@use "~/assets/scss/variables" as *;',
				},
			},
		},
		resolve: {
			alias: {
				'#': resolve(__dirname, '.'),
				'@': resolve(__dirname, 'app'),
				'~': resolve(__dirname, 'app'),
			},
		},

		server: {
			watch: {
				usePolling: true,
				interval: 100,
			},
		},
	},

	postcss: {
		plugins: {
			'@tailwindcss/postcss': {},
			autoprefixer: {},
		},
	},

	vuetify: {
		moduleOptions: {
			prefixComposables: true,
		},
		vuetifyOptions: {
			theme: {
				defaultTheme: 'light',
			},
		},
	},
});
