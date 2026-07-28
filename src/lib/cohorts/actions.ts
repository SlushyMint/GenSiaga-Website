"use server";

import { createClient } from "@/lib/supabase/server";
import { generateJoinCode } from "./joinCode";
import {
  cohortIdSchema,
  createCohortSchema,
  redeemJoinCodeSchema,
  renameCohortSchema,
  type CreateCohortInput,
  type RedeemJoinCodeInput,
  type RenameCohortInput,
} from "./schema";

export interface CohortSummary {
  id: string;
  name: string;
  joinCode: string;
  createdAt: string;
  studentCount: number;
}

export interface CohortAnalytics {
  studentCount: number;
  dimensions: Record<string, { avg: number | null; n: number }>;
  scenarios: Array<{ slug: string; title: string; completedCount: number }>;
}

async function requireEducator() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Harus masuk terlebih dahulu.");

  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

  if (profile?.role !== "educator") throw new Error("Hanya akun pendidik yang dapat melakukan ini.");

  return { supabase, userId: user.id };
}

const JOIN_CODE_INSERT_RETRIES = 5;

/** Creates a cohort owned by the calling educator, retrying on the rare
 * join_code collision (unique constraint) instead of trusting a single
 * random draw. */
export async function createCohort(input: CreateCohortInput): Promise<CohortSummary> {
  const parsed = createCohortSchema.parse(input);
  const { supabase, userId } = await requireEducator();

  for (let attempt = 0; attempt < JOIN_CODE_INSERT_RETRIES; attempt++) {
    const joinCode = generateJoinCode();
    const { data, error } = await supabase
      .from("cohorts")
      .insert({ educator_id: userId, name: parsed.name, join_code: joinCode })
      .select("id, name, join_code, created_at")
      .single();

    if (!error && data) {
      return { id: data.id, name: data.name, joinCode: data.join_code, createdAt: data.created_at, studentCount: 0 };
    }

    // 23505 = unique_violation. Any other error isn't a collision — bail out.
    if (error?.code !== "23505") {
      throw new Error("Gagal membuat cohort.");
    }
  }

  throw new Error("Gagal membuat cohort setelah beberapa percobaan. Coba lagi.");
}

export async function listMyCohorts(): Promise<CohortSummary[]> {
  const { supabase } = await requireEducator();

  const { data, error } = await supabase
    .from("cohorts")
    .select("id, name, join_code, created_at, cohort_memberships(count)")
    .order("created_at", { ascending: false });

  if (error || !data) throw new Error("Gagal memuat daftar cohort.");

  return data.map((c) => ({
    id: c.id,
    name: c.name,
    joinCode: c.join_code,
    createdAt: c.created_at,
    studentCount: (c.cohort_memberships as unknown as Array<{ count: number }>)[0]?.count ?? 0,
  }));
}

export async function getCohortAnalytics(cohortId: string): Promise<CohortAnalytics> {
  const { supabase } = await requireEducator();

  const { data, error } = await supabase.rpc("get_cohort_analytics", { p_cohort_id: cohortId });

  if (error || !data) throw new Error("Gagal memuat analitik cohort.");

  return {
    studentCount: data.student_count,
    dimensions: data.dimensions,
    scenarios: (data.scenarios as Array<{ slug: string; title: string; completed_count: number }>).map((s) => ({
      slug: s.slug,
      title: s.title,
      completedCount: s.completed_count,
    })),
  };
}

/** Renames a cohort owned by the calling educator. */
export async function renameCohort(cohortId: string, input: RenameCohortInput): Promise<{ name: string }> {
  const id = cohortIdSchema.parse(cohortId);
  const parsed = renameCohortSchema.parse(input);
  const { supabase, userId } = await requireEducator();

  const { data, error } = await supabase
    .from("cohorts")
    .update({ name: parsed.name })
    .eq("id", id)
    .eq("educator_id", userId)
    .select("name")
    .single();

  if (error || !data) throw new Error("Gagal mengubah nama cohort.");

  return { name: data.name };
}

/** Deletes a cohort owned by the calling educator. Cascades to
 * cohort_memberships via the FK's on delete cascade. */
export async function deleteCohort(cohortId: string): Promise<void> {
  const id = cohortIdSchema.parse(cohortId);
  const { supabase, userId } = await requireEducator();

  const { error } = await supabase.from("cohorts").delete().eq("id", id).eq("educator_id", userId);

  if (error) throw new Error("Gagal menghapus cohort.");
}

const JOIN_CODE_UPDATE_RETRIES = 5;

