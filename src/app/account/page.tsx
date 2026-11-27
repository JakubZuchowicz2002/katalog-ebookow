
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

interface UserProfile {
  uid: string;
  email: string | null;
  role: string;
  balanceGrosze: number;
  createdAt: string | null;
}

interface WalletTransaction {
  id: string;
  amountGrosze: number;
  type: string;
  description: string;
  createdAt: string | null;
}

interface Purchase {
  id: string;
  bookId: string;
  bookTitle: string;
  priceGrosze: number;
  status: string;
  contentMode: string;
  createdAt: string | null;
}

type ProfileStatus = "pending" | "ready" | "error";

function formatMoney(amountGrosze: number): string {
  return new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency: "PLN",
  }).format(amountGrosze / 100);
}

function formatDate(date: string | null): string {
  if (!date) return "Brak informacji";

  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(date));
}

export default function AccountPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);

  const [openingBookId, setOpeningBookId] = useState<string | null>(null);
  const [bookAccessError, setBookAccessError] = useState("");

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
          setProfile(null);
          setTransactions([]);
          setPurchases([]);
          setProfileStatus("pending");
          return;
        }

        setProfileStatus("pending");
        setProfile(null);
        setTransactions([]);
        setPurchases([]);
        setProfileMessage("");
        setError("");

        try {
          const idToken = await currentUser.getIdToken();

          // Inicjalizacja profilu.
          const initializeResponse = await fetch(
            "/api/v1/profile/initialize",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${idToken}`,
              },
            }
          );

          const initializeResult = await initializeResponse
            .json()
            .catch(() => null);

          if (!initializeResponse.ok) {
            throw new Error(
              initializeResult?.error ??
                "Nie udało się przygotować profilu."
            );
          }

          // Pobranie profilu, portfela i zakupów.
          const profileResponse = await fetch(
            "/api/v1/profile",
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${idToken}`,
              },
              cache: "no-store",
            }
          );

          const profileResult = await profileResponse
            .json()
            .catch(() => null);

          if (!profileResponse.ok) {
            throw new Error(
              profileResult?.error ??
                "Nie udało się pobrać danych konta."
            );
          }

          if (!active) return;

          setProfile(profileResult.profile);
          setTransactions(profileResult.walletTransactions ?? []);
          setPurchases(
            (profileResult.purchases ?? []).filter(
              (purchase: Purchase) => purchase.status === "ACTIVE"
            )
          );

          setProfileStatus("ready");

          if (initializeResult.profileCreated) {
            setProfileMessage(
              "Utworzono profil i przyznano 150,00 zł środków demonstracyjnych."
            );
          } else {
            setProfileMessage(
              "Dane konta zostały poprawnie pobrane."
            );
          }
        } catch (err) {
          console.error("Account initialization error:", err);

          if (!active) return;

          setProfileStatus("error");

          setError(
            err instanceof Error
              ? err.message
              : "Wystąpił nieoczekiwany błąd."
          );
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

    async function handleOpenEbook(bookId: string) {
    if (!user) {
      setBookAccessError("Musisz być zalogowany, aby otworzyć książkę.");
      return;
    }

    setOpeningBookId(bookId);
    setBookAccessError("");

    try {
      const idToken = await user.getIdToken();

      const response = await fetch(
        `/api/v1/books/${encodeURIComponent(bookId)}/access`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Nie udało się uzyskać dostępu do książki."
        );
      }

      window.location.assign(
        `/ebooks/${encodeURIComponent(bookId)}/book.epub`
      );
    } catch (err) {
      setBookAccessError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd."
      );
    } finally {
      setOpeningBookId(null);
    }
  }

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

        <nav className={styles.accountNavigation}>
          <Link className={styles.link} href="/catalog">
            Przejdź do katalogu
          </Link>

          {profile?.role === "ADMIN" && (
            <Link className={styles.link} href="/admin">
              Panel administratora
            </Link>
          )}

          {profile?.role === "EDITOR" && (
            <Link className={styles.link} href="/editor">
              Panel redaktora
            </Link>
          )}

          <Link className={styles.link} href="/">
            Strona główna
          </Link>
        </nav>

        <div className={styles.userEmail}>
          <strong>Adres e-mail:</strong>
          <br />
          {user.email}
        </div>

        {profileStatus === "pending" && (
          <p className={styles.loading}>
            Pobieranie danych konta...
          </p>
        )}

        {profileStatus === "error" && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}

        {profileStatus === "ready" && profile && (
          <>
            <div className={styles.walletCard}>
              <span className={styles.walletLabel}>
                PORTFEL DEMONSTRACYJNY
              </span>

              <div className={styles.walletAmount}>
                {formatMoney(profile.balanceGrosze)}
              </div>

              <span className={styles.walletDescription}>
                Środki do wykorzystania na zakup e-booków
              </span>
            </div>

            <div className={styles.profileDetails}>
              <div>
                <span>Rola użytkownika</span>
                <strong>{profile.role}</strong>
              </div>

              <div>
                <span>Data utworzenia konta</span>
                <strong>{formatDate(profile.createdAt)}</strong>
              </div>
            </div>

            <div className={styles.transactions}>
              <h2>Moja biblioteka</h2>

              {purchases.length === 0 ? (
                <p className={styles.emptyState}>
                  Nie masz jeszcze zakupionych książek.
                </p>
              ) : (
                <div className={styles.transactionList}>
                  {purchases.map((purchase) => (
                    <div
                      className={styles.transaction}
                      key={purchase.id}
                    >
                      <div className={styles.transactionInfo}>
                        <strong>{purchase.bookTitle}</strong>

                        <span>
                          Zakupiono: {formatDate(purchase.createdAt)}
                        </span>

                        <button
                          className={styles.button}
                          type="button"
                          disabled={openingBookId !== null}
                          onClick={() => handleOpenEbook(purchase.bookId)}
                        >
                          {openingBookId === purchase.bookId
                            ? "Przygotowywanie dostępu..."
                            : "Otwórz e-book"}
                        </button>

                        <Link
                          className={styles.link}
                          href={`/book/${encodeURIComponent(purchase.bookId)}`}
                        >
                          Zobacz szczegóły
                        </Link>
                      </div>

                      <strong>
                        {formatMoney(purchase.priceGrosze)}
                      </strong>
                    </div>
                  ))}
                  {bookAccessError && (
                  <div className={styles.error} role="alert">
                    {bookAccessError}
                  </div>
                )}
                </div>
              )}
            </div>

            <div className={styles.transactions}>
              <h2>Historia operacji</h2>

              {transactions.length === 0 ? (
                <p className={styles.emptyState}>
                  Brak operacji na koncie.
                </p>
              ) : (
                <div className={styles.transactionList}>
                  {transactions.map((transaction) => (
                    <div
                      className={styles.transaction}
                      key={transaction.id}
                    >
                      <div className={styles.transactionInfo}>
                        <strong>{transaction.description}</strong>

                        <span>
                          {formatDate(transaction.createdAt)}
                        </span>
                      </div>

                      <strong
                        className={
                          transaction.amountGrosze >= 0
                            ? styles.transactionPositive
                            : styles.transactionNegative
                        }
                      >
                        {transaction.amountGrosze > 0 ? "+" : ""}
                        {formatMoney(transaction.amountGrosze)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className={styles.profileMessage}>
              {profileMessage}
            </p>
          </>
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
