"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { auth } from "@/lib/firebase";
import { getAuthErrorMessage } from "@/lib/firebase-auth-errors";

import styles from "../auth.module.css";

export default function AccountPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  async function handleLogout() {
    setError("");

    try {
      await signOut(auth);
      router.replace("/login");
    } catch (err) {
      setError(getAuthErrorMessage(err));
    }
  }

  if (loading) {
    return (
      <main className={styles.page}>
        <p className={styles.loading}>Sprawdzanie sesji...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <h1 className={styles.heading}>Brak logowania</h1>

          <p className={styles.description}>
            Zaloguj się, aby przejść do swojego konta.
          </p>

          <Link className={styles.link} href="/login">
            Przejdź do logowania
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <h1 className={styles.heading}>Twoje konto</h1>

        <p className={styles.description}>
          Zalogowano pomyślnie.
        </p>

        <div className={styles.userEmail}>
          <strong>Adres e-mail:</strong>
          <br />
          {user.email}
        </div>

        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}

        <button
          className={styles.button}
          type="button"
          onClick={handleLogout}
        >
          Wyloguj się
        </button>
      </section>
    </main>
  );
}