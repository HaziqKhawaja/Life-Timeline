import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authMode, isValidSession } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/login") return NextResponse.next();

  if (authMode() === "misconfigured") {
    return new NextResponse("APP_PASSWORD is not set. Add it in the deployment's environment variables.", { status: 503 });
  }
  if (await isValidSession(request.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();

  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Everything except Next's static assets and icons, which carry no data.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|ico)$).*)"],
};
