"use client";

import { useActionState } from "react";
import { login, type LoginState } from "../actions";
import s from "./login.module.css";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className={s.form}>
      <input
        className={s.input}
        type="password"
        name="password"
        placeholder="Password"
        autoComplete="current-password"
        autoFocus
        required
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "login-error" : undefined}
      />
      <button className={s.button} disabled={pending}>
        {pending ? "Checking…" : "Unlock"}
      </button>
      <p id="login-error" className={s.error} role="alert">
        {state.error}
      </p>
    </form>
  );
}
