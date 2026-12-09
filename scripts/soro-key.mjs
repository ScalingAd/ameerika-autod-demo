import { randomBytes } from "node:crypto";

/**
 * Prints an API key in the shape Soro expects: the same format the plugin's
 * generate_api_key() produces, "soro_" + 64 hex characters.
 *
 * Put the value in Netlify as SORO_API_KEY and paste the same string into
 * Soro under Settings -> Connect -> WordPress.
 */
console.log(`soro_${randomBytes(32).toString("hex")}`);
