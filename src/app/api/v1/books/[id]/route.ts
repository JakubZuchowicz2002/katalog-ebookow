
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

function getStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator książki." },
      { status: 400 }
    );
  }

  try {
    const document = await adminDb
      .collection("books")
      .doc(id)
      .get();

    if (!document.exists) {
      return NextResponse.json(
        { error: "Nie znaleziono książki." },
        { status: 404 }
      );
    }

    const data = document.data() as BookData;

    if (data.status !== "PUBLISHED") {
      return NextResponse.json(
        { error: "Nie znaleziono książki." },
        { status: 404 }
      );
    }

    const book = {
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
      status: data.status,
      purchasable: data.purchasable ?? false,
      contentMode: data.contentMode ?? "DEMO",
    };

    return NextResponse.json(
      {
        success: true,
        book,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Firestore book details API error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać szczegółów książki." },
      { status: 500 }
    );
  }
}
