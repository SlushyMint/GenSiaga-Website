"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserX, ChevronDown, CheckCircle2, Circle } from "lucide-react";
import { removeCohortMember, type CohortStudentDetail } from "@/lib/cohorts/actions";
import { DIMENSION_LABELS, DIMENSION_ORDER } from "@/lib/cohorts/dimensions";

interface Props {
  cohortId: string;
  initialRoster: CohortStudentDetail[];
}

const ARM_TIMEOUT_MS = 3000;

export default function CohortRoster({ cohortId, initialRoster }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [roster, setRoster] = useState(initialRoster);
  const [error, setError] = useState<string | null>(null);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (armTimer.current) clearTimeout(armTimer.current);
    };
  }, []);

  const handleRemove = (studentId: string) => {
    if (armedId !== studentId) {
      setArmedId(studentId);
      if (armTimer.current) clearTimeout(armTimer.current);
      armTimer.current = setTimeout(() => setArmedId(null), ARM_TIMEOUT_MS);
      return;
    }
    setArmedId(null);
    setError(null);
    startTransition(async () => {
      try {
        await removeCohortMember(cohortId, studentId);
        setRoster((prev) => prev.filter((r) => r.studentId !== studentId));
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal menghapus siswa dari cohort.");
      }
    });
  };

  return (
    <section className="educator-panel">
      <h2 className="educator-panel__title">Anggota Cohort</h2>

      {error && (
        <p role="alert" className="educator-create__error">
          {error}
        </p>
      )}

      {roster.length === 0 ? (
        <p className="educator-empty">Belum ada siswa yang bergabung ke cohort ini.</p>
      ) : (
        <ul className="educator-roster">
          {roster.map((student) => {
            const expanded = expandedId === student.studentId;
            const crs = student.dimensions.cyber_resilience_score;
            return (
              <li key={student.studentId} className="educator-roster__row">
                <div className="educator-roster__row-top">
                  <div className="educator-roster__info">
                    <span className="educator-roster__name">{student.fullName ?? "Tanpa nama"}</span>
                    <span className="educator-roster__email">{student.email ?? "—"}</span>
                  </div>
                  <div className="educator-roster__actions">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : student.studentId)}
                      className={`educator-roster__detail-toggle ${expanded ? "educator-roster__detail-toggle--open" : ""}`}
                    >
                      <span>Detail</span>
                      <ChevronDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(student.studentId)}
                      disabled={isPending}
                      className={`educator-roster__remove ${
                        armedId === student.studentId ? "educator-roster__remove--armed" : ""
                      }`}
                    >
                      <UserX size={14} />
                      <span>{armedId === student.studentId ? "Yakin? Klik lagi" : "Keluarkan"}</span>
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="educator-roster__detail">
                    <div className="educator-roster__detail-crs">
                      <span>Cyber Resilience Score</span>
                      <span className="educator-roster__detail-crs-value">
                        {crs === null || crs === undefined ? "Belum dinilai" : `${crs}%`}
                      </span>
                    </div>

                    <div className="educator-dimensions">
                      {DIMENSION_ORDER.map((key) => {
                        const value = student.dimensions[key];
                        return (
                          <div key={key} className="educator-dimension">
                            <div className="educator-dimension__row">
                              <span className="educator-dimension__label">{DIMENSION_LABELS[key]}</span>
                              <span className="educator-dimension__value">
                                {value === null || value === undefined ? "Belum dinilai" : `${value}%`}
                              </span>
                            </div>
                            <div className="educator-dimension__bar">
                              <div className="educator-dimension__bar-fill" style={{ width: `${value ?? 0}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <ul className="educator-roster__quests">
                      {student.scenarios.map((s) => (
                        <li key={s.slug} className="educator-roster__quest">
                          {s.completed ? (
                            <CheckCircle2 size={14} className="educator-roster__quest-icon educator-roster__quest-icon--done" />
                          ) : (
                            <Circle size={14} className="educator-roster__quest-icon" />
                          )}
                          <span>{s.title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
