import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";

const AUTH_ONLY_PATHS = ["/login", "/register"];
const ROLE_SENSITIVE_PATHS = ["/", "/hub", "/results", "/login", "/register"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
      },
    },
  });

  // Do not add logic between createServerClient() and getUser(). A mistake here
  // can make it very hard to debug users being randomly logged out.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isEducatorPath = pathname === "/educator" || pathname.startsWith("/educator/");
  const isPlayPath = pathname.startsWith("/play/");

  // Middleware refreshes the session cookie, keeps signed-in users out of the
  // auth-only pages, and gates /educator/* to educators only while bouncing
  // educators away from the student game routes (/, /hub, /play/*, /results)
  // back to /educator. Note: the *immediate* post-login/register redirect to
  // /educator is resolved directly in login/register actions.ts instead of
  // here — a Server Action's redirect("/") can be served from the client
  // router cache (the pre-login page) without re-invoking middleware, so
  // this block alone isn't reliable right after sign-in. It still matters
  // for other navigations (fresh tab, bookmark, typed URL, /educator/* guard).
  if (user && (ROLE_SENSITIVE_PATHS.includes(pathname) || isEducatorPath || isPlayPath)) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
    const isEducator = profile?.role === "educator";

    if (isEducator && (ROLE_SENSITIVE_PATHS.includes(pathname) || isPlayPath)) {
      const url = request.nextUrl.clone();
      url.pathname = "/educator";
      return NextResponse.redirect(url);
    }

    if (isEducatorPath && !isEducator) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (AUTH_ONLY_PATHS.includes(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    return supabaseResponse;
  }

  if (!user && isEducatorPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
