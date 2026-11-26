import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GOOGLE_BOOKS_API = "https://www.googleapis.com/books/v1/volumes";

const CATEGORIES: Record<string, string> = {
  computers: "Computers",
  cybersecurity: "Computer security",
  science: "Science",
  history: "History",
  business: "Business & Economics",
  psychology: "Psychology",
  fiction: "Fiction",
  mathematics: "Mathematics",
  programming: "Programming",
};

interface GoogleVolume {
  id?: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    description?: string;
    publisher?: string;
    publishedDate?: string;
    categories?: string[];
    pageCount?: number;
    language?: string;
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
      small?: string;
      medium?: string;
    };
    previewLink?: string;
    infoLink?: string;
  };
  accessInfo?: {
    viewability?: string;
    webReaderLink?: string;
    epub?: {
      isAvailable?: boolean;
    };
    pdf?: {
      isAvailable?: boolean;
    };
  };
}

interface GoogleBooksResponse {
  totalItems?: number;
  items?: GoogleVolume[];
}

function getSecureImageUrl(url?: string): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);

    if (
      parsed.protocol !== "http:" &&
      parsed.protocol !== "https:"
    ) {
      return null;
    }

    if (
      parsed.hostname !== "books.google.com" &&
      !parsed.hostname.endsWith(".googleusercontent.com")
    ) {
      return null;
    }

    parsed.protocol = "https:";

    return parsed.toString();
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "Brak konfiguracji Google Books API." },
      { status: 500 }
    );
  }

  const params = request.nextUrl.searchParams;

  const category = params.get("category") ?? "computers";
  const subject = CATEGORIES[category];

  if (!subject) {
    return NextResponse.json(
      { error: "Nieznana kategoria książek." },
      { status: 400 }
    );
  }

  const searchTerm = params.get("q")?.trim() ?? "";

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
    ? Math.max(0, Math.min(parsedStartIndex, 1000))
    : 0;

  const maxResults = Number.isFinite(parsedMaxResults)
    ? Math.max(1, Math.min(parsedMaxResults, 40))
    : 20;

  const googleParams = new URLSearchParams({
    q: searchTerm
      ? `${searchTerm} subject:${subject}`
      : `subject:${subject}`,
    maxResults: String(maxResults),
    startIndex: String(startIndex),
    printType: "books",
    orderBy: "relevance",
    projection: "lite",
    key: apiKey,
  });

  try {
    const response = await fetch(
      `${GOOGLE_BOOKS_API}?${googleParams.toString()}`,
      {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!response.ok) {
      console.error(
        "Google Books API error:",
        response.status
      );

      return NextResponse.json(
        { error: "Nie udało się pobrać katalogu książek." },
        {
          status: response.status === 429 ? 503 : 502,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const data =
      (await response.json()) as GoogleBooksResponse;

    const items = (data.items ?? [])
      .filter((volume) => volume.id && volume.volumeInfo)
      .map((volume) => {
        const info = volume.volumeInfo!;
        const access = volume.accessInfo;

        return {
          id: volume.id!,
          title: info.title ?? "Nieznany tytuł",
          authors: info.authors ?? [],
          description: info.description ?? "",
          publisher: info.publisher ?? null,
          publishedDate: info.publishedDate ?? null,
          categories: info.categories ?? [],
          category: info.categories?.[0] ?? subject,
          pageCount: info.pageCount ?? null,
          language: info.language ?? null,

          coverUrl: getSecureImageUrl(
            info.imageLinks?.medium ??
              info.imageLinks?.thumbnail ??
              info.imageLinks?.smallThumbnail
          ),

          previewLink: access?.webReaderLink ??
            info.previewLink ??
            null,

          infoLink: info.infoLink ??
            `https://books.google.com/books?id=${volume.id}`,

          viewability: access?.viewability ?? "NO_PREVIEW",

          epubAvailable: access?.epub?.isAvailable ?? false,
          pdfAvailable: access?.pdf?.isAvailable ?? false,

          source: "Google Books",
        };
      });

    return NextResponse.json(
      {
        success: true,
        category,
        totalItems: data.totalItems ?? 0,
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
    console.error("Books API request error:", error);

    const timeout =
      error instanceof Error &&
      error.name === "TimeoutError";

    return NextResponse.json(
      {
        error: timeout
          ? "Google Books nie odpowiedział w wymaganym czasie."
          : "Wystąpił błąd podczas pobierania katalogu.",
      },
      {
        status: timeout ? 504 : 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}