/** Regenerates a cohort's join code, retrying on the rare collision like
 * createCohort does. */
export async function regenerateJoinCode(cohortId: string): Promise<{ joinCode: string }> {
  const id = cohortIdSchema.parse(cohortId);
  const { supabase, userId } = await requireEducator();

  for (let attempt = 0; attempt < JOIN_CODE_UPDATE_RETRIES; attempt++) {
    const joinCode = generateJoinCode();
    const { data, error } = await supabase
      .from("cohorts")
      .update({ join_code: joinCode })
      .eq("id", id)
      .eq("educator_id", userId)
      .select("join_code")
      .single();

    if (!error && data) {
      return { joinCode: data.join_code };
    }

    if (error?.code !== "23505") {
      throw new Error("Gagal membuat ulang kode gabung.");
    }
  }

  throw new Error("Gagal membuat ulang kode gabung setelah beberapa percobaan. Coba lagi.");
}

export interface CohortStudentDetail {
  studentId: string;
  fullName: string | null;
  email: string | null;
  dimensions: Record<string, number | null>;
  scenarios: Array<{ slug: string; title: string; completed: boolean }>;
}

/** Per-student roster + full competency/quest-completion breakdown — per
 * explicit user decision, the owning educator sees full detail (same trust
 * boundary as the roster it supersedes: they already see names/emails for
 * their own cohort's members). Aggregate-only stays the rule everywhere
 * else (getCohortAnalytics). */
export async function getCohortStudentDetail(cohortId: string): Promise<CohortStudentDetail[]> {
  const id = cohortIdSchema.parse(cohortId);
  const { supabase } = await requireEducator();

  const { data, error } = await supabase.rpc("get_cohort_student_detail", { p_cohort_id: id });

  if (error || !data) throw new Error("Gagal memuat detail siswa.");

  return (
    data as Array<{
      student_id: string;
      full_name: string | null;
      email: string | null;
      dimensions: Record<string, number | null>;
      scenarios: Array<{ slug: string; title: string; completed: boolean }>;
    }>
  ).map((r) => ({
    studentId: r.student_id,
    fullName: r.full_name,
    email: r.email,
    dimensions: r.dimensions,
    scenarios: r.scenarios,
  }));
}

/** Removes a student from a cohort owned by the calling educator. */
export async function removeCohortMember(cohortId: string, studentId: string): Promise<void> {
  const id = cohortIdSchema.parse(cohortId);
  const student = cohortIdSchema.parse(studentId);
  const { supabase } = await requireEducator();

  const { error } = await supabase
    .from("cohort_memberships")
    .delete()
    .eq("cohort_id", id)
    .eq("student_id", student);

  if (error) throw new Error("Gagal menghapus siswa dari cohort.");
}

export interface MyCohortMembership {
  cohortId: string;
  cohortName: string;
  joinedAt: string;
}

/** Read-only list of cohorts the signed-in student has joined — powers a
 * persistent "my cohorts" panel (previously the only feedback was an
 * ephemeral confirmation on /join-cohort, lost on refresh/navigation).
 * Decorative/optional info, same as getLatestRecommendation: returns an
 * empty list rather than throwing for guests or on error. */
export async function listMyCohortMemberships(): Promise<MyCohortMembership[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("cohort_memberships")
    .select("cohort_id, created_at, cohorts(name)")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return data
    .filter((m): m is typeof m & { cohorts: { name: string } } => m.cohorts !== null)
    .map((m) => ({ cohortId: m.cohort_id, cohortName: m.cohorts.name, joinedAt: m.created_at }));
}

export interface RedeemJoinCodeResult {
  cohortName: string;
  alreadyMember: boolean;
}

/** Student-facing: redeems a join code via the redeem_cohort_join_code RPC
 * (the only path that can create a cohort_memberships row — see migration
 * 0004). Requires the caller to be signed in; guests get a clear error
 * rather than a silent no-op. */
export async function redeemJoinCode(input: RedeemJoinCodeInput): Promise<RedeemJoinCodeResult> {
  const parsed = redeemJoinCodeSchema.parse(input);
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Harus masuk terlebih dahulu untuk bergabung ke cohort.");

  const { data, error } = await supabase.rpc("redeem_cohort_join_code", { p_code: parsed.code });

  if (error) throw new Error(error.message || "Kode cohort tidak valid.");
  if (!data) throw new Error("Kode cohort tidak valid.");

  return { cohortName: data.cohort_name, alreadyMember: data.already_member };
}
