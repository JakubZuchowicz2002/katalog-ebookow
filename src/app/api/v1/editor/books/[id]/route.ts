
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { authorizeRequest } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface UpdateBookData {
  title?: string;
  authors?: string[];
  description?: string;
  subjects?: string[];
  genres?: string[];
  language?: string;
  coverUrl?: string | null;
  priceGrosze?: number;
  status?: "DRAFT" | "PUBLISHED";
  purchasable?: boolean;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === "string")
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request, ["EDITOR", "ADMIN"]);

  if (!auth.success) {
    return auth.response;
  }

  const { id } = await context.params;

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator książki." },
      { status: 400 }
    );
  }

  let body: UpdateBookData;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowe dane żądania." },
      { status: 400 }
    );
  }

  const allowedFields = [
    "title",
    "authors",
    "description",
    "subjects",
    "genres",
    "language",
    "coverUrl",
    "priceGrosze",
    "status",
    "purchasable",
  ];

  const receivedFields = Object.keys(body);

  if (
    receivedFields.length === 0 ||
    receivedFields.some((field) => !allowedFields.includes(field))
  ) {
    return NextResponse.json(
      { error: "Brak danych do aktualizacji lub niedozwolone pole." },
      { status: 400 }
    );
  }

  if (
    body.title !== undefined &&
    (typeof body.title !== "string" ||
      body.title.trim().length === 0 ||
      body.title.length > 500)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowy tytuł książki." },
      { status: 400 }
    );
  }

  if (
    body.authors !== undefined &&
    (!isStringArray(body.authors) || body.authors.length > 30)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowa lista autorów." },
      { status: 400 }
    );
  }

  if (
    body.description !== undefined &&
    (typeof body.description !== "string" ||
      body.description.length > 20000)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowy opis książki." },
      { status: 400 }
    );
  }

  if (
    body.subjects !== undefined &&
    (!isStringArray(body.subjects) || body.subjects.length > 100)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowa lista tematów." },
      { status: 400 }
    );
  }

  if (
    body.genres !== undefined &&
    (!isStringArray(body.genres) || body.genres.length > 30)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowa lista gatunków." },
      { status: 400 }
    );
  }

  if (
    body.language !== undefined &&
    (typeof body.language !== "string" ||
      body.language.trim().length === 0 ||
      body.language.length > 100)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowy język książki." },
      { status: 400 }
    );
  }

  if (
    body.coverUrl !== undefined &&
    body.coverUrl !== null &&
    (typeof body.coverUrl !== "string" ||
      body.coverUrl.length > 2048 ||
      !/^https?:\/\/\S+$/i.test(body.coverUrl))
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowy adres okładki." },
      { status: 400 }
    );
  }

  if (
    body.priceGrosze !== undefined &&
    (!Number.isSafeInteger(body.priceGrosze) ||
      body.priceGrosze < 0 ||
      body.priceGrosze > 100000000)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowa cena książki." },
      { status: 400 }
    );
  }

  if (
    body.status !== undefined &&
    !["DRAFT", "PUBLISHED"].includes(body.status)
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowy status publikacji." },
      { status: 400 }
    );
  }

  if (
    body.purchasable !== undefined &&
    typeof body.purchasable !== "boolean"
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowa wartość dostępności sprzedaży." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    updatedAt: new Date(),
    updatedBy: auth.user.uid,
  };

  for (const field of allowedFields) {
    const value = body[field as keyof UpdateBookData];

    if (value !== undefined) {
      updates[field] =
        typeof value === "string" ? value.trim() : value;
    }
  }

  if (body.status === "DRAFT") {
    updates.purchasable = false;
  }

  try {
    const bookRef = adminDb.collection("books").doc(id);

    const result = await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(bookRef);

      if (!snapshot.exists) {
        return false;
      }

      transaction.update(bookRef, updates);
      return true;
    });

    if (!result) {
      return NextResponse.json(
        { error: "Nie znaleziono książki." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Książka została zaktualizowana.",
    });
  } catch (error) {
    console.error("Editor book update error:", error);

    return NextResponse.json(
      { error: "Nie udało się zaktualizować książki." },
      { status: 500 }
    );
  }
}
