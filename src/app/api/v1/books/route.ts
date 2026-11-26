
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface BookData {
  title?: string;
  authors?: string[];
  description?: string;
  subjects?: string[];
  genres?: string[];
  language?: string;
  coverUrl?: string | null;
  source?: string;
  sourceId?: string;
  sourceUrl?: string;
  priceGrosze?: number;
  status?: string;
  purchasable?: boolean;
  contentMode?: string;
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("pl")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function getStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const searchTerm = params.get("q")?.trim() ?? "";
  const genre = params.get("genre")?.trim() ?? "";

  if (searchTerm.length > 100) {
    return NextResponse.json(
      { error: "Fraza wyszukiwania jest zbyt długa." },
      { status: 400 }
    );
  }

  const parsedStartIndex = Number.parseInt(
    params.get("startIndex") ?? "0",
    10
  );

  const parsedMaxResults = Number.parseInt(
    params.get("maxResults") ?? "20",
    10
  );

  const startIndex = Number.isFinite(parsedStartIndex)
    ? Math.max(0, Math.min(parsedStartIndex, 5000))
    : 0;

  const maxResults = Number.isFinite(parsedMaxResults)
    ? Math.max(1, Math.min(parsedMaxResults, 40))
    : 20;

  try {
    const snapshot = await adminDb.collection("books").get();

    const allBooks = snapshot.docs
      .map((document) => {
        const data = document.data() as BookData;

        return {
          id: document.id,
          title: data.title ?? "Nieznany tytuł",
          authors: getStringArray(data.authors),
          description: data.description ?? "",
          subjects: getStringArray(data.subjects),
          genres: getStringArray(data.genres),
          language: data.language ?? null,
          coverUrl: data.coverUrl ?? null,
          source: data.source ?? null,
          sourceId: data.sourceId ?? document.id,
          sourceUrl: data.sourceUrl ?? null,
          priceGrosze:
            typeof data.priceGrosze === "number"
              ? data.priceGrosze
              : 0,
          status: data.status ?? "DRAFT",
          purchasable: data.purchasable ?? false,
          contentMode: data.contentMode ?? "DEMO",
        };
      })
      .filter((book) => book.status === "PUBLISHED");

    const availableGenres = Array.from(
      new Set(allBooks.flatMap((book) => book.genres))
    ).sort((a, b) => a.localeCompare(b, "pl"));

    let filteredBooks = allBooks;

    if (genre) {
      const normalizedGenre = normalize(genre);

      filteredBooks = filteredBooks.filter((book) =>
        book.genres.some(
          (item) => normalize(item) === normalizedGenre
        )
      );
    }

    if (searchTerm) {
      const normalizedSearch = normalize(searchTerm);

      filteredBooks = filteredBooks.filter((book) => {
        const searchableText = normalize(
          [
            book.title,
            ...book.authors,
            book.description,
          ].join(" ")
        );

        return searchableText.includes(normalizedSearch);
      });
    }

    filteredBooks.sort((a, b) =>
      a.title.localeCompare(b.title, "pl")
    );

    const totalItems = filteredBooks.length;
    const items = filteredBooks.slice(
      startIndex,
      startIndex + maxResults
    );

    return NextResponse.json(
      {
        success: true,
        genre,
        genres: availableGenres,
        totalItems,
        startIndex,
        maxResults,
        items,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Firestore books API error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać katalogu książek." },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
