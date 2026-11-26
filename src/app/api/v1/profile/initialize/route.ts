import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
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

    const initialTransactionRef = adminDb
      .collection("walletTransactions")
      .doc(`${uid}_initial`);

    const result = await adminDb.runTransaction(async (transaction) => {
      const userSnapshot = await transaction.get(userRef);

      if (userSnapshot.exists) {
        return { created: false };
      }

      transaction.create(userRef, {
        uid,
        email: decodedToken.email ?? null,
        role: "READER",
        balanceGrosze: 15000,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      transaction.create(initialTransactionRef, {
        userId: uid,
        amountGrosze: 15000,
        type: "INITIAL_CREDIT",
        description: "Początkowe środki demonstracyjne",
        createdAt: FieldValue.serverTimestamp(),
      });

      return { created: true };
    });

    return NextResponse.json({
      success: true,
      profileCreated: result.created,
    });
  } catch (error) {
    console.error("Profile initialization error:", error);

    return NextResponse.json(
      { error: "Nie udało się utworzyć profilu użytkownika." },
      { status: 500 }
    );
  }
}