/*
 * Create the scrypt hash to put in a notary accounts file.
 *   npm run hash-password --workspace=packages/backend -- "the password"
 * The password is read from the argument (or from the NOTARY_PASSWORD environment variable) and never stored.
 */
import { hashPassword } from '../src/modules/auth/notary-accounts';

const password = process.argv[2] ?? process.env.NOTARY_PASSWORD;
if (!password || password.length < 12) {
  console.error('Usage: npm run hash-password --workspace=packages/backend -- "<password of at least 12 characters>"');
  process.exit(1);
}
console.log(hashPassword(password));
