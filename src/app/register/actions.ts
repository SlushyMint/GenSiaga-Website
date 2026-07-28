"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Nama wajib diisi.").max(100),
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(8, "Password minimal 8 karakter."),
  role: z.enum(["student", "educator"]).default("student"),
});

export async function signUp(formData: FormData) {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    redirect(`/register?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  }

  const { fullName, email, password, role } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Read once by the handle_new_user trigger (migration 0004) into
      // public.profiles.role — never trusted directly as an authorization
      // source afterward, since this metadata stays client-writable.
      data: { full_name: fullName, role },
    },
  });

  if (error) {
    redirect(`/register?error=${encodeURIComponent(error.message)}`);
  }

  // If email confirmation is required by the project's auth settings, signUp()
  // succeeds but returns no session — the user must confirm via email first.
  if (!data.session || !data.user) {
    redirect("/register/check-email");
  }

  // Resolved directly here (same reasoning as login/actions.ts) rather than
  // left to middleware, since a Server Action redirect to "/" can be served
  // from the client-side router cache without re-invoking middleware.
  redirect(role === "educator" ? "/educator" : "/");
}
