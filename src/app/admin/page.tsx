
"use client";

import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { auth } from "@/lib/firebase";
import styles from "./admin.module.css";

type UserRole = "READER" | "EDITOR" | "ADMIN";
type BalanceOperation = "ADD" | "REMOVE";

interface AdminUser {
  uid: string;
  email: string | null;
  role: UserRole;
  balanceGrosze: number | null;
  createdAt: string | null;
}

function formatDate(date: string | null): string {
  if (!date) return "Brak informacji";

  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatMoney(grosze: number | null): string {
  if (grosze === null) return "Brak danych";

  return new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency: "PLN",
  }).format(grosze / 100);
}

export default function AdminPage() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const [balanceUid, setBalanceUid] = useState<string | null>(null);
  const [balanceOperation, setBalanceOperation] =
    useState<BalanceOperation>("ADD");
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceReason, setBalanceReason] = useState("");
  const [adjustingBalance, setAdjustingBalance] = useState(false);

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

  function openBalanceForm(uid: string) {
    setBalanceUid(uid);
    setBalanceOperation("ADD");
    setBalanceAmount("");
    setBalanceReason("");
    setError("");
    setMessage("");
  }

  async function handleBalanceAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!currentUser || !balanceUid) return;

    const normalizedAmount = balanceAmount.trim().replace(",", ".");
    const amount = Number(normalizedAmount);

    if (
      !Number.isFinite(amount) ||
      !Number.isSafeInteger(amount * 100) ||
      amount <= 0 ||
      amount > 100000
    ) {
      setError("Podaj prawidłową kwotę od 0,01 do 100 000 PLN, maksymalnie dwa miejsca po przecinku.");
      return;
    }

    setError("");
    setMessage("");
    setAdjustingBalance(true);

    try {
      const token = await currentUser.getIdToken();

      const response = await fetch("/api/v1/admin/users/balance", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          uid: balanceUid,
          operation: balanceOperation,
          amountGrosze: Math.round(amount * 100),
          reason: balanceReason.trim(),
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Nie udało się zmienić salda."
        );
      }

      setUsers((previousUsers) =>
        previousUsers.map((user) =>
          user.uid === balanceUid
            ? { ...user, balanceGrosze: result.newBalanceGrosze }
            : user
        )
      );

      setMessage(
        `Saldo użytkownika zostało zmienione. Nowe saldo: ${formatMoney(result.newBalanceGrosze)}.`
      );

      setBalanceUid(null);
      setBalanceAmount("");
      setBalanceReason("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd."
      );
    } finally {
      setAdjustingBalance(false);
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
              Zarządzanie użytkownikami, uprawnieniami i saldami portfeli.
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
            disabled={updatingUid !== null || adjustingBalance}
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
              const isBalanceFormOpen = balanceUid === user.uid;

              return (
                <article className={styles.user} key={user.uid}>
                  <div className={styles.userInfo}>
                    <strong>{user.email ?? "Brak adresu e-mail"}</strong>

                    <span>
                      Konto utworzone: {formatDate(user.createdAt)}
                    </span>

                    <span>
                      Saldo portfela: <strong>{formatMoney(user.balanceGrosze)}</strong>
                    </span>

                    {isCurrentUser && (
                      <span className={styles.currentUser}>
                        Twoje konto
                      </span>
                    )}
                  </div>

                  <div className={styles.roleControl}>
                    <label htmlFor={`role-${user.uid}`}>Rola</label>

                    <select
                      id={`role-${user.uid}`}
                      value={user.role}
                      disabled={isCurrentUser || updatingUid !== null || adjustingBalance}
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

                    <button
                      type="button"
                      className={styles.refreshButton}
                      disabled={adjustingBalance || updatingUid !== null}
                      onClick={() =>
                        isBalanceFormOpen
                          ? setBalanceUid(null)
                          : openBalanceForm(user.uid)
                      }
                    >
                      {isBalanceFormOpen ? "Anuluj" : "Zarządzaj saldem"}
                    </button>
                  </div>

                  {isBalanceFormOpen && (
                    <form
                      className={styles.balanceForm}
                      onSubmit={handleBalanceAdjustment}
                    >
                      <h3>
                        Zmiana salda: {user.email ?? user.uid}
                      </h3>

                      <label htmlFor={`operation-${user.uid}`}>
                        Rodzaj operacji
                      </label>
                      <select
                        id={`operation-${user.uid}`}
                        value={balanceOperation}
                        onChange={(event) =>
                          setBalanceOperation(event.target.value as BalanceOperation)
                        }
                        disabled={adjustingBalance}
                      >
                        <option value="ADD">Dodaj środki</option>
                        <option value="REMOVE">Odejmij środki</option>
                      </select>

                      <label htmlFor={`amount-${user.uid}`}>
                        Kwota (PLN)
                      </label>
                      <input
                        id={`amount-${user.uid}`}
                        type="text"
                        inputMode="decimal"
                        placeholder="np. 25,00"
                        value={balanceAmount}
                        onChange={(event) => setBalanceAmount(event.target.value)}
                        maxLength={12}
                        required
                        disabled={adjustingBalance}
                      />

                      <label htmlFor={`reason-${user.uid}`}>
                        Uzasadnienie operacji
                      </label>
                      <textarea
                        id={`reason-${user.uid}`}
                        placeholder="Opcjonalnie: podaj powód zmiany salda..."
                        value={balanceReason}
                        onChange={(event) => setBalanceReason(event.target.value)}
                        maxLength={250}
                        rows={3}
                        disabled={adjustingBalance}
                      />

                      <button
                        type="submit"
                        className={styles.refreshButton}
                        disabled={adjustingBalance}
                      >
                        {adjustingBalance
                          ? "Zapisywanie..."
                          : "Zatwierdź zmianę salda"}
                      </button>
                    </form>
                  )}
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
