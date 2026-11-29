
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

import styles from "./account.module.css";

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
  authors: string[];
  coverUrl: string | null;
  priceGrosze: number;
  status: string;
  contentMode: string;
  createdAt: string | null;
}

interface SavedBook {
  id: string;
  bookId: string;
  bookTitle: string;
  authors: string[];
  coverUrl: string | null;
  priceGrosze: number;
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
  const [savedBooks, setSavedBooks] = useState<SavedBook[]>([]);

  const [openingBookId, setOpeningBookId] = useState<string | null>(null);
  const [bookAccessError, setBookAccessError] = useState("");
  const [savedBookAccessError, setSavedBookAccessError] = useState("");

  const [savedBookError, setSavedBookError] = useState("");
  const [removingSavedBookId, setRemovingSavedBookId] = useState<string | null>(
    null
  );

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
          setSavedBooks([]);
          setProfileStatus("pending");
          return;
        }

        setProfileStatus("pending");
        setProfile(null);
        setTransactions([]);
        setPurchases([]);
        setSavedBooks([]);
        setProfileMessage("");
        setError("");
        setBookAccessError("");
        setSavedBookAccessError("");
        setSavedBookError("");

        try {
          const idToken = await currentUser.getIdToken();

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

          setSavedBooks(profileResult.savedBooks ?? []);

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

  // Pobieranie e-booka z weryfikacją dostępu.
  async function handleDownloadEbook(
    bookId: string,
    source: "library" | "saved" = "library"
  ) {
    if (!user) {
      const message = "Musisz być zalogowany, aby pobrać książkę.";

      if (source === "saved") {
        setSavedBookAccessError(message);
      } else {
        setBookAccessError(message);
      }

      return;
    }

    setOpeningBookId(bookId);

    if (source === "saved") {
      setSavedBookAccessError("");
    } else {
      setBookAccessError("");
    }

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
      const message =
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd.";

      if (source === "saved") {
        setSavedBookAccessError(message);
      } else {
        setBookAccessError(message);
      }
    } finally {
      setOpeningBookId(null);
    }
  }

  // Usuwanie książki z listy zapisanych.
  async function handleRemoveSavedBook(bookId: string) {
    if (!user || removingSavedBookId !== null) {
      return;
    }

    setRemovingSavedBookId(bookId);
    setSavedBookError("");

    try {
      const idToken = await user.getIdToken();

      const response = await fetch("/api/v1/saved-books", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          bookId,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Nie udało się usunąć książki z zapisanych."
        );
      }

      setSavedBooks((current) =>
        current.filter((book) => book.bookId !== bookId)
      );
    } catch (err) {
      setSavedBookError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd."
      );
    } finally {
      setRemovingSavedBookId(null);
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
          Zarządzaj swoim portfelem, biblioteką i danymi konta.
        </p>

        <nav className={styles.accountNavigation}>
          <Link className={styles.link} href="/catalog">
            Katalog książek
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

            {/* Biblioteka zakupionych książek. */}
            <div className={styles.transactions}>
              <div className={styles.libraryHeader}>
                <h2>Moja biblioteka</h2>
                <span>{purchases.length} zakupionych książek</span>
              </div>

              {bookAccessError && (
                <div className={styles.error} role="alert">
                  {bookAccessError}
                </div>
              )}

              {purchases.length === 0 ? (
                <p className={styles.emptyState}>
                  Nie masz jeszcze zakupionych książek.
                </p>
              ) : (
                <div className={styles.libraryGrid}>
                  {purchases.map((purchase) => (
                    <article
                      className={styles.libraryCard}
                      key={purchase.id}
                    >
                      <Link
                        href={`/book/${encodeURIComponent(purchase.bookId)}`}
                        className={styles.libraryCover}
                      >
                        {purchase.coverUrl ? (
                          <img
                            src={purchase.coverUrl}
                            alt={`Okładka książki ${purchase.bookTitle}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className={styles.libraryNoCover}>
                            <span>EBOOK</span>
                            <strong>{purchase.bookTitle}</strong>
                          </div>
                        )}
                      </Link>

                      <div className={styles.libraryInfo}>
                        <h3>{purchase.bookTitle}</h3>

                        <p className={styles.libraryAuthor}>
                          {purchase.authors.length > 0
                            ? purchase.authors.join(", ")
                            : "Nieznany autor"}
                        </p>

                        <div className={styles.libraryMetadata}>
                          <span>
                            Zakupiono: {formatDate(purchase.createdAt)}
                          </span>

                          <strong>
                            {formatMoney(purchase.priceGrosze)}
                          </strong>
                        </div>

                        <div className={styles.libraryActions}>
                          {purchase.contentMode === "EPUB" ? (
                            <>
                              <Link
                                className={styles.libraryRead}
                                href={`/read/${encodeURIComponent(purchase.bookId)}`}
                              >
                                Czytaj
                              </Link>

                              <button
                                className={styles.button}
                                type="button"
                                disabled={openingBookId !== null}
                                onClick={() =>
                                  handleDownloadEbook(purchase.bookId)
                                }
                              >
                                {openingBookId === purchase.bookId
                                  ? "Przygotowywanie..."
                                  : "Pobierz EPUB"}
                              </button>
                            </>
                          ) : (
                            <span className={styles.libraryDemo}>
                              Wersja demonstracyjna
                            </span>
                          )}

                          <Link
                            className={styles.libraryDetails}
                            href={`/book/${encodeURIComponent(purchase.bookId)}`}
                          >
                            Szczegóły książki
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Zapisane książki. */}
            <div className={styles.transactions}>
              <div className={styles.libraryHeader}>
                <h2>Zapisane książki</h2>
                <span>{savedBooks.length} zapisanych</span>
              </div>

              <p className={styles.description}>
                Książki zapisane na później. Dostęp do pełnej treści
                wymaga zakupu.
              </p>

              {savedBookError && (
                <div className={styles.error} role="alert">
                  {savedBookError}
                </div>
              )}

              {savedBookAccessError && (
                <div className={styles.error} role="alert">
                  {savedBookAccessError}
                </div>
              )}

              {savedBooks.length === 0 ? (
                <p className={styles.emptyState}>
                  Nie masz jeszcze zapisanych książek.
                  Możesz dodać je z poziomu szczegółów wybranej publikacji.
                </p>
              ) : (
                <div className={styles.libraryGrid}>
                  {savedBooks.map((savedBook) => (
                    <article
                      className={styles.libraryCard}
                      key={savedBook.id}
                    >
                      <Link
                        href={`/book/${encodeURIComponent(savedBook.bookId)}`}
                        className={styles.libraryCover}
                      >
                        {savedBook.coverUrl ? (
                          <img
                            src={savedBook.coverUrl}
                            alt={`Okładka książki ${savedBook.bookTitle}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className={styles.libraryNoCover}>
                            <span>EBOOK</span>
                            <strong>{savedBook.bookTitle}</strong>
                          </div>
                        )}
                      </Link>

                      <div className={styles.libraryInfo}>
                        <h3>{savedBook.bookTitle}</h3>

                        <p className={styles.libraryAuthor}>
                          {savedBook.authors.length > 0
                            ? savedBook.authors.join(", ")
                            : "Nieznany autor"}
                        </p>

                        <div className={styles.libraryMetadata}>
                          <span>
                            Zapisano: {formatDate(savedBook.createdAt)}
                          </span>

                          <strong>
                            {formatMoney(savedBook.priceGrosze)}
                          </strong>
                        </div>

                        <div className={styles.libraryActions}>
                          <Link
                            className={styles.libraryRead}
                            href={`/read/${encodeURIComponent(savedBook.bookId)}`}
                          >
                            Czytaj
                          </Link>

                          <button
                            className={styles.button}
                            type="button"
                            disabled={openingBookId !== null}
                            onClick={() =>
                              handleDownloadEbook(savedBook.bookId, "saved")
                            }
                          >
                            {openingBookId === savedBook.bookId
                              ? "Sprawdzanie dostępu..."
                              : "Pobierz EPUB"}
                          </button>

                          <Link
                            className={styles.libraryDetails}
                            href={`/book/${encodeURIComponent(savedBook.bookId)}`}
                          >
                            Szczegóły książki
                          </Link>

                          <button
                            className={styles.libraryDetails}
                            type="button"
                            disabled={removingSavedBookId !== null}
                            onClick={() =>
                              handleRemoveSavedBook(savedBook.bookId)
                            }
                          >
                            {removingSavedBookId === savedBook.bookId
                              ? "Usuwanie..."
                              : "Usuń z zapisanych"}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Historia operacji portfela. */}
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
