// Server-side session helpers. Client Components import from "./roles" instead.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MATRIX, SESSION_COOKIE, type Session } from "./roles";

export { SESSION_COOKIE, ROLE_LABEL, MATRIX, can, type Session, type Permission } from "./roles";

/** Server-side session read (demo mode: signed-in role stored in a cookie;
 *  Supabase mode: middleware verifies the Supabase session and mirrors the
 *  role claim into the same cookie shape). */
export function getSession(): Session | null {
  const raw = cookies().get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Session;
    if (!parsed?.role || !(parsed.role in MATRIX)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Like getSession, but redirects to /login when the cookie is missing or
 *  invalid. Use in every protected page so a tampered or expired cookie can
 *  never reach rendering code as null. */
export function requireSession(): Session {
  const session = getSession();
  if (!session) redirect("/login");
  return session;
}
