"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { AUTH_COOKIE, SESSION_MAX_AGE, authMode, checkPassword, isValidSession, sessionToken } from "@/lib/auth";
import { TIMELINE_TAG } from "@/lib/getTimeline";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (authMode() !== "enabled") redirect("/");
  const ok = await checkPassword(String(form.get("password") ?? ""));
  if (!ok) {
    // Slow down guessing.
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Wrong password." };
  }
  (await cookies()).set(AUTH_COOKIE, await sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect("/login");
}

/** Drop the cached copy of the Google Doc so the next render re-fetches it. */
export async function refreshTimeline() {
  // Server actions are reachable by POST from anywhere; check the session here too, not only in the proxy.
  if (!(await isValidSession((await cookies()).get(AUTH_COOKIE)?.value))) throw new Error("Not signed in");
  updateTag(TIMELINE_TAG);
}
