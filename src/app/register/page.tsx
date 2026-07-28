import Image from "next/image";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { signUp } from "./actions";
import AuroraBackground from "@/components/AuroraBackground";

export default async function RegisterPage({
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
          <span>Daftar</span>
        </div>
        <h1 className="auth-title">Buat akun GenSiaga</h1>
        <p className="auth-subtitle">Mulai latih insting cyber-resilience-mu.</p>

        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}

        <form action={signUp} className="auth-form" noValidate>
          <div className="auth-field">
            <label htmlFor="fullName" className="auth-label">
              Nama Lengkap
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              required
              autoComplete="name"
              maxLength={100}
              placeholder="Nama kamu"
              className="auth-input"
            />
          </div>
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
              autoComplete="new-password"
              minLength={8}
              placeholder="Minimal 8 karakter"
              className="auth-input"
            />
          </div>
          <div className="auth-field">
            <span className="auth-label">Daftar sebagai</span>
            <div className="auth-role-picker">
              <label className="auth-role-option">
                <input type="radio" name="role" value="student" defaultChecked />
                <span>Pelajar</span>
              </label>
              <label className="auth-role-option">
                <input type="radio" name="role" value="educator" />
                <span>Pendidik</span>
              </label>
            </div>
          </div>
          <button type="submit" className="auth-submit">
            Daftar
          </button>
        </form>

        <p className="auth-switch">
          Sudah punya akun? <Link href="/login">Masuk</Link>
        </p>
      </div>
    </div>
  );
}
