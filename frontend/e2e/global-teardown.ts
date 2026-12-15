import { deleteUser } from './support/api';

export default async function globalTeardown() {
  if (process.env.E2E_KEEP_USER) return; // útil para investigar uma falha no app
  await deleteUser();
}
