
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

    const purchases = purchasesSnapshot.docs
      .map((doc) => {
        const data = doc.data();

        return {
          id: doc.id,
          bookId: data.bookId,
          bookTitle: data.bookTitle,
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
