import type { Metadata } from "next";
import LoginForm from "./LoginForm";
import s from "./login.module.css";

export const metadata: Metadata = { title: "Sign in · Life Timeline" };

export default function LoginPage() {
  return (
    <main className={s.wrap}>
      <div className={s.card}>
        <h1 className={s.title}>Life Timeline</h1>
        <p className={s.sub}>Enter the password to continue.</p>
        <LoginForm />
      </div>
    </main>
  );
}
