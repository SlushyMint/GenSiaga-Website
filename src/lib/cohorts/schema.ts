import { z } from "zod";

export const cohortIdSchema = z.string().uuid();

export const createCohortSchema = z.object({
  name: z.string().trim().min(1, "Nama cohort wajib diisi.").max(100),
});

export type CreateCohortInput = z.infer<typeof createCohortSchema>;

export const renameCohortSchema = createCohortSchema;

export type RenameCohortInput = z.infer<typeof renameCohortSchema>;

export const redeemJoinCodeSchema = z.object({
  code: z.string().trim().min(1, "Kode cohort wajib diisi.").max(20),
});

export type RedeemJoinCodeInput = z.infer<typeof redeemJoinCodeSchema>;
