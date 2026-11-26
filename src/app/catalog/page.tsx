"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";

import styles from "./catalog.module.css";

const MAX_RESULTS = 20;

const CATEGORIES = [
  { id: "computers", label: "Informatyka" },
  { id: "cybersecurity", label: "Cyberbezpieczeństwo" },
  { id: "science", label: "Nauka i technologia" },
  { id: "history", label: "Historia" },
  { id: "business", label: "Biznes i ekonomia" },
  { id: "psychology", label: "Psychologia" },
  { id: "fiction", label: "Literatura" },
  { id: "mathematics", label: "Matematyka" },
];

interface Book {
  id: string;
  title: string;
  authors: string[];
  description: string;
  publisher: string | null;
  publishedDate: string | null;
  categories: string[];
  pageCount: number | null;
  language: string | null;
  coverUrl: string | null;
  previewLink: string | null;
  infoLink: string;
  viewability: string;
  epubAvailable: boolean;
  pdfAvailable: boolean;
  source: string;
}

interface BooksResponse {
  success: boolean;
  category: string;
  totalItems: number;
  startIndex: number;
  maxResults: number;
  items: Book[];
}

export default function CatalogPage() {
  const [category, setCategory] = useState("computers");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [startIndex, setStartIndex] = useState(0);

  const [books, setBooks] = useState<Book[]>([]);
  const [totalItems, setTotalItems] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const selectedCategory = CATEGORIES.find(
    (item) => item.id === category
  );

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        category,
        startIndex: String(startIndex),
        maxResults: String(MAX_RESULTS),
      });

      if (searchQuery) {
        params.set("q", searchQuery);
      }

      const response = await fetch(
        `/api/v1/books?${params.toString()}`,
        {
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ?? "Nie udało się pobrać katalogu."
        );
      }

      const data = result as BooksResponse;

      setBooks(data.items);
      setTotalItems(data.totalItems);
    } catch (err) {
      console.error("Catalog loading error:", err);

      setBooks([]);
      setTotalItems(0);

      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił błąd podczas pobierania książek."
      );
    } finally {
      setLoading(false);
    }
  }, [category, startIndex, searchQuery]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setStartIndex(0);
    setSearchQuery(searchInput.trim());
  }

  function handleCategoryChange(value: string) {
    setCategory(value);
    setStartIndex(0);
  }

  function formatDescription(description: string) {
    return description
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.logo}>
          EBOOK<span>LIBRARY</span>
        </Link>

        <nav className={styles.navigation}>
          <Link href="/" className={styles.navLink}>
            Strona główna
          </Link>

          <Link href="/account" className={styles.navLink}>
            Moje konto
          </Link>

          <Link href="/login" className={styles.loginButton}>
            Zaloguj się
          </Link>
        </nav>
      </header>

      <section className={styles.content}>
        <div className={styles.intro}>
          <span className={styles.eyebrow}>
            SECURE E-BOOK LIBRARY
          </span>

          <h1>Katalog e-booków</h1>

          <p>
            Odkrywaj publikacje z różnych dziedzin,
            przeglądaj ich opisy i sprawdzaj dostępne podglądy.
          </p>
        </div>

        <form className={styles.searchForm} onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Szukaj tytułu lub autora..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className={styles.searchInput}
          />

          <button
            type="submit"
            className={styles.searchButton}
          >
            Szukaj
          </button>
        </form>

        <div className={styles.filters}>
          <div className={styles.categoryField}>
            <label htmlFor="category">
              Kategoria
            </label>

            <select
              id="category"
              value={category}
              onChange={(e) =>
                handleCategoryChange(e.target.value)
              }
              className={styles.categorySelect}
            >
              {CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.resultsInfo}>
            {loading
              ? "Pobieranie książek..."
              : `Znaleziono ${totalItems} wyników`}
          </div>
        </div>

        {error && (
          <div className={styles.error} role="alert">
            {error}

            <button
              type="button"
              onClick={loadBooks}
              className={styles.retryButton}
            >
              Spróbuj ponownie
            </button>
          </div>
        )}

        {loading && (
          <div className={styles.loading}>
            Ładowanie katalogu...
          </div>
        )}

        {!loading && !error && books.length === 0 && (
          <div className={styles.empty}>
            Nie znaleziono książek dla wybranych kryteriów.
          </div>
        )}

        {!loading && !error && books.length > 0 && (
          <>
            <div className={styles.catalogHeading}>
              <h2>{selectedCategory?.label}</h2>

              <span>
                Strona {Math.floor(startIndex / MAX_RESULTS) + 1}
              </span>
            </div>

            <div className={styles.grid}>
              {books.map((book) => (
                <article
                  className={styles.bookCard}
                  key={book.id}
                >
                  <div className={styles.cover}>
                    {book.coverUrl ? (
                      <img
                        src={book.coverUrl}
                        alt={`Okładka książki ${book.title}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <div className={styles.noCover}>
                        <span>EBOOK</span>
                        <strong>{book.title}</strong>
                      </div>
                    )}
                  </div>

                  <div className={styles.bookInfo}>
                    <span className={styles.bookCategory}>
                      {selectedCategory?.label}
                    </span>

                    <h3>{book.title}</h3>

                    <p className={styles.author}>
                      {book.authors.length > 0
                        ? book.authors.join(", ")
                        : "Nieznany autor"}
                    </p>

                    <p className={styles.description}>
                      {book.description
                        ? formatDescription(book.description)
                        : "Opis książki nie jest dostępny."}
                    </p>

                    <div className={styles.metadata}>
                      {book.publishedDate && (
                        <span>{book.publishedDate.slice(0, 4)}</span>
                      )}

                      {book.pageCount && (
                        <span>{book.pageCount} stron</span>
                      )}

                      {book.language && (
                        <span>{book.language.toUpperCase()}</span>
                      )}
                    </div>

                    <div className={styles.bookLinks}>
                      <a
                        href={book.infoLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.infoLink}
                      >
                        Google Books
                      </a>

                      {book.previewLink && (
                        <a
                          href={book.previewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.previewLink}
                        >
                          Zobacz podgląd
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className={styles.pagination}>
              <button
                type="button"
                disabled={startIndex === 0}
                onClick={() =>
                  setStartIndex((current) =>
                    Math.max(0, current - MAX_RESULTS)
                  )
                }
              >
                Poprzednia
              </button>

              <span>
                {Math.floor(startIndex / MAX_RESULTS) + 1}
              </span>

              <button
                type="button"
                disabled={
                  startIndex + books.length >=
                  Math.min(totalItems, 1000)
                }
                onClick={() =>
                  setStartIndex((current) =>
                    current + MAX_RESULTS
                  )
                }
              >
                Następna
              </button>
            </div>
          </>
        )}

        <div className={styles.attribution}>
          Book metadata and preview links provided by Google Books.
        </div>
      </section>

      <footer className={styles.footer}>
        <span>SECURE E-BOOK LIBRARY</span>
        <span>© 2026 · Projekt T4-15</span>
      </footer>
    </main>
  );
}