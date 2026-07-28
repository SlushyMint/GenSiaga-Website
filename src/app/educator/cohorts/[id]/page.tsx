import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Users, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCohortAnalytics, getCohortStudentDetail, type CohortStudentDetail } from "@/lib/cohorts/actions";
import { DIMENSION_LABELS, DIMENSION_ORDER } from "@/lib/cohorts/dimensions";
import CohortSettings from "./CohortSettings";
import CohortRoster from "./CohortRoster";

export default async function CohortAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: cohort } = await supabase.from("cohorts").select("name, join_code").eq("id", id).maybeSingle();

  if (!cohort) notFound();

  let analytics;
  try {
    analytics = await getCohortAnalytics(id);
  } catch {
    notFound();
  }

  let roster: CohortStudentDetail[] = [];
  try {
    roster = await getCohortStudentDetail(id);
  } catch {
    // Non-fatal — the page still works without the roster.
  }

  const crs = analytics.dimensions.cyber_resilience_score;

  return (
    <div className="educator-root">
      <header className="educator-header">
        <Image src="/logo.png" alt="GenSiaga" width={120} height={36} priority className="educator-header__logo" />
        <Link href="/educator" className="educator-header__back">
          <ArrowLeft size={14} />
          <span>Semua Cohort</span>
        </Link>
      </header>

      <main className="educator-main">
        <section className="educator-hero">
          <h1 className="educator-hero__title">{cohort.name}</h1>
          <p className="educator-hero__subtitle">
            Kode gabung: <strong>{cohort.join_code}</strong>
          </p>
        </section>

        <CohortSettings cohortId={id} initialName={cohort.name} initialJoinCode={cohort.join_code} />

        <section className="educator-stats">
          <div className="educator-stat-card">
            <div className="educator-stat-card__icon">
              <Users size={20} />
            </div>
            <div className="educator-stat-card__value">{analytics.studentCount}</div>
            <div className="educator-stat-card__label">Siswa Bergabung</div>
          </div>
          <div className="educator-stat-card">
            <div className="educator-stat-card__icon">
              <Trophy size={20} />
            </div>
            <div className="educator-stat-card__value">{crs?.avg ?? "—"}</div>
            <div className="educator-stat-card__label">
              Rata-rata Cyber Resilience Score
              {crs && crs.n > 0 && crs.n < analytics.studentCount && (
                <span className="educator-stat-card__caveat"> (dari {crs.n} siswa)</span>
              )}
            </div>
          </div>
        </section>

        <CohortRoster cohortId={id} initialRoster={roster} />

        <section className="educator-panel">
          <h2 className="educator-panel__title">Kompetensi per Dimensi</h2>
          {analytics.studentCount === 0 ? (
            <p className="educator-empty">Belum ada siswa yang bergabung ke cohort ini.</p>
          ) : (
            <div className="educator-dimensions">
              {DIMENSION_ORDER.map((key) => {
                const d = analytics.dimensions[key];
                const avg = d?.avg ?? null;
                const n = d?.n ?? 0;
                return (
                  <div key={key} className="educator-dimension">
                    <div className="educator-dimension__row">
                      <span className="educator-dimension__label">{DIMENSION_LABELS[key]}</span>
                      <span className="educator-dimension__value">
                        {avg === null ? "Belum dinilai" : `${avg}%`}
                        {n > 0 && n < analytics.studentCount && (
                          <span className="educator-dimension__n"> ({n}/{analytics.studentCount} siswa)</span>
                        )}
                      </span>
                    </div>
                    <div className="educator-dimension__bar">
                      <div className="educator-dimension__bar-fill" style={{ width: `${avg ?? 0}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="educator-panel">
          <h2 className="educator-panel__title">Tingkat Penyelesaian Quest</h2>
          {analytics.studentCount === 0 ? (
            <p className="educator-empty">Belum ada siswa yang bergabung ke cohort ini.</p>
          ) : (
            <div className="educator-scenarios">
              {analytics.scenarios.map((s) => {
                const percent = analytics.studentCount > 0 ? Math.round((s.completedCount / analytics.studentCount) * 100) : 0;
                return (
                  <div key={s.slug} className="educator-dimension">
                    <div className="educator-dimension__row">
                      <span className="educator-dimension__label">{s.title}</span>
                      <span className="educator-dimension__value">
                        {s.completedCount}/{analytics.studentCount} siswa ({percent}%)
                      </span>
                    </div>
                    <div className="educator-dimension__bar">
                      <div className="educator-dimension__bar-fill" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
