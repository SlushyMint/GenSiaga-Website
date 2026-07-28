"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Copy, CheckCircle2 } from "lucide-react";
import { createCohort, type CohortSummary } from "@/lib/cohorts/actions";

export default function CreateCohortForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CohortSummary | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const cohort = await createCohort({ name });
        setCreated(cohort);
        setName("");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal membuat cohort.");
      }
    });
  };

  const copyCode = () => {
    if (!created) return;
    navigator.clipboard.writeText(created.joinCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="educator-create">
      <form onSubmit={handleSubmit} className="educator-create__form">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama cohort (mis. Keamanan Siber A3)"
          maxLength={100}
          required
          className="educator-create__input"
        />
        <button type="submit" disabled={isPending} className="educator-create__submit">
          <Plus size={16} />
          <span>{isPending ? "Membuat..." : "Buat Cohort"}</span>
        </button>
      </form>

      {error && (
        <p role="alert" className="educator-create__error">
          {error}
        </p>
      )}

      {created && (
        <div className="educator-create__success">
          <CheckCircle2 size={16} />
          <span>
            Cohort <strong>{created.name}</strong> dibuat. Kode gabung:
          </span>
          <button type="button" onClick={copyCode} className="educator-create__code">
            <span>{created.joinCode}</span>
            <Copy size={13} />
          </button>
          {copied && <span className="educator-create__copied">Disalin!</span>}
        </div>
      )}
    </section>
  );
}
