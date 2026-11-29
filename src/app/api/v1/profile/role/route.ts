
import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_ROLES = ["READER", "EDITOR", "ADMIN"];

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return NextResponse.json(
      { error: "Brak tokenu uwierzytelniającego." },
      { status: 401 }
    );
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);

    const userSnapshot = await adminDb
      .collection("users")
      .doc(decodedToken.uid)
      .get();

    if (!userSnapshot.exists) {
      return NextResponse.json(
        { error: "Profil użytkownika nie istnieje." },
        { status: 404 }
      );
    }

    const role = userSnapshot.data()?.role;

    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Nieprawidłowa rola użytkownika." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        role,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Profile role retrieval error:", error);

    return NextResponse.json(
      { error: "Nie udało się pobrać roli użytkownika." },
      { status: 401 }
    );
  }
}
