import Image from "next/image";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { signIn } from "./actions";
import AuroraBackground from "@/components/AuroraBackground";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="auth-root">
      <AuroraBackground variant="violet" />

      <div className="auth-card">
        <Image src="/logo.png" alt="GenSiaga" width={130} height={40} priority className="auth-logo" />

        <div className="auth-badge">
          <ShieldCheck size={12} />
          <span>Masuk</span>
        </div>
        <h1 className="auth-title">Selamat datang kembali</h1>
        <p className="auth-subtitle">Lanjutkan progres belajar keamanan digitalmu.</p>

        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}

        <form action={signIn} className="auth-form" noValidate>
          <div className="auth-field">
            <label htmlFor="email" className="auth-label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="nama@kampus.ac.id"
              className="auth-input"
            />
          </div>
          <div className="auth-field">
            <label htmlFor="password" className="auth-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              minLength={8}
              placeholder="••••••••"
              className="auth-input"
            />
          </div>
          <button type="submit" className="auth-submit">
            Masuk
          </button>
        </form>

        <p className="auth-switch">
          Belum punya akun? <Link href="/register">Daftar sekarang</Link>
        </p>
      </div>
    </div>
  );
}
