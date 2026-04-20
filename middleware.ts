import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

// Idle timeout: 24h of inactivity → force re-login.
const IDLE_MS = 24 * 60 * 60 * 1000;
const LAST_SEEN_COOKIE = "pv-last-seen";

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (n: string) => req.cookies.get(n)?.value,
        set: (n: string, v: string, opts: CookieOptions) => {
          res.cookies.set({ name: n, value: v, ...opts });
        },
        remove: (n: string, opts: CookieOptions) => {
          res.cookies.set({ name: n, value: "", ...opts });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  // Idle-session enforcement: sign out if last activity older than IDLE_MS.
  if (user) {
    const last = req.cookies.get(LAST_SEEN_COOKIE)?.value;
    const now = Date.now();
    if (last && now - Number(last) > IDLE_MS) {
      await supabase.auth.signOut();
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("idle", "1");
      const redirect = NextResponse.redirect(url);
      redirect.cookies.set({ name: LAST_SEEN_COOKIE, value: "", maxAge: 0, path: "/" });
      return redirect;
    }
    res.cookies.set({
      name: LAST_SEEN_COOKIE,
      value: String(now),
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // refresh the rolling window
    });
  }

  return res;
}

export const config = {
  matcher: [
    // Run on all paths except static assets and auth callback
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
