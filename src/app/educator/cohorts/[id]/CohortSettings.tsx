"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, RefreshCw, Trash2, Check, Copy } from "lucide-react";
import { renameCohort, deleteCohort, regenerateJoinCode } from "@/lib/cohorts/actions";

interface Props {
  cohortId: string;
  initialName: string;
  initialJoinCode: string;
}

const ARM_TIMEOUT_MS = 3000;

export default function CohortSettings({ cohortId, initialName, initialJoinCode }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(initialName);
  const [editingName, setEditingName] = useState(false);

  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copied, setCopied] = useState(false);

  const [regenArmed, setRegenArmed] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const regenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (regenTimer.current) clearTimeout(regenTimer.current);
      if (deleteTimer.current) clearTimeout(deleteTimer.current);
    };
  }, []);

  const handleRename = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await renameCohort(cohortId, { name });
        setName(result.name);
        setEditingName(false);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal mengubah nama cohort.");
      }
    });
  };

  const handleRegenerate = () => {
    if (!regenArmed) {
      setRegenArmed(true);
      regenTimer.current = setTimeout(() => setRegenArmed(false), ARM_TIMEOUT_MS);
      return;
    }
    setRegenArmed(false);
    setError(null);
    startTransition(async () => {
      try {
        const result = await regenerateJoinCode(cohortId);
        setJoinCode(result.joinCode);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal membuat ulang kode gabung.");
      }
    });
  };

  const handleDelete = () => {
    if (!deleteArmed) {
      setDeleteArmed(true);
      deleteTimer.current = setTimeout(() => setDeleteArmed(false), ARM_TIMEOUT_MS);
      return;
    }
    setDeleteArmed(false);
    setError(null);
    startTransition(async () => {
      try {
        await deleteCohort(cohortId);
        router.push("/educator");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal menghapus cohort.");
      }
    });
  };

  const copyCode = () => {
    navigator.clipboard.writeText(joinCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="educator-settings">
      <h2 className="educator-panel__title">Pengaturan Cohort</h2>

      <div className="educator-settings__row">
        {editingName ? (
          <form onSubmit={handleRename} className="educator-settings__rename-form">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
              autoFocus
              className="educator-create__input"
            />
            <button type="submit" disabled={isPending} className="educator-settings__button">
              <Check size={14} />
              <span>Simpan</span>
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            className="educator-settings__button"
          >
            <Pencil size={14} />
            <span>Ubah Nama</span>
          </button>
        )}

        <button type="button" onClick={copyCode} className="educator-create__code">
          <span>Kode: {joinCode}</span>
          <Copy size={13} />
        </button>
        {copied && <span className="educator-create__copied">Disalin!</span>}

        <button
          type="button"
          onClick={handleRegenerate}
          disabled={isPending}
          className={`educator-settings__button ${regenArmed ? "educator-settings__button--armed" : ""}`}
        >
          <RefreshCw size={14} />
          <span>{regenArmed ? "Yakin? Klik lagi" : "Buat Ulang Kode"}</span>
        </button>

        <button
          type="button"
          onClick={handleDelete}
          disabled={isPending}
          className={`educator-settings__button educator-settings__button--danger ${
            deleteArmed ? "educator-settings__button--armed" : ""
          }`}
        >
          <Trash2 size={14} />
          <span>{deleteArmed ? "Yakin? Klik lagi" : "Hapus Cohort"}</span>
        </button>
      </div>

      {error && (
        <p role="alert" className="educator-create__error">
          {error}
        </p>
      )}
    </section>
  );
}
