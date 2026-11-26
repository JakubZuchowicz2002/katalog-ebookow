
"use client";

import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { auth } from "@/lib/firebase";
import styles from "./admin.module.css";

type UserRole = "READER" | "EDITOR" | "ADMIN";

interface AdminUser {
  uid: string;
  email: string | null;
  role: UserRole;
  createdAt: string | null;
}

function formatDate(date: string | null): string {
  if (!date) return "Brak informacji";

  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(date));
}

export default function AdminPage() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const loadUsers = useCallback(async (user: User) => {
    setLoading(true);
    setError("");

    try {
      const token = await user.getIdToken();

      const response = await fetch("/api/v1/admin/users", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 403) {
          router.replace("/account");
          return;
        }

        throw new Error(
          result?.error ?? "Nie udało się pobrać użytkowników."
        );
      }

      setUsers(result.users ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);

      if (!user) {
        router.replace("/login");
        setLoading(false);
        return;
      }

      await loadUsers(user);
    });

    return () => unsubscribe();
  }, [loadUsers, router]);

  async function handleRoleChange(
    targetUid: string,
    newRole: UserRole
  ) {
    if (!currentUser) return;

    setError("");
    setMessage("");
    setUpdatingUid(targetUid);

    try {
      const token = await currentUser.getIdToken();

      const response = await fetch("/api/v1/admin/users", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uid: targetUid,
          role: newRole,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Nie udało się zmienić roli."
        );
      }

      setUsers((previousUsers) =>
        previousUsers.map((user) =>
          user.uid === targetUid
            ? { ...user, role: newRole }
            : user
        )
      );

      setMessage("Rola użytkownika została zmieniona.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd."
      );
    } finally {
      setUpdatingUid(null);
    }
  }

  async function handleLogout() {
    await signOut(auth);
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <p className={styles.loading}>Ładowanie panelu...</p>
        </section>
      </main>
    );
  }

  if (!currentUser) {
    return null;
  }

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>KATALOG E-BOOKÓW</span>
            <h1 className={styles.heading}>Panel administratora</h1>
            <p className={styles.description}>
              Zarządzanie użytkownikami i uprawnieniami.
            </p>
          </div>

          <span className={styles.adminBadge}>ADMIN</span>
        </header>

        <nav className={styles.navigation}>
          <Link href="/account">Moje konto</Link>
          <Link href="/catalog">Katalog</Link>
          <Link href="/">Strona główna</Link>
        </nav>

        <div className={styles.sectionHeader}>
          <div>
            <h2>Użytkownicy</h2>
            <p>Liczba kont: {users.length}</p>
          </div>

          <button
            type="button"
            className={styles.refreshButton}
            onClick={() => loadUsers(currentUser)}
            disabled={updatingUid !== null}
          >
            Odśwież
          </button>
        </div>

        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}

        {message && (
          <div className={styles.success} role="status">
            {message}
          </div>
        )}

        {users.length === 0 && !error ? (
          <p className={styles.emptyState}>
            Brak użytkowników do wyświetlenia.
          </p>
        ) : (
          <div className={styles.userList}>
            {users.map((user) => {
              const isCurrentUser = user.uid === currentUser.uid;

              return (
                <article className={styles.user} key={user.uid}>
                  <div className={styles.userInfo}>
                    <strong>{user.email ?? "Brak adresu e-mail"}</strong>

                    <span>
                      Konto utworzone: {formatDate(user.createdAt)}
                    </span>

                    {isCurrentUser && (
                      <span className={styles.currentUser}>
                        Twoje konto
                      </span>
                    )}
                  </div>

                  <div className={styles.roleControl}>
                    <label htmlFor={`role-${user.uid}`}>
                      Rola
                    </label>

                    <select
                      id={`role-${user.uid}`}
                      value={user.role}
                      disabled={isCurrentUser || updatingUid !== null}
                      onChange={(event) =>
                        handleRoleChange(
                          user.uid,
                          event.target.value as UserRole
                        )
                      }
                    >
                      <option value="READER">READER</option>
                      <option value="EDITOR">EDITOR</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>

                    {updatingUid === user.uid && (
                      <span className={styles.updating}>
                        Zapisywanie...
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.logoutButton}
            onClick={handleLogout}
          >
            Wyloguj się
          </button>
        </footer>
      </section>
    </main>
  );
}
