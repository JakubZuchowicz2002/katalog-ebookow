
"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { auth } from "@/lib/firebase";
import styles from "./Navbar.module.css";

type UserRole = "READER" | "EDITOR" | "ADMIN";

interface NavbarProps {
  variant?: "home" | "catalog";
}

export default function Navbar({
  variant = "catalog",
}: NavbarProps) {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;

      setUser(currentUser);
      setRole(null);

      if (!currentUser) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const token = await currentUser.getIdToken();

        const response = await fetch("/api/v1/profile/role", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Nie udało się pobrać roli użytkownika.");
        }

        const result = await response.json();

        if (active) {
          setRole(result.role as UserRole);
        }
      } catch (error) {
        console.error("Navbar role loading error:", error);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await signOut(auth);
      router.push("/");
      router.refresh();
    } catch (error) {
      console.error("Logout error:", error);
      setLoggingOut(false);
    }
  }

  return (
    <header
      className={`${styles.header} ${
        variant === "home" ? styles.homeHeader : styles.catalogHeader
      }`}
    >
      <Link href="/" className={styles.logo}>
        EBOOK<span>LIBRARY</span>
      </Link>

      <nav className={styles.navigation}>
        <Link href="/" className={styles.navLink}>
          Strona główna
        </Link>

        <Link href="/catalog" className={styles.navLink}>
          Katalog
        </Link>

        {!loading && (
          <>
            {!user ? (
              <>
                <Link href="/login" className={styles.navLink}>
                  Zaloguj się
                </Link>

                <Link href="/register" className={styles.primaryLink}>
                  Utwórz konto
                </Link>
              </>
            ) : (
              <>
                {role === "ADMIN" && (
                  <Link href="/admin" className={styles.navLink}>
                    Panel administratora
                  </Link>
                )}

                {role === "EDITOR" && (
                  <Link href="/editor" className={styles.navLink}>
                    Panel redaktora
                  </Link>
                )}

                <Link href="/account" className={styles.primaryLink}>
                  Moje konto
                </Link>

                <button
                  type="button"
                  className={styles.logoutButton}
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? "Wylogowywanie..." : "Wyloguj się"}
                </button>
              </>
            )}
          </>
        )}
      </nav>
    </header>
  );
}
