
"use client";

import { FormEvent, useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { auth } from "@/lib/firebase";
import { getAuthErrorMessage } from "@/lib/firebase-auth-errors";

import styles from "../auth.module.css";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );

      router.replace("/account");
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <h1 className={styles.heading}>Logowanie</h1>

        <p className={styles.description}>
          Zaloguj się, aby uzyskać dostęp do swojego konta.
        </p>

        <form className={styles.form} onSubmit={handleLogin}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="email">
              Adres e-mail
            </label>

            <input
              className={styles.input}
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jan@example.com"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="password">
              Hasło
            </label>

            <input
              className={styles.input}
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Wpisz hasło"
              required
            />
          </div>

          {error && (
            <div className={styles.error} role="alert">
              {error}
            </div>
          )}

          <button
            className={styles.button}
            type="submit"
            disabled={loading}
          >
            {loading ? "Logowanie..." : "Zaloguj się"}
          </button>
        </form>

        <p className={styles.footer}>
          Nie masz jeszcze konta?{" "}
          <Link className={styles.link} href="/register">
            Zarejestruj się
          </Link>
        </p>

        <p className={styles.footer}>
          <Link className={styles.link} href="/catalog">
            Przeglądaj katalog bez logowania
          </Link>
        </p>

        <p className={styles.footer}>
          <Link className={styles.link} href="/">
            Strona główna
          </Link>
        </p>
      </section>
    </main>
  );
}
