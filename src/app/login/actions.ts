"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const signInSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

export async function signIn(formData: FormData) {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    redirect(`/login?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error || !data.user) {
    redirect(`/login?error=${encodeURIComponent("Email atau password salah.")}`);
  }

  // Resolved here rather than left to middleware: a Server Action redirect
  // to "/" can be served from the client-side router cache (the page as it
  // looked before login) without re-invoking middleware, so relying on
  // middleware alone to bounce an educator to /educator after login is
  // unreliable. Redirecting to the correct destination directly sidesteps
  // that cache entirely, since /educator was never cached pre-login.
  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", data.user.id).maybeSingle();

  redirect(profile?.role === "educator" ? "/educator" : "/");
}
