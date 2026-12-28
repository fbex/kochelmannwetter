import { LEGAL_CITY, LEGAL_EMAIL, LEGAL_NAME, LEGAL_PHONE, LEGAL_STREET } from '$app/env/private';

// Plain documents. Without scripts, nothing can go wrong when Cloudflare hides the email address from bots.
export const csr = false;

const required = {
	Name: LEGAL_NAME,
	'Straße und Hausnummer': LEGAL_STREET,
	'Postleitzahl und Ort': LEGAL_CITY,
	'E-Mail-Adresse': LEGAL_EMAIL
};
const missing = Object.entries(required)
	.filter(([, value]) => !value)
	.map(([label]) => label);

if (missing.length > 0) {
	console.warn(`Impressum is incomplete: ${missing.join(', ')}. See docs/deployment.md.`);
}

export const load = () => ({
	operator: {
		name: LEGAL_NAME,
		street: LEGAL_STREET,
		city: LEGAL_CITY,
		email: LEGAL_EMAIL,
		phone: LEGAL_PHONE,
		missing
	}
});
