"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { redeemJoinCode } from "@/lib/cohorts/actions";
import AuroraBackground from "@/components/AuroraBackground";

export default function JoinCohortPage() {
  const [isPending, startTransition] = useTransition();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ cohortName: string; alreadyMember: boolean } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const r = await redeemJoinCode({ code });
        setResult(r);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal bergabung ke cohort.");
      }
    });
  };

  return (
    <div className="auth-root">
      <AuroraBackground variant="violet" />

      <div className="auth-card">
        <Image src="/logo.png" alt="GenSiaga" width={130} height={40} priority className="auth-logo" />

        <div className="auth-badge">
          <ShieldCheck size={12} />
          <span>Gabung Cohort</span>
        </div>
        <h1 className="auth-title">Masukkan kode cohort</h1>
        <p className="auth-subtitle">Minta kode gabung dari dosen/gurumu untuk bergabung.</p>

        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}

        {result ? (
          <div className="educator-create__success" style={{ marginTop: "1rem" }}>
            <CheckCircle2 size={16} />
            <span>
              {result.alreadyMember ? "Kamu sudah tergabung di" : "Berhasil bergabung ke"} <strong>{result.cohortName}</strong>.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div className="auth-field">
              <label htmlFor="code" className="auth-label">
                Kode Cohort
              </label>
              <input
                id="code"
                name="code"
                type="text"
                required
                maxLength={20}
                placeholder="Contoh: BIO101A3"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="auth-input"
                style={{ textTransform: "uppercase" }}
              />
            </div>
            <button type="submit" disabled={isPending} className="auth-submit">
              {isPending ? "Memproses..." : "Gabung"}
            </button>
          </form>
        )}

        <p className="auth-switch">
          <Link href="/hub">Kembali ke Mission Hub</Link>
        </p>
      </div>
    </div>
  );
}
