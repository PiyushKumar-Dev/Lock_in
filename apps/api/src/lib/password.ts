import bcrypt from 'bcrypt';

const COST = process.env.NODE_ENV === 'test' ? 4 : 12;

export const hashPassword = (plain: string) => bcrypt.hash(plain, COST);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
let dummyHash: string | null = null;
export async function burnPasswordCheck(plain: string) {
  dummyHash ??= await bcrypt.hash('not-a-real-password', COST);
  await bcrypt.compare(plain, dummyHash);
}
