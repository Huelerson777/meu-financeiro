import { createUserWithData, deleteUser } from './support/api';

/** Roda depois que backend e frontend estão no ar: recria o usuário de teste. */
export default async function globalSetup() {
  await deleteUser(); // sobra de uma execução interrompida
  await createUserWithData();
}
