
import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE_MAX_AGE = 15 * 60;

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  const { id: bookId } = await context.params;

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(bookId)) {
    return NextResponse.json(
      { error: "Nieprawidłowy identyfikator książki." },
      { status: 400 }
    );
  }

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

    // Sprawdzenie zakupu użytkownika.
    const purchaseId = `${uid}_${bookId}`;

    const purchaseSnapshot = await adminDb
      .collection("purchases")
      .doc(purchaseId)
      .get();

    if (!purchaseSnapshot.exists) {
      return NextResponse.json(
        { error: "Nie masz aktywnego zakupu tej książki." },
        { status: 403 }
      );
    }

    const purchase = purchaseSnapshot.data();

    if (
      purchase?.userId !== uid ||
      purchase?.bookId !== bookId ||
      purchase?.status !== "ACTIVE"
    ) {
      return NextResponse.json(
        { error: "Nie masz aktywnego zakupu tej książki." },
        { status: 403 }
      );
    }

    // Pobranie konfiguracji podpisywania.
    const encodedKey = process.env.CDN_SIGNING_KEY;
    const keyName = process.env.CDN_SIGNING_KEY_NAME;
    const publicBaseUrl = process.env.PUBLIC_BASE_URL;

    if (!encodedKey || !keyName || !publicBaseUrl) {
      throw new Error("Missing CDN signing configuration.");
    }

    const baseUrl = new URL(publicBaseUrl);

    if (
      !["http:", "https:"].includes(baseUrl.protocol) ||
      baseUrl.pathname !== "/" ||
      baseUrl.search ||
      baseUrl.hash
    ) {
      throw new Error("Invalid PUBLIC_BASE_URL.");
    }

    // Odtworzenie oryginalnego klucza 128-bitowego.
    const signingKey = Buffer.from(encodedKey, "base64url");

    if (signingKey.length !== 16) {
      throw new Error("Invalid CDN signing key length.");
    }

    // Polityka dostępu do konkretnej książki.
    const expires = Math.floor(Date.now() / 1000) + COOKIE_MAX_AGE;

    const urlPrefix = `${baseUrl.origin}/ebooks/${bookId}/`;

    const encodedPrefix = Buffer
      .from(urlPrefix, "utf8")
      .toString("base64url");

    const policy =
      `URLPrefix=${encodedPrefix}:Expires=${expires}:KeyName=${keyName}`;

    // Podpis HMAC-SHA1.
    const signature = createHmac("sha1", signingKey)
      .update(policy, "utf8")
      .digest("base64url");

    const cookieValue = `${policy}:Signature=${signature}`;

    // Przygotowanie odpowiedzi.
    const response = NextResponse.json(
      {
        success: true,
        bookId,
        expiresAt: expires,
        expiresInSeconds: COOKIE_MAX_AGE,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
          Pragma: "no-cache",
        },
      }
    );

    // Ustawienie ciasteczka bez kodowania wartości polityki.
    const cookieAttributes = [
      `Cloud-CDN-Cookie=${cookieValue}`,
      `Path=/ebooks/${bookId}/`,
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${COOKIE_MAX_AGE}`,
    ];

    if (baseUrl.protocol === "https:") {
      cookieAttributes.push("Secure");
    }

    response.headers.append(
      "Set-Cookie",
      cookieAttributes.join("; ")
    );

    signingKey.fill(0);

    return response;
  } catch (error) {
    console.error("Issue ebook CDN cookie error:", error);

    return NextResponse.json(
      { error: "Nie udało się przygotować dostępu do książki." },
      { status: 500 }
    );
  }
}
