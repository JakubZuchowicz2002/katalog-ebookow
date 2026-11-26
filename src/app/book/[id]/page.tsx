
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

import { auth } from "@/lib/firebase";
import styles from "./book.module.css";

interface Book {
  id: string;
  title: string;
  authors: string[];
  description: string;
  subjects: string[];
  genres: string[];
  language: string | null;
  coverUrl: string | null;
  source: string | null;
  sourceId: string;
  sourceUrl: string | null;
  priceGrosze: number;
  status: string;
  purchasable: boolean;
  contentMode: string;
}

function formatPrice(priceGrosze: number): string {
  return (
    (priceGrosze / 100).toLocaleString("pl-PL", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + " zł"
  );
}

function formatDescription(description: string): string {
  return description
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function BookPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookId = params.id;

  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [purchaseError, setPurchaseError] = useState("");
  const [purchaseMessage, setPurchaseMessage] = useState("");
  const [purchased, setPurchased] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadBook() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/v1/books/${encodeURIComponent(bookId)}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error ?? "Nie udało się pobrać książki."
          );
        }

        if (active) {
          setBook(result.book as Book);
        }
      } catch (err) {
        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : "Wystąpił błąd podczas pobierania książki."
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadBook();

    return () => {
      active = false;
    };
  }, [bookId]);

  async function handlePurchase() {
    setPurchaseError("");
    setPurchaseMessage("");

    const currentUser = auth.currentUser;

    if (!currentUser) {
      router.push("/login");
      return;
    }

    if (!book || purchaseLoading || purchased) {
      return;
    }

    setPurchaseLoading(true);

    try {
      const idToken = await currentUser.getIdToken();

      const response = await fetch("/api/v1/purchases", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          bookId: book.id,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error ?? "Nie udało się zakupić książki."
        );
      }

      setPurchased(true);
      setPurchaseMessage(
        "Książka została zakupiona i dodana do Twojej biblioteki."
      );
    } catch (err) {
      setPurchaseError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd podczas zakupu."
      );
    } finally {
      setPurchaseLoading(false);
    }
  }

  if (loading) {
    return (
      <main className={styles.page}>
        <p className={styles.message}>Ładowanie książki...</p>
      </main>
    );
  }

  if (error || !book) {
    return (
      <main className={styles.page}>
        <div className={styles.message}>
          <h1>Nie udało się otworzyć książki</h1>
          <p>{error || "Nie znaleziono książki."}</p>
          <Link href="/catalog" className={styles.backLink}>
            Wróć do katalogu
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.logo}>
          EBOOK<span>LIBRARY</span>
        </Link>

        <nav className={styles.navigation}>
          <Link href="/catalog">Katalog</Link>
          <Link href="/account">Moje konto</Link>
          <Link href="/login">Zaloguj się</Link>
        </nav>
      </header>

      <section className={styles.content}>
        <Link href="/catalog" className={styles.backLink}>
          ← Wróć do katalogu
        </Link>

        <div className={styles.bookLayout}>
          <div className={styles.coverContainer}>
            {book.coverUrl ? (
              <img
                src={book.coverUrl}
                alt={`Okładka książki ${book.title}`}
                className={styles.cover}
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className={styles.noCover}>
                <span>EBOOK</span>
                <strong>{book.title}</strong>
              </div>
            )}
          </div>

          <div className={styles.details}>
            <span className={styles.eyebrow}>
              {book.source ?? "E-BOOK LIBRARY"}
            </span>

            <h1>{book.title}</h1>

            <p className={styles.author}>
              {book.authors.length > 0
                ? book.authors.join(", ")
                : "Autor nieznany"}
            </p>

            {book.description ? (
              <p className={styles.description}>
                {formatDescription(book.description)}
              </p>
            ) : (
              <p className={styles.description}>
                Opis tej publikacji nie jest dostępny.
              </p>
            )}

            <div className={styles.metadata}>
              <div>
                <span>Gatunki</span>
                <strong>
                  {book.genres.length > 0
                    ? book.genres.join(", ")
                    : "Nie określono"}
                </strong>
              </div>

              <div>
                <span>Tematyka</span>
                <strong>
                  {book.subjects.length > 0
                    ? book.subjects.join(", ")
                    : "Nie określono"}
                </strong>
              </div>

              <div>
                <span>Język</span>
                <strong>
                  {book.language
                    ? book.language.toUpperCase()
                    : "Nie określono"}
                </strong>
              </div>

              <div>
                <span>Źródło</span>
                <strong>{book.source ?? "Nie określono"}</strong>
              </div>

              <div>
                <span>Cena</span>
                <strong>{formatPrice(book.priceGrosze)}</strong>
              </div>
            </div>

            <div className={styles.demoInformation}>
              <strong>Projekt demonstracyjny</strong>

              <p>
                Katalog prezentuje publikacje pochodzące z kolekcji
                Standard Ebooks. Zakup w aplikacji będzie realizowany
                za pomocą demonstracyjnego portfela użytkownika.
              </p>

              <p>
                Przyznanie dostępu po zakupie będzie dotyczyć
                treści udostępnianych w ramach projektu.
                Nie jest to rzeczywista transakcja pieniężna.
              </p>
            </div>

            <div className={styles.actions}>
              <button
                type="button"
                className={styles.purchaseButton}
                disabled={!book.purchasable || purchaseLoading || purchased}
                onClick={handlePurchase}
              >
                {purchased
                  ? "Zakupiono"
                  : purchaseLoading
                    ? "Przetwarzanie zakupu..."
                    : book.purchasable
                      ? "Kup e-booka"
                      : "Zakup niedostępny"}
              </button>

              {book.sourceUrl && (
                <a
                  href={book.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.infoLink}
                >
                  Zobacz źródło publikacji
                </a>
              )}
            </div>

            {purchaseError && (
              <p role="alert">{purchaseError}</p>
            )}

            {purchaseMessage && (
              <p>{purchaseMessage}</p>
            )}

            {purchased && (
              <Link href="/account" className={styles.infoLink}>
                Przejdź do mojego konta
              </Link>
            )}

            <p className={styles.attribution}>
              Book metadata and cover provided by Standard Ebooks.
            </p>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>SECURE E-BOOK LIBRARY</span>
        <span>© 2026 · Projekt T4-15</span>
      </footer>
    </main>
  );
}
