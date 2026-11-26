
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // 1. Weryfikacja tokenu Firebase.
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

  // 2. Pobranie identyfikatora książki.
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Nieprawidłowe dane żądania." },
      { status: 400 }
    );
  }

  const bookId =
    typeof body === "object" &&
    body !== null &&
    "bookId" in body &&
    typeof body.bookId === "string"
      ? body.bookId
      : "";

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(bookId)) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator książki." },
      { status: 400 }
    );
  }

  try {
    const uid = decodedToken.uid;

    const userRef = adminDb.collection("users").doc(uid);
    const bookRef = adminDb.collection("books").doc(bookId);

    // Identyfikatory deterministyczne zapobiegają
    // wielokrotnemu zapisaniu tego samego zakupu.
    const purchaseId = `${uid}_${bookId}`;

    const purchaseRef = adminDb
      .collection("purchases")
      .doc(purchaseId);

    const walletTransactionRef = adminDb
      .collection("walletTransactions")
      .doc(`purchase_${purchaseId}`);

    // 3. Transakcja zakupu.
    const result = await adminDb.runTransaction(async (transaction) => {
      // Wszystkie odczyty wykonujemy przed zapisami.
      const userSnapshot = await transaction.get(userRef);
      const bookSnapshot = await transaction.get(bookRef);
      const purchaseSnapshot = await transaction.get(purchaseRef);

      if (!userSnapshot.exists) {
        throw new Error("PROFILE_NOT_FOUND");
      }

      if (!bookSnapshot.exists) {
        throw new Error("BOOK_NOT_FOUND");
      }

      if (purchaseSnapshot.exists) {
        throw new Error("ALREADY_PURCHASED");
      }

      const userData = userSnapshot.data()!;
      const bookData = bookSnapshot.data()!;

      if (
        typeof userData.balanceGrosze !== "number" ||
        !Number.isSafeInteger(userData.balanceGrosze) ||
        userData.balanceGrosze < 0
      ) {
        throw new Error("INVALID_BALANCE");
      }

      if (
        bookData.status !== "PUBLISHED" ||
        bookData.purchasable !== true
      ) {
        throw new Error("BOOK_NOT_AVAILABLE");
      }

      const priceGrosze = bookData.priceGrosze;

      if (
        typeof priceGrosze !== "number" ||
        !Number.isSafeInteger(priceGrosze) ||
        priceGrosze <= 0
      ) {
        throw new Error("INVALID_BOOK_PRICE");
      }

      const currentBalance = userData.balanceGrosze;

      if (currentBalance < priceGrosze) {
        throw new Error("INSUFFICIENT_FUNDS");
      }

      const newBalance = currentBalance - priceGrosze;

      // 4. Aktualizacja salda.
      transaction.update(userRef, {
        balanceGrosze: newBalance,
        updatedAt: FieldValue.serverTimestamp(),
      });

      // 5. Zapis zakupu.
      transaction.create(purchaseRef, {
        userId: uid,
        bookId,
        bookTitle: bookData.title ?? "Nieznany tytuł",
        priceGrosze,
        status: "ACTIVE",
        contentMode: bookData.contentMode ?? "DEMO",
        createdAt: FieldValue.serverTimestamp(),
      });

      // 6. Zapis operacji w portfelu.
      transaction.create(walletTransactionRef, {
        userId: uid,
        amountGrosze: -priceGrosze,
        type: "BOOK_PURCHASE",
        description: `Zakup książki: ${bookData.title ?? "Nieznany tytuł"}`,
        bookId,
        purchaseId,
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        purchaseId,
        bookId,
        bookTitle: bookData.title ?? "Nieznany tytuł",
        priceGrosze,
        balanceGrosze: newBalance,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Książka została zakupiona.",
      purchase: result,
    });
  } catch (error) {
    if (error instanceof Error) {
      const errors: Record<string, { message: string; status: number }> = {
        PROFILE_NOT_FOUND: {
          message: "Profil użytkownika nie istnieje.",
          status: 404,
        },
        BOOK_NOT_FOUND: {
          message: "Nie znaleziono książki.",
          status: 404,
        },
        ALREADY_PURCHASED: {
          message: "Ta książka została już zakupiona.",
          status: 409,
        },
        BOOK_NOT_AVAILABLE: {
          message: "Ta książka nie jest obecnie dostępna do zakupu.",
          status: 409,
        },
        INVALID_BALANCE: {
          message: "Nieprawidłowe saldo portfela.",
          status: 500,
        },
        INVALID_BOOK_PRICE: {
          message: "Nieprawidłowa cena książki.",
          status: 500,
        },
        INSUFFICIENT_FUNDS: {
          message: "Brak wystarczających środków w portfelu.",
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

    console.error("Book purchase error:", error);

    return NextResponse.json(
      { error: "Nie udało się zrealizować zakupu." },
      { status: 500 }
    );
  }
}
