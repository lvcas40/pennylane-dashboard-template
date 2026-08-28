// Authentification v1 : un mot de passe unique partagé (DASHBOARD_PASSWORD).
// Le cookie ne contient PAS le mot de passe, mais une empreinte SHA-256.
// => même si quelqu'un lit le cookie, il n'a pas le mot de passe.
// Ce code tourne aussi bien côté proxy (Edge) que côté route (Node) :
// on utilise l'API Web Crypto disponible dans les deux.

export const AUTH_COOKIE = "cena_auth";

/** Empreinte du mot de passe, servant de jeton de session. */
export async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`cena-cafe::${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Jeton attendu, calculé depuis la variable d'environnement. null si non configuré. */
export async function expectedToken(): Promise<string | null> {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return null;
  return sessionToken(password);
}

// --- Multi-utilisateurs : un mot de passe par personne (variables d'env) ------
// DASHBOARD_PASSWORD = utilisateur 1 · DASHBOARD_PASSWORD_2 = utilisateur 2. Pour ajouter
// quelqu'un : nouvelle variable + une ligne ici. Rien n'est stocké en clair dans
// le code (les mots de passe vivent dans l'environnement, jamais committés).
function validPasswords(): string[] {
  return [process.env.DASHBOARD_PASSWORD, process.env.DASHBOARD_PASSWORD_2].filter(
    (p): p is string => Boolean(p),
  );
}

/** true si au moins un mot de passe est configuré. */
export function passwordConfigured(): boolean {
  return validPasswords().length > 0;
}

/** Le mot de passe soumis correspond-il à un utilisateur ? */
export function isValidPassword(submitted: string): boolean {
  return validPasswords().includes(submitted);
}

/** Jetons de session acceptés (un par utilisateur). */
export async function expectedTokens(): Promise<string[]> {
  return Promise.all(validPasswords().map(sessionToken));
}
