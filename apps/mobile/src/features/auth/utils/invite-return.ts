// Un lien d'invitation ouvert sans session passe par la page de connexion avec
// le code dans `next`. On ne rend que le code, jamais un chemin libre : la page
// de connexion ne peut pas rediriger vers un site externe.
export function inviteCodeFromParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined) return null;
  const code = raw.trim();
  return code.length === 0 ? null : code;
}
