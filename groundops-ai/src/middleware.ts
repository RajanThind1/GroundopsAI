import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/flights", "/gates", "/alerts", "/analytics", "/reports"];
const VALID_ROLES = new Set(["ADMIN", "OPERATIONS_MANAGER", "GROUND_SUPERVISOR", "GROUND_CREW", "VIEWER"]);

/** Route-level permission gates, enforced before any rendering starts.
 *  Mirrors the MATRIX in src/lib/auth/roles.ts (middleware runs on the edge
 *  runtime, so the map is duplicated here deliberately — keep in sync). */
const ROUTE_ROLES: Record<string, Set<string>> = {
  "/analytics": new Set(["ADMIN", "OPERATIONS_MANAGER", "GROUND_SUPERVISOR", "VIEWER"]),
};

function parseSession(raw: string | undefined): { role: string } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as { role?: string };
    if (typeof parsed?.role === "string" && VALID_ROLES.has(parsed.role)) return { role: parsed.role };
    return null;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  const session = parseSession(req.cookies.get("go_session")?.value);
  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    const res = NextResponse.redirect(url);
    res.cookies.delete("go_session"); // clear tampered/expired cookies
    return res;
  }

  for (const [route, roles] of Object.entries(ROUTE_ROLES)) {
    if ((pathname === route || pathname.startsWith(route + "/")) && !roles.has(session.role)) {
      const url = req.nextUrl.clone();
      url.pathname = "/dashboard";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/flights/:path*", "/gates/:path*", "/alerts/:path*", "/analytics/:path*", "/reports/:path*", "/dashboard", "/flights", "/gates", "/alerts", "/analytics", "/reports"],
};
