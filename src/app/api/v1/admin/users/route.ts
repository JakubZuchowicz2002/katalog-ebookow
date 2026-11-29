
import { NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase-admin";
import { authorizeRequest, type UserRole } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_ROLES: UserRole[] = ["READER", "EDITOR", "ADMIN"];

function formatTimestamp(value: unknown): string | null {
  return value instanceof Timestamp
    ? value.toDate().toISOString()
    : null;
}

// Lista użytkowników – tylko administrator.
export async function GET(request: Request) {
  const auth = await authorizeRequest(request, ["ADMIN"]);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const snapshot = await adminDb.collection("users").get();

    const users = snapshot.docs.map((document) => {
      const data = document.data();

      return {
        uid: document.id,
        email: data.email ?? null,
        role: data.role ?? null,
        balanceGrosze:
          typeof data.balanceGrosze === "number" &&
          Number.isSafeInteger(data.balanceGrosze)
            ? data.balanceGrosze
            : null,
        createdAt: formatTimestamp(data.createdAt),
      };
    });

    users.sort((a, b) =>
      String(a.email ?? "").localeCompare(String(b.email ?? ""))
    );

    return NextResponse.json(
      { success: true, users },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Admin users retrieval error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać listy użytkowników." },
      { status: 500 }
    );
  }
}

// Zmiana roli użytkownika – tylko administrator.
export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, ["ADMIN"]);

  if (!auth.success) {
    return auth.response;
  }

  try {
    const body = await request.json();

    const uid = body.uid;
    const role = body.role;

    if (
      typeof uid !== "string" ||
      uid.trim().length === 0 ||
      !VALID_ROLES.includes(role)
    ) {
      return NextResponse.json(
        { error: "Nieprawidłowe dane użytkownika lub rola." },
        { status: 400 }
      );
    }

    if (uid === auth.user.uid) {
      return NextResponse.json(
        { error: "Nie możesz zmienić własnej roli." },
        { status: 403 }
      );
    }

    const userRef = adminDb.collection("users").doc(uid);

    const result = await adminDb.runTransaction(async (transaction) => {
      const userSnapshot = await transaction.get(userRef);

      if (!userSnapshot.exists) {
        return { updated: false };
      }

      transaction.update(userRef, {
        role,
        roleUpdatedAt: FieldValue.serverTimestamp(),
        roleUpdatedBy: auth.user.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { updated: true };
    });

    if (!result.updated) {
      return NextResponse.json(
        { error: "Nie znaleziono użytkownika." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Rola użytkownika została zmieniona.",
    });
  } catch (error) {
    console.error("Admin role update error:", error);

    return NextResponse.json(
      { error: "Nie udało się zmienić roli użytkownika." },
      { status: 500 }
    );
  }
}
