import { defineEnvVars } from '@sveltejs/kit/env';

/** Optional, so that the app builds without it. The page then says what is missing. */
const optional = (description: string) => ({
	description,
	static: true,
	schema: (value: string | undefined) => value?.trim() || undefined
});

/** Never write the values into the repository, see docs/deployment.md. */
export const variables = defineEnvVars({
	SITE_ORIGIN: {
		description: 'Address of the live app, such as https://example.com',
		public: true,
		static: true,
		// A wrong address stops the build. Otherwise nobody would notice the broken previews.
		schema: (value: string | undefined) =>
			value?.trim() ? new URL(value.trim()).origin : undefined
	},
	LEGAL_NAME: optional('Full name of the operator'),
	LEGAL_STREET: optional('Street and house number'),
	LEGAL_CITY: optional('Postal code and town'),
	LEGAL_EMAIL: optional('Email address'),
	LEGAL_PHONE: optional('Phone number, may stay empty')
});
