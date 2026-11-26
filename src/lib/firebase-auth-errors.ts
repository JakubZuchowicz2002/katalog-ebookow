export function getAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error
      ? String(error.code)
      : "";

  switch (code) {
    case "auth/email-already-in-use":
      return "Konto z tym adresem e-mail już istnieje.";

    case "auth/invalid-email":
      return "Podany adres e-mail jest nieprawidłowy.";

    case "auth/weak-password":
      return "Hasło jest zbyt słabe. Użyj minimum 8 znaków.";

    case "auth/invalid-credential":
      return "Nieprawidłowy adres e-mail lub hasło.";

    case "auth/user-disabled":
      return "To konto zostało zablokowane.";

    case "auth/too-many-requests":
      return "Zbyt wiele prób. Spróbuj ponownie później.";

    case "auth/network-request-failed":
      return "Nie udało się połączyć z serwerem.";

    default:
      return "Wystąpił nieoczekiwany błąd. Spróbuj ponownie.";
  }
}