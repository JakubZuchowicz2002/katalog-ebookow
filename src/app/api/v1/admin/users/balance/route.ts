
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase-admin";
import { authorizeRequest } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ADJUSTMENT_GROSZE = 10_000_000;

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, ["ADMIN"]);

  if (!auth.success) {
    return auth.response;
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

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { error: "Nieprawidłowe dane operacji." },
      { status: 400 }
    );
  }

  const data = body as Record<string, unknown>;

  const uid = data.uid;
  const amountGrosze = data.amountGrosze;
  const operation = data.operation;
  const reason = data.reason;

  if (
    typeof uid !== "string" ||
    uid.trim().length === 0 ||
    uid.length > 128
  ) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator użytkownika." },
      { status: 400 }
    );
  }

  if (
    typeof amountGrosze !== "number" ||
    !Number.isSafeInteger(amountGrosze) ||
    amountGrosze <= 0 ||
    amountGrosze > MAX_ADJUSTMENT_GROSZE
  ) {
    return NextResponse.json(
      { error: "Kwota musi być dodatnią liczbą całkowitą nieprzekraczającą 100 000 zł." },
      { status: 400 }
    );
  }

  if (operation !== "ADD" && operation !== "REMOVE") {
    return NextResponse.json(
      { error: "Nieprawidłowy rodzaj operacji." },
      { status: 400 }
    );
  }

  if (
    reason !== undefined &&
    reason !== null &&
    (
      typeof reason !== "string" ||
      reason.trim().length > 250 ||
      (reason.trim().length > 0 && reason.trim().length < 3)
    )
  ) {
    return NextResponse.json(
      { error: "Uzasadnienie może mieć maksymalnie 250 znaków." },
      { status: 400 }
    );
  }

  const uidValue = uid.trim();
  const reasonValue =
    typeof reason === "string" && reason.trim().length > 0
      ? reason.trim()
      : "Korekta salda przez administratora";
    const userRef = adminDb.collection("users").doc(uidValue);
    const transactionRef = adminDb.collection("walletTransactions").doc();

    try {
    const result = await adminDb.runTransaction(async (transaction) => {
      const userSnapshot = await transaction.get(userRef);

      if (!userSnapshot.exists) {
        throw new Error("USER_NOT_FOUND");
      }

      const userData = userSnapshot.data()!;
      const currentBalance = userData.balanceGrosze;

      if (
        typeof currentBalance !== "number" ||
        !Number.isSafeInteger(currentBalance) ||
        currentBalance < 0
      ) {
        throw new Error("INVALID_BALANCE");
      }

      const change =
        operation === "ADD" ? amountGrosze : -amountGrosze;

      const newBalance = currentBalance + change;

      if (!Number.isSafeInteger(newBalance)) {
        throw new Error("INVALID_BALANCE");
      }

      if (newBalance < 0) {
        throw new Error("INSUFFICIENT_FUNDS");
      }

      transaction.update(userRef, {
        balanceGrosze: newBalance,
        updatedAt: FieldValue.serverTimestamp(),
      });

      transaction.create(transactionRef, {
        userId: uidValue,
        amountGrosze: change,
        type: "ADMIN_ADJUSTMENT",
        description: reasonValue,
        adminId: auth.user.uid,
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        previousBalanceGrosze: currentBalance,
        newBalanceGrosze: newBalance,
        amountGrosze: change,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Saldo użytkownika zostało zaktualizowane.",
      ...result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "USER_NOT_FOUND") {
        return NextResponse.json(
          { error: "Nie znaleziono użytkownika." },
          { status: 404 }
        );
      }

      if (error.message === "INVALID_BALANCE") {
        return NextResponse.json(
          { error: "Saldo użytkownika ma nieprawidłową wartość." },
          { status: 500 }
        );
      }

      if (error.message === "INSUFFICIENT_FUNDS") {
        return NextResponse.json(
          { error: "Nie można odjąć więcej środków, niż użytkownik posiada." },
          { status: 409 }
        );
      }
    }

    console.error("Admin balance adjustment error:", error);

    return NextResponse.json(
      { error: "Nie udało się zmienić salda użytkownika." },
      { status: 500 }
    );
  }
}
