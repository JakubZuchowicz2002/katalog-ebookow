
import { NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatTimestamp(value: unknown): string | null {
  return value instanceof Timestamp
    ? value.toDate().toISOString()
    : null;
}

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return NextResponse.json(
      { error: "Brak tokenu uwierzytelniającego." },
      { status: 401 }
    );
  }

  let decodedToken;

  try {
    decodedToken = await adminAuth.verifyIdToken(token);
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowy lub wygasły token." },
      { status: 401 }
    );
  }

  try {
    const uid = decodedToken.uid;

    const userRef = adminDb.collection("users").doc(uid);
    const userSnapshot = await userRef.get();

    if (!userSnapshot.exists) {
      return NextResponse.json(
        { error: "Profil użytkownika nie istnieje." },
        { status: 404 }
      );
    }

    const userData = userSnapshot.data()!;

    if (
      typeof userData.balanceGrosze !== "number" ||
      typeof userData.role !== "string"
    ) {
      throw new Error("Nieprawidłowe dane profilu użytkownika.");
    }

    // Historia operacji portfela.
    const transactionsSnapshot = await adminDb
      .collection("walletTransactions")
      .where("userId", "==", uid)
      .get();

    const walletTransactions = transactionsSnapshot.docs
      .map((doc) => {
        const data = doc.data();

        return {
          id: doc.id,
          amountGrosze: data.amountGrosze,
          type: data.type,
          description: data.description,
          bookId: data.bookId ?? null,
          createdAt: formatTimestamp(data.createdAt),
        };
      })
      .sort((a, b) => {
        return (
          (b.createdAt ? Date.parse(b.createdAt) : 0) -
          (a.createdAt ? Date.parse(a.createdAt) : 0)
        );
      });

    // Zakupione książki użytkownika.
    const purchasesSnapshot = await adminDb
      .collection("purchases")
      .where("userId", "==", uid)
      .get();

    type PurchaseDocument = {
      id: string;
      bookId?: unknown;
      bookTitle?: unknown;
      priceGrosze?: unknown;
      status?: unknown;
      contentMode?: unknown;
      createdAt?: unknown;
    };

    const purchaseDocuments: PurchaseDocument[] =
      purchasesSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

    // Zapisane książki użytkownika.
    const savedSnapshot = await adminDb
      .collection("savedBooks")
      .where("userId", "==", uid)
      .get();

    type SavedBookDocument = {
      id: string;
      bookId?: unknown;
      createdAt?: unknown;
    };

    const savedDocuments: SavedBookDocument[] =
      savedSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

    // Łączymy identyfikatory, aby pobrać dane książek jednym odczytem.
    const bookIds = [
      ...new Set(
        [
          ...purchaseDocuments.map((purchase) => purchase.bookId),
          ...savedDocuments.map((savedBook) => savedBook.bookId),
        ].filter(
          (bookId): bookId is string =>
            typeof bookId === "string" && bookId.length > 0
        )
      ),
    ];

    const bookReferences = bookIds.map((bookId) =>
      adminDb.collection("books").doc(bookId)
    );

    const bookSnapshots =
      bookReferences.length > 0
        ? await adminDb.getAll(...bookReferences)
        : [];

    const booksById = new Map(
      bookSnapshots.map((snapshot) => [
        snapshot.id,
        snapshot.exists ? snapshot.data() : null,
      ])
    );

    // Lista zakupionych książek.
    const purchases = purchaseDocuments
      .map((data) => {
        const book =
          typeof data.bookId === "string"
            ? booksById.get(data.bookId)
            : null;

        return {
          id: data.id,
          bookId: data.bookId,
          bookTitle: data.bookTitle,
          authors: Array.isArray(book?.authors)
            ? book.authors
            : [],
          coverUrl:
            typeof book?.coverUrl === "string"
              ? book.coverUrl
              : null,
          priceGrosze: data.priceGrosze,
          status: data.status,
          contentMode: data.contentMode,
          createdAt: formatTimestamp(data.createdAt),
        };
      })
      .sort((a, b) => {
        return (
          (b.createdAt ? Date.parse(b.createdAt) : 0) -
          (a.createdAt ? Date.parse(a.createdAt) : 0)
        );
      });

    // Identyfikatory aktywnych zakupów.
    const purchasedBookIds = new Set(
      purchaseDocuments
        .filter((purchase) => purchase.status === "ACTIVE")
        .map((purchase) => purchase.bookId)
        .filter(
          (bookId): bookId is string =>
            typeof bookId === "string"
        )
    );

    // Lista zapisanych książek bez aktywnego zakupu.
    const savedBooks = savedDocuments
      .map((data) => {
        const book =
          typeof data.bookId === "string"
            ? booksById.get(data.bookId)
            : null;

        if (
          typeof data.bookId !== "string" ||
          purchasedBookIds.has(data.bookId) ||
          !book ||
          book.status !== "PUBLISHED"
        ) {
          return null;
        }

        return {
          id: data.id,
          bookId: data.bookId,
          bookTitle:
            typeof book.title === "string"
              ? book.title
              : "Nieznany tytuł",
          authors: Array.isArray(book.authors)
            ? book.authors
            : [],
          coverUrl:
            typeof book.coverUrl === "string"
              ? book.coverUrl
              : null,
          priceGrosze:
            typeof book.priceGrosze === "number"
              ? book.priceGrosze
              : 0,
          createdAt: formatTimestamp(data.createdAt),
        };
      })
      .filter((book) => book !== null)
      .sort((a, b) => {
        return (
          (b.createdAt ? Date.parse(b.createdAt) : 0) -
          (a.createdAt ? Date.parse(a.createdAt) : 0)
        );
      });

    return NextResponse.json(
      {
        success: true,
        profile: {
          uid: userData.uid,
          email: userData.email,
          role: userData.role,
          balanceGrosze: userData.balanceGrosze,
          createdAt: formatTimestamp(userData.createdAt),
        },
        walletTransactions,
        purchases,
        savedBooks,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Profile retrieval error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać profilu użytkownika." },
      { status: 500 }
    );
  }
}
