import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Users, ShieldCheck, ChevronRight, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listMyCohorts } from "@/lib/cohorts/actions";
import { signOut } from "@/app/actions";
import CreateCohortForm from "./CreateCohortForm";

export default async function EducatorDashboardPage() {
  // Belt-and-suspenders alongside the middleware guard: a student landing
  // here directly (e.g. a stale link, or a request middleware didn't catch)
  // gets a clean redirect instead of listMyCohorts()'s requireEducator()
  // throwing and surfacing Next's generic error page.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
  if (profile?.role !== "educator") redirect("/");

  const cohorts = await listMyCohorts();

  return (
    <div className="educator-root">
      <header className="educator-header">
        <Image src="/logo.png" alt="GenSiaga" width={120} height={36} priority className="educator-header__logo" />
        <div className="educator-header__right">
          <div className="educator-header__badge">
            <ShieldCheck size={12} />
            <span>Dashboard Pendidik</span>
          </div>
          <form action={signOut}>
            <button type="submit" className="educator-header__signout" title="Keluar">
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </header>

      <main className="educator-main">
        <section className="educator-hero">
          <h1 className="educator-hero__title">Cohort Kamu</h1>
          <p className="educator-hero__subtitle">
            Buat cohort, bagikan kode gabung ke siswa, dan pantau kemajuan kompetensi keamanan digital mereka secara
            agregat.
          </p>
        </section>

        <CreateCohortForm />

        <section className="educator-cohorts">
          {cohorts.length === 0 ? (
            <p className="educator-empty">Belum ada cohort. Buat cohort pertamamu di atas.</p>
          ) : (
            cohorts.map((cohort) => (
              <Link key={cohort.id} href={`/educator/cohorts/${cohort.id}`} className="educator-cohort-card">
                <div className="educator-cohort-card__info">
                  <h2 className="educator-cohort-card__name">{cohort.name}</h2>
                  <div className="educator-cohort-card__meta">
                    <Users size={13} />
                    <span>{cohort.studentCount} siswa</span>
                    <span className="educator-cohort-card__code">Kode: {cohort.joinCode}</span>
                  </div>
                </div>
                <ChevronRight size={18} className="educator-cohort-card__arrow" />
              </Link>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
