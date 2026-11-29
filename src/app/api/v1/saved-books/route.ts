
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getBookId(body: unknown): string {
  if (
    typeof body !== "object" ||
    body === null ||
    !("bookId" in body) ||
    typeof body.bookId !== "string"
  ) {
    return "";
  }

  return body.bookId;
}

async function getUid(request: Request): Promise<string | null> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return null;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    return decodedToken.uid;
  } catch {
    return null;
  }
}

function validBookId(bookId: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(bookId);
}

// GET – pobieranie zapisanych książek.
export async function GET(request: Request) {
  const uid = await getUid(request);

  if (!uid) {
    return NextResponse.json(
      { error: "Brak lub nieprawidłowy token uwierzytelniający." },
      { status: 401 }
    );
  }

  try {
    const [savedSnapshot, purchasesSnapshot] = await Promise.all([
      adminDb
        .collection("savedBooks")
        .where("userId", "==", uid)
        .get(),

      adminDb
        .collection("purchases")
        .where("userId", "==", uid)
        .where("status", "==", "ACTIVE")
        .get(),
    ]);

    const purchasedBookIds = new Set(
      purchasesSnapshot.docs.map((doc) => doc.data().bookId)
    );

    const savedDocs = savedSnapshot.docs.filter(
      (doc) => !purchasedBookIds.has(doc.data().bookId)
    );

    if (savedDocs.length === 0) {
      return NextResponse.json({
        success: true,
        savedBooks: [],
      });
    }

    const bookRefs = savedDocs.map((doc) =>
      adminDb.collection("books").doc(doc.data().bookId)
    );

    const bookSnapshots = await adminDb.getAll(...bookRefs);

    const savedBooks = savedDocs
      .map((savedDoc, index) => {
        const savedData = savedDoc.data();
        const bookSnapshot = bookSnapshots[index];

        if (!bookSnapshot.exists) {
          return null;
        }

        const book = bookSnapshot.data()!;

        if (book.status !== "PUBLISHED") {
          return null;
        }

        return {
          id: savedDoc.id,
          bookId: savedData.bookId,
          bookTitle: book.title ?? "Nieznany tytuł",
          authors: Array.isArray(book.authors) ? book.authors : [],
          coverUrl: book.coverUrl ?? null,
          priceGrosze: book.priceGrosze ?? 0,
          createdAt: savedData.createdAt?.toDate?.().toISOString() ?? null,
        };
      })
      .filter((book) => book !== null);

    return NextResponse.json({
      success: true,
      savedBooks,
    });
  } catch (error) {
    console.error("Saved books GET error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać zapisanych książek." },
      { status: 500 }
    );
  }
}

// POST – dodawanie książki do zapisanych.
export async function POST(request: Request) {
  const uid = await getUid(request);

  if (!uid) {
    return NextResponse.json(
      { error: "Brak lub nieprawidłowy token uwierzytelniający." },
      { status: 401 }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowe dane żądania." },
      { status: 400 }
    );
  }

  const bookId = getBookId(body);

  if (!validBookId(bookId)) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator książki." },
      { status: 400 }
    );
  }

  try {
    const savedRef = adminDb
      .collection("savedBooks")
      .doc(`${uid}_${bookId}`);

    const bookRef = adminDb.collection("books").doc(bookId);

    const purchaseRef = adminDb
      .collection("purchases")
      .doc(`${uid}_${bookId}`);

    const result = await adminDb.runTransaction(async (transaction) => {
      const [bookSnapshot, purchaseSnapshot, savedSnapshot] =
        await Promise.all([
          transaction.get(bookRef),
          transaction.get(purchaseRef),
          transaction.get(savedRef),
        ]);

      if (!bookSnapshot.exists) {
        throw new Error("BOOK_NOT_FOUND");
      }

      if (bookSnapshot.data()?.status !== "PUBLISHED") {
        throw new Error("BOOK_NOT_AVAILABLE");
      }

      if (purchaseSnapshot.exists) {
        throw new Error("ALREADY_PURCHASED");
      }

      if (savedSnapshot.exists) {
        return { alreadySaved: true };
      }

      transaction.create(savedRef, {
        userId: uid,
        bookId,
        createdAt: FieldValue.serverTimestamp(),
      });

      return { alreadySaved: false };
    });

    return NextResponse.json({
      success: true,
      alreadySaved: result.alreadySaved,
      message: result.alreadySaved
        ? "Książka znajduje się już na liście zapisanych."
        : "Książka została dodana do zapisanych.",
    });
  } catch (error) {
    if (error instanceof Error) {
      const errors: Record<string, { message: string; status: number }> = {
        BOOK_NOT_FOUND: {
          message: "Nie znaleziono książki.",
          status: 404,
        },
        BOOK_NOT_AVAILABLE: {
          message: "Ta książka nie jest obecnie dostępna.",
          status: 409,
        },
        ALREADY_PURCHASED: {
          message: "Ta książka znajduje się już w Twojej bibliotece zakupionych.",
          status: 409,
        },
      };

      const knownError = errors[error.message];

      if (knownError) {
        return NextResponse.json(
          { error: knownError.message },
          { status: knownError.status }
        );
      }
    }

    console.error("Saved books POST error:", error);

    return NextResponse.json(
      { error: "Nie udało się zapisać książki." },
      { status: 500 }
    );
  }
}

// DELETE – usuwanie książki z zapisanych.
export async function DELETE(request: Request) {
  const uid = await getUid(request);

  if (!uid) {
    return NextResponse.json(
      { error: "Brak lub nieprawidłowy token uwierzytelniający." },
      { status: 401 }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowe dane żądania." },
      { status: 400 }
    );
  }

  const bookId = getBookId(body);

  if (!validBookId(bookId)) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator książki." },
      { status: 400 }
    );
  }

  try {
    const savedRef = adminDb
      .collection("savedBooks")
      .doc(`${uid}_${bookId}`);

    await adminDb.runTransaction(async (transaction) => {
      const savedSnapshot = await transaction.get(savedRef);

      if (!savedSnapshot.exists) {
        return;
      }

      if (savedSnapshot.data()?.userId !== uid) {
        throw new Error("FORBIDDEN");
      }

      transaction.delete(savedRef);
    });

    return NextResponse.json({
      success: true,
      message: "Książka została usunięta z zapisanych.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Brak uprawnień do usunięcia tej książki." },
        { status: 403 }
      );
    }

    console.error("Saved books DELETE error:", error);

    return NextResponse.json(
      { error: "Nie udało się usunąć zapisanej książki." },
      { status: 500 }
    );
  }
}
