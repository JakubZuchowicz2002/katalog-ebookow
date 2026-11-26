
import "server-only";

import { NextResponse } from "next/server";

import { adminAuth, adminDb } from "@/lib/firebase-admin";

export type UserRole = "READER" | "EDITOR" | "ADMIN";

export interface AuthenticatedUser {
  uid: string;
  email: string | null;
  role: UserRole;
}

type AuthResult =
  | {
      success: true;
      user: AuthenticatedUser;
    }
  | {
      success: false;
      response: NextResponse;
    };

const VALID_ROLES: UserRole[] = ["READER", "EDITOR", "ADMIN"];

export async function authorizeRequest(
  request: Request,
  allowedRoles: readonly UserRole[] = VALID_ROLES
): Promise<AuthResult> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return {
      success: false,
      response: NextResponse.json(
        { error: "Brak tokenu uwierzytelniającego." },
        { status: 401 }
      ),
    };
  }

  let decodedToken;

  try {
    decodedToken = await adminAuth.verifyIdToken(token);
  } catch {
    return {
      success: false,
      response: NextResponse.json(
        { error: "Nieprawidłowy lub wygasły token." },
        { status: 401 }
      ),
    };
  }

  try {
    const userSnapshot = await adminDb
      .collection("users")
      .doc(decodedToken.uid)
      .get();

    if (!userSnapshot.exists) {
      return {
        success: false,
        response: NextResponse.json(
          { error: "Profil użytkownika nie istnieje." },
          { status: 404 }
        ),
      };
    }

    const userData = userSnapshot.data();
    const role = userData?.role;

    if (!VALID_ROLES.includes(role)) {
      return {
        success: false,
        response: NextResponse.json(
          { error: "Nieprawidłowa rola użytkownika." },
          { status: 403 }
        ),
      };
    }

    if (!allowedRoles.includes(role)) {
      return {
        success: false,
        response: NextResponse.json(
          { error: "Brak uprawnień do wykonania tej operacji." },
          { status: 403 }
        ),
      };
    }

    return {
      success: true,
      user: {
        uid: decodedToken.uid,
        email: decodedToken.email ?? null,
        role,
      },
    };
  } catch (error) {
    console.error("Authorization error:", error);

    return {
      success: false,
      response: NextResponse.json(
        { error: "Nie udało się zweryfikować uprawnień użytkownika." },
        { status: 500 }
      ),
    };
  }
}
