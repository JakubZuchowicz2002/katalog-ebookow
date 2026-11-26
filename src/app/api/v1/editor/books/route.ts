
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { authorizeRequest } from "@/lib/server-auth";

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

export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request, ["EDITOR", "ADMIN"]);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const snapshot = await adminDb.collection("books").get();

    const books = snapshot.docs.map((document) => {
      const data = document.data() as BookData;

      return {
        id: document.id,
        title: data.title ?? "Nieznany tytuł",
        authors: getStringArray(data.authors),
        description: data.description ?? "",
        subjects: getStringArray(data.subjects),
        genres: getStringArray(data.genres),
        language: data.language ?? "",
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
    });

    books.sort((a, b) =>
      a.title.localeCompare(b.title, "pl")
    );

    return NextResponse.json(
      {
        success: true,
        totalItems: books.length,
        items: books,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Editor books API error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać listy książek." },
      { status: 500 }
    );
  }
}
