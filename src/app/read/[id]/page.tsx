
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import ePub from "epubjs";
import type { Rendition } from "epubjs";

import { auth } from "@/lib/firebase";
import styles from "./reader.module.css";

export default function ReaderPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookId = params.id;

  const viewerRef = useRef<HTMLDivElement>(null);
  const renditionRef = useRef<Rendition | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("Czytnik e-booków");
  const [author, setAuthor] = useState("");
  const [progress, setProgress] = useState(0);
  const [fontSize, setFontSize] = useState(18);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function initializeReader() {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(bookId)) {
        setError("Nieprawidłowy identyfikator książki.");
        setLoading(false);
        return;
      }

      unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (!active) return;

        if (!user) {
          router.replace("/login");
          return;
        }

        try {
          setLoading(true);
          setError("");

          const idToken = await user.getIdToken();

          const accessResponse = await fetch(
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

          const accessResult = await accessResponse.json().catch(() => null);

          if (!accessResponse.ok) {
            throw new Error(
              accessResult?.error ??
                "Nie udało się uzyskać dostępu do książki."
            );
          }

          if (!active || !viewerRef.current) return;

          const bookUrl = `/ebooks/${encodeURIComponent(bookId)}/book.epub`;
          const book = ePub(bookUrl);

          const rendition = book.renderTo(viewerRef.current, {
            width: "100%",
            height: "100%",
            spread: "none",
            flow: "paginated",
          });

          renditionRef.current = rendition;

          const metadata = await book.loaded.metadata;

          if (!active) {
            rendition.destroy();
            book.destroy();
            return;
          }

          setTitle(metadata.title || "Nieznany tytuł");

          const creator = metadata.creator;
          setAuthor(
            Array.isArray(creator)
              ? creator.join(", ")
              : creator || ""
          );

          rendition.themes.default({
            body: {
              color: "#252525",
              background: "#fffdf8",
              "font-family": "Georgia, serif",
              "line-height": "1.8",
              padding: "24px",
            },
            p: {
              "line-height": "1.8",
            },
          });

          rendition.themes.fontSize(`${fontSize}px`);

          rendition.on(
            "relocated",
            (location: {
              start?: {
                percentage?: number;
              };
            }) => {
              if (!active) return;

              const percentage = location?.start?.percentage;

              if (typeof percentage === "number") {
                setProgress(Math.round(percentage * 100));
              }
            }
          );

          await rendition.display();

          if (active) {
            setLoading(false);
          }
        } catch (err) {
          if (!active) return;

          setError(
            err instanceof Error
              ? err.message
              : "Nie udało się otworzyć książki."
          );
          setLoading(false);
        }
      });
    }

    initializeReader();

    return () => {
      active = false;
      unsubscribe?.();

      renditionRef.current?.destroy();
      renditionRef.current = null;
    };
  }, [bookId, router]);

  const goNext = useCallback(async () => {
    try {
      await renditionRef.current?.next();
    } catch (err) {
      console.error("Reader next page error:", err);
    }
  }, []);

  const goPrevious = useCallback(async () => {
    try {
      await renditionRef.current?.prev();
    } catch (err) {
      console.error("Reader previous page error:", err);
    }
  }, []);

  function changeFontSize(value: number) {
    const nextSize = Math.min(28, Math.max(14, value));
    setFontSize(nextSize);
    renditionRef.current?.themes.fontSize(`${nextSize}px`);
  }

  return (
    <main className={styles.readerPage}>
      <header className={styles.toolbar}>
        <button
          type="button"
          className={styles.backButton}
          onClick={() => router.push("/account")}
        >
          ← Moja biblioteka
        </button>

        <div className={styles.bookHeading}>
          <strong>{title}</strong>
          {author && <span>{author}</span>}
        </div>

        <div className={styles.fontControls}>
          <button
            type="button"
            onClick={() => changeFontSize(fontSize - 2)}
            disabled={fontSize <= 14}
            aria-label="Zmniejsz tekst"
          >
            A−
          </button>

          <span>{fontSize}px</span>

          <button
            type="button"
            onClick={() => changeFontSize(fontSize + 2)}
            disabled={fontSize >= 28}
            aria-label="Powiększ tekst"
          >
            A+
          </button>
        </div>
      </header>

      <section className={styles.readerContent}>
        {loading && (
          <div className={styles.status}>
            <div className={styles.loader} />
            <p>Otwieranie książki...</p>
          </div>
        )}

        {error && (
          <div className={styles.error}>
            <h1>Nie udało się otworzyć książki</h1>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => router.push("/account")}
            >
              Wróć do biblioteki
            </button>
          </div>
        )}

        <div
          ref={viewerRef}
          className={styles.viewer}
          style={{ visibility: loading || error ? "hidden" : "visible" }}
        />
      </section>

      <footer className={styles.navigation}>
        <button
          type="button"
          onClick={goPrevious}
          disabled={loading || Boolean(error)}
        >
          ← Poprzednia
        </button>

        <div className={styles.progress}>
          <div className={styles.progressTrack}>
            <div
              className={styles.progressValue}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span>{progress}%</span>
        </div>

        <button
          type="button"
          onClick={goNext}
          disabled={loading || Boolean(error)}
        >
          Następna →
        </button>
      </footer>
    </main>
  );
}
