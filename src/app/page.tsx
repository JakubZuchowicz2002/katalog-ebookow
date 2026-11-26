import Link from "next/link";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.logo}>
          EBOOK<span>LIBRARY</span>
        </Link>

        <nav className={styles.navigation}>
          <Link href="/login" className={styles.loginLink}>
            Zaloguj się
          </Link>

          <Link href="/register" className={styles.registerLink}>
            Utwórz konto
          </Link>

          <Link href="/catalog" className={styles.loginLink}>
          Katalog
          </Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <div className={styles.content}>
          <span className={styles.eyebrow}>
            SECURE E-BOOK LIBRARY
          </span>

          <h1>
            Twoja biblioteka.
            <br />
            <span>Twoje zasady dostępu.</span>
          </h1>

          <p className={styles.description}>
            Odkrywaj publikacje, kupuj dostęp za pomocą
            środków demonstracyjnych i korzystaj z e-booków
            dostępnych wyłącznie dla uprawnionych czytelników.
          </p>

          <div className={styles.actions}>
            <Link href="/register" className={styles.primaryButton}>
              Utwórz bezpłatne konto
            </Link>

            <Link href="/login" className={styles.secondaryButton}>
              Mam już konto
            </Link>

            <Link href="/catalog" className={styles.secondaryButton}>
            Przeglądaj katalog
            </Link>
          </div>

          <div className={styles.note}>
            Projekt demonstracyjny · Bez rzeczywistych płatności
          </div>
        </div>

        <div className={styles.info}>
          <div className={styles.infoItem}>
            <span className={styles.number}>01</span>
            <div>
              <h2>Odkrywaj</h2>
              <p>Przeglądaj katalog dostępnych publikacji.</p>
            </div>
          </div>

          <div className={styles.infoItem}>
            <span className={styles.number}>02</span>
            <div>
              <h2>Kupuj</h2>
              <p>Korzystaj z wirtualnego portfela demonstracyjnego.</p>
            </div>
          </div>

          <div className={styles.infoItem}>
            <span className={styles.number}>03</span>
            <div>
              <h2>Czytaj</h2>
              <p>Uzyskuj bezpieczny dostęp do zakupionych e-booków.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>SECURE E-BOOK LIBRARY</span>
        <span>© 2026 · Projekt T4-15</span>
      </footer>
    </main>
  );
}