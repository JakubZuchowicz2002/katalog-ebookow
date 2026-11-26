"use client";

import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signOut,
  User,
} from "firebase/auth";

import { useRouter } from "next/navigation";
import Link from "next/link";

import { auth } from "@/lib/firebase";
import { getAuthErrorMessage } from "@/lib/firebase-auth-errors";

import styles from "../auth.module.css";

type ProfileStatus = "pending" | "ready" | "error";

export default function AccountPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [profileStatus, setProfileStatus] =
    useState<ProfileStatus>("pending");

  const [profileMessage, setProfileMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        if (!active) return;

        setUser(currentUser);
        setLoading(false);

        if (!currentUser) {
          setProfileStatus("pending");
          return;
        }

        setProfileStatus("pending");
        setProfileMessage("");
        setError("");

        try {
          const idToken = await currentUser.getIdToken();

          const response = await fetch(
            "/api/v1/profile/initialize",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${idToken}`,
              },
            }
          );

          const result = await response.json();

          if (!response.ok) {
            throw new Error(
              result.error ?? "Nie udało się przygotować profilu."
            );
          }

          if (!active) return;

          setProfileStatus("ready");

          if (result.profileCreated) {
            setProfileMessage(
              "Profil utworzony. Przyznano 150,00 zł środków demonstracyjnych."
            );
          } else {
            setProfileMessage(
              "Profil już istnieje. Nie przyznano ponownie środków."
            );
          }
        } catch (err) {
          console.error("Profile initialization error:", err);

          if (!active) return;

          setProfileStatus("error");

          setError(
            err instanceof Error
              ? err.message
              : "Nie udało się przygotować profilu."
          );
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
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
        <p className={styles.loading}>
          Sprawdzanie sesji...
        </p>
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

        {profileStatus === "pending" && (
          <p className={styles.loading}>
            Przygotowywanie profilu i portfela...
          </p>
        )}

        {profileStatus === "ready" && (
          <div className={styles.description}>
            {profileMessage}
          </div>
        )}

        {profileStatus === "error" && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}

        {error && profileStatus !== "error" && (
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