
const fs = require("node:fs");
const path = require("node:path");

const {
  applicationDefault,
  getApps,
  initializeApp,
} = require("firebase-admin/app");

const {
  FieldValue,
  getFirestore,
} = require("firebase-admin/firestore");

require("@next/env").loadEnvConfig(process.cwd());

const projectId = process.env.GOOGLE_CLOUD_PROJECT;

if (!projectId) {
  throw new Error(
    "Brak zmiennej GOOGLE_CLOUD_PROJECT. Sprawdź plik .env.local."
  );
}

const app =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: applicationDefault(),
        projectId,
      });

const db = getFirestore(app);

const seedPath = path.join(
  __dirname,
  "..",
  "data",
  "books-seed.json"
);

function generatePriceGrosze() {
  const prices = [];

  for (let zł = 5; zł < 40; zł++) {
    prices.push(zł * 100);
    prices.push(zł * 100 + 99);
  }

  prices.push(4000);

  return prices[Math.floor(Math.random() * prices.length)];
}

async function main() {
  if (!fs.existsSync(seedPath)) {
    throw new Error(`Nie znaleziono pliku: ${seedPath}`);
  }

  const books = JSON.parse(fs.readFileSync(seedPath, "utf8"));

  if (!Array.isArray(books) || books.length === 0) {
    throw new Error("Plik books-seed.json nie zawiera listy książek.");
  }

  console.log(`Liczba książek w pliku: ${books.length}`);

  const validBooks = books.filter((book) => {
    return (
      typeof book.sourceId === "string" &&
      book.sourceId.length > 0 &&
      typeof book.title === "string" &&
      typeof book.coverUrl === "string"
    );
  });

  if (validBooks.length !== books.length) {
    throw new Error(
      `Nieprawidłowe rekordy: ${books.length - validBooks.length}. Przerwano import.`
    );
  }

  const seenIds = new Set();

  for (const book of validBooks) {
    if (seenIds.has(book.sourceId)) {
      throw new Error(`Powtórzony sourceId: ${book.sourceId}`);
    }

    seenIds.add(book.sourceId);
  }

  const writer = db.bulkWriter();

  let imported = 0;
  let skipped = 0;

  for (let i = 0; i < validBooks.length; i += 300) {
    const chunk = validBooks.slice(i, i + 300);

    const references = chunk.map((book) =>
      db.collection("books").doc(book.sourceId)
    );

    const snapshots = await db.getAll(...references);

    for (let j = 0; j < chunk.length; j++) {
      const book = chunk[j];
      const snapshot = snapshots[j];

      if (snapshot.exists) {
        skipped++;
        continue;
      }

      const data = {
        title: book.title,
        authors: book.authors || [],
        description: book.description || "",
        genres: book.genres || [],
        subjects: book.subjects || [],
        category: book.genres?.[0] || "Other",
        language: book.language || "en",
        coverUrl: book.coverUrl,

        source: book.source || "Standard Ebooks",
        sourceId: book.sourceId,
        sourceUrl: book.identifier || "",
        repositoryUrl: book.repositoryUrl || "",

        priceGrosze: generatePriceGrosze(),
        status: "PUBLISHED",
        purchasable: true,
        contentMode: "DEMO",

        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      writer.create(references[j], data);
      imported++;
    }

    console.log(
      `Sprawdzono ${Math.min(i + chunk.length, validBooks.length)} / ${validBooks.length}`
    );
  }

  await writer.close();

  console.log("\n=== IMPORT ZAKOŃCZONY ===");
  console.log(`Dodano: ${imported}`);
  console.log(`Pominięto (już istniejące): ${skipped}`);
  console.log(`Łącznie w pliku: ${validBooks.length}`);
}

main().catch((error) => {
  console.error("\nBŁĄD IMPORTU:");
  console.error(error);
  process.exitCode = 1;
});
