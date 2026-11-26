import "server-only";

import {
  applicationDefault,
  getApps,
  initializeApp,
} from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const projectId = process.env.GOOGLE_CLOUD_PROJECT;

if (!projectId) {
  throw new Error("Missing GOOGLE_CLOUD_PROJECT environment variable.");
}

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: applicationDefault(),
        projectId,
      });

export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp);