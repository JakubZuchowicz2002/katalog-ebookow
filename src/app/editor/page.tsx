
"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/firebase";
import styles from "./editor.module.css";

interface Book {
  id: string;
  title: string;
  authors: string[];
  description: string;
  subjects: string[];
  genres: string[];
  language: string;
  coverUrl: string | null;
  priceGrosze: number;
  status: string;
  purchasable: boolean;
}

interface BookForm {
  title: string;
  authors: string;
  description: string;
  subjects: string;
  genres: string;
  language: string;
  coverUrl: string;
  price: string;
  status: "DRAFT" | "PUBLISHED";
  purchasable: boolean;
}

const emptyForm: BookForm = {
  title: "",
  authors: "",
  description: "",
  subjects: "",
  genres: "",
  language: "",
  coverUrl: "",
  price: "0.00",
  status: "DRAFT",
  purchasable: false,
};

function toForm(book: Book): BookForm {
  return {
    title: book.title,
    authors: book.authors.join(", "),
    description: book.description,
    subjects: book.subjects.join(", "),
    genres: book.genres.join(", "),
    language: book.language,
    coverUrl: book.coverUrl ?? "",
    price: (book.priceGrosze / 100).toFixed(2),
    status: book.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
    purchasable: book.purchasable,
  };
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function EditorPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [form, setForm] = useState<BookForm>(emptyForm);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadBooks(currentUser: User) {
    setLoading(true);
    setError("");

    try {
      const token = await currentUser.getIdToken();

      const response = await fetch("/api/v1/editor/books", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = await response.json();

      if (response.status === 403) {
        router.replace("/account");
        return;
      }

      if (!response.ok) {
        throw new Error(data.error ?? "Nie udało się pobrać książek.");
      }

      setBooks(data.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił błąd podczas pobierania książek."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.replace("/login");
        return;
      }

      setUser(currentUser);
      await loadBooks(currentUser);
    });

    return () => unsubscribe();
  }, [router]);

  const filteredBooks = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("pl");

    return books.filter((book) => {
      const matchesSearch =
        !normalizedSearch ||
        [book.title, ...book.authors]
          .join(" ")
          .toLocaleLowerCase("pl")
          .includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" || book.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [books, search, statusFilter]);

  function openEditor(book: Book) {
    setSelectedBook(book);
    setForm(toForm(book));
    setError("");
    setSuccess("");
  }

  function updateField<K extends keyof BookForm>(
    field: K,
    value: BookForm[K]
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user || !selectedBook) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const price = Number(form.price.replace(",", "."));

    if (!Number.isFinite(price) || price < 0) {
      setError("Podaj prawidłową cenę książki.");
      setSaving(false);
      return;
    }

    const priceGrosze = Math.round(price * 100);

    try {
      const token = await user.getIdToken();

      const response = await fetch(
        `/api/v1/editor/books/${encodeURIComponent(selectedBook.id)}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: form.title,
            authors: splitList(form.authors),
            description: form.description,
            subjects: splitList(form.subjects),
            genres: splitList(form.genres),
            language: form.language,
            coverUrl: form.coverUrl.trim() || null,
            priceGrosze,
            status: form.status,
            purchasable: form.purchasable,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Nie udało się zapisać zmian.");
      }

      const updatedBook: Book = {
        ...selectedBook,
        title: form.title.trim(),
        authors: splitList(form.authors),
        description: form.description,
        subjects: splitList(form.subjects),
        genres: splitList(form.genres),
        language: form.language.trim(),
        coverUrl: form.coverUrl.trim() || null,
        priceGrosze,
        status: form.status,
        purchasable: form.status === "DRAFT" ? false : form.purchasable,
      };

      setBooks((previous) =>
        previous.map((book) =>
          book.id === updatedBook.id ? updatedBook : book
        )
      );

      setSelectedBook(updatedBook);
      setForm(toForm(updatedBook));
      setSuccess("Zmiany zostały zapisane.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił błąd podczas zapisywania zmian."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await signOut(auth);
    router.replace("/login");
  }

  const publishedCount = books.filter(
    (book) => book.status === "PUBLISHED"
  ).length;

  const draftCount = books.filter(
    (book) => book.status !== "PUBLISHED"
  ).length;

  if (loading && books.length === 0) {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <p className={styles.loading}>Ładowanie panelu redaktora...</p>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>KATALOG E-BOOKÓW</span>
            <h1 className={styles.heading}>Panel redaktora</h1>
            <p className={styles.description}>
              Zarządzanie książkami, metadanymi i publikacją.
            </p>
          </div>

          <span className={styles.editorBadge}>EDITOR</span>
        </header>

        <nav className={styles.navigation}>
          <Link href="/account">Moje konto</Link>
          <Link href="/catalog">Katalog książek</Link>
          <Link href="/">Strona główna</Link>
        </nav>

        <section className={styles.statistics}>
          <div className={styles.stat}>
            <span>Wszystkie książki</span>
            <strong>{books.length}</strong>
          </div>
          <div className={styles.stat}>
            <span>Opublikowane</span>
            <strong>{publishedCount}</strong>
          </div>
          <div className={styles.stat}>
            <span>Wersje robocze</span>
            <strong>{draftCount}</strong>
          </div>
        </section>

        {error && <div className={styles.error}>{error}</div>}
        {success && <div className={styles.success}>{success}</div>}

                {selectedBook && (
          <section className={styles.editorSection}>
            <div className={styles.sectionHeader}>
              <div>
                <h2>Edycja książki</h2>
                <p>ID: {selectedBook.id}</p>
              </div>

              <button
                type="button"
                className={styles.refreshButton}
                onClick={() => setSelectedBook(null)}
              >
                Zamknij
              </button>
            </div>

            <form className={styles.form} onSubmit={handleSave}>
              <label>
                Tytuł
                <input
                  required
                  maxLength={500}
                  value={form.title}
                  onChange={(event) =>
                    updateField("title", event.target.value)
                  }
                />
              </label>

              <label>
                Autorzy
                <input
                  value={form.authors}
                  onChange={(event) =>
                    updateField("authors", event.target.value)
                  }
                  placeholder="Oddziel autorów przecinkami"
                />
              </label>

              <label>
                Opis
                <textarea
                  rows={6}
                  maxLength={20000}
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                />
              </label>

              <label>
                Gatunki
                <input
                  value={form.genres}
                  onChange={(event) =>
                    updateField("genres", event.target.value)
                  }
                  placeholder="Oddziel gatunki przecinkami"
                />
              </label>

              <label>
                Tematy
                <input
                  value={form.subjects}
                  onChange={(event) =>
                    updateField("subjects", event.target.value)
                  }
                  placeholder="Oddziel tematy przecinkami"
                />
              </label>

              <label>
                Język
                <input
                  required
                  maxLength={100}
                  value={form.language}
                  onChange={(event) =>
                    updateField("language", event.target.value)
                  }
                />
              </label>

              <label>
                Adres okładki
                <input
                  type="url"
                  value={form.coverUrl}
                  onChange={(event) =>
                    updateField("coverUrl", event.target.value)
                  }
                  placeholder="https://..."
                />
              </label>

              <label>
                Cena (PLN)
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  required
                  value={form.price}
                  onChange={(event) =>
                    updateField("price", event.target.value)
                  }
                />
              </label>

              <label>
                Status publikacji
                <select
                  value={form.status}
                  onChange={(event) =>
                    updateField(
                      "status",
                      event.target.value as "DRAFT" | "PUBLISHED"
                    )
                  }
                >
                  <option value="DRAFT">Wersja robocza</option>
                  <option value="PUBLISHED">Opublikowana</option>
                </select>
              </label>

              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={form.purchasable}
                  disabled={form.status === "DRAFT"}
                  onChange={(event) =>
                    updateField("purchasable", event.target.checked)
                  }
                />
                Dostępna do zakupu
              </label>

              <div className={styles.formActions}>
                <button
                  type="submit"
                  className={styles.saveButton}
                  disabled={saving}
                >
                  {saving ? "Zapisywanie..." : "Zapisz zmiany"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div>
              <h2>Książki</h2>
              <p>Wybierz pozycję, aby edytować jej dane.</p>
            </div>

            <button
              type="button"
              className={styles.refreshButton}
              onClick={() => user && loadBooks(user)}
              disabled={loading}
            >
              Odśwież listę
            </button>
          </div>

          <div className={styles.filters}>
            <input
              type="search"
              placeholder="Szukaj po tytule lub autorze..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">Wszystkie statusy</option>
              <option value="PUBLISHED">Opublikowane</option>
              <option value="DRAFT">Wersje robocze</option>
            </select>
          </div>

          <p className={styles.resultCount}>
            Wyświetlono: {filteredBooks.length} z {books.length}
          </p>

          <div className={styles.bookList}>
            {filteredBooks.map((book) => (
              <div className={styles.book} key={book.id}>
                <div className={styles.bookInfo}>
                  <strong>{book.title}</strong>
                  <span>{book.authors.join(", ") || "Nieznany autor"}</span>
                  <span>
                    {(book.priceGrosze / 100).toFixed(2)} PLN
                  </span>
                </div>

                <div className={styles.bookActions}>
                  <span
                    className={
                      book.status === "PUBLISHED"
                        ? styles.published
                        : styles.draft
                    }
                  >
                    {book.status === "PUBLISHED"
                      ? "OPUBLIKOWANA"
                      : "WERSJA ROBOCZA"}
                  </span>

                  <button
                    type="button"
                    className={styles.editButton}
                    onClick={() => openEditor(book)}
                  >
                    Edytuj
                  </button>
                </div>
              </div>
            ))}

            {filteredBooks.length === 0 && (
              <p className={styles.emptyState}>
                Nie znaleziono książek spełniających kryteria.
              </p>
            )}
          </div>
        </section>

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.logoutButton}
            onClick={handleLogout}
          >
            Wyloguj się
          </button>
        </footer>
      </div>
    </main>
  );
}
