import { z } from "zod";

const RESPONSE_TIME_MS_MAX = 24 * 60 * 60 * 1000;

export const submitPhishingNetAttemptSchema = z.object({
  clientToken: z.string().uuid(),
  scenarioId: z.string().uuid(),
  selectedIndicatorIds: z.array(z.string()).max(50),
  trapTriggered: z.boolean(),
  responseTimeMs: z.number().int().min(0).max(RESPONSE_TIME_MS_MAX),
  hintsUsed: z.number().int().min(0).max(100),
  confidenceLevel: z.number().int().min(1).max(5).optional(),
});

export type SubmitPhishingNetAttemptInput = z.infer<typeof submitPhishingNetAttemptSchema>;

export const submitPasswordMixAttemptSchema = z.object({
  clientToken: z.string().uuid(),
  scenarioId: z.string().uuid(),
  roundPasswords: z.array(z.string().max(200)).max(20),
  responseTimeMs: z.number().int().min(0).max(RESPONSE_TIME_MS_MAX),
});

export type SubmitPasswordMixAttemptInput = z.infer<typeof submitPasswordMixAttemptSchema>;

export const submitTwoFAAttemptSchema = z.object({
  clientToken: z.string().uuid(),
  scenarioId: z.string().uuid(),
  rounds: z
    .array(
      z.object({
        challengeId: z.number().int(),
        matched: z.boolean(),
        remainingSeconds: z.number().min(0).max(3600),
        // share_request rounds only — see TwoFARoundResult in scoring/types.
        shared: z.boolean().optional(),
      })
    )
    .max(20),
  overallRemainingSeconds: z.number().min(0).max(3600),
});

export type SubmitTwoFAAttemptInput = z.infer<typeof submitTwoFAAttemptSchema>;

export const submitSocEngAttemptSchema = z.object({
  clientToken: z.string().uuid(),
  scenarioId: z.string().uuid(),
  choiceSequence: z
    .array(
      z.object({
        atNode: z.string().max(100),
        chosenOptionIndex: z.number().int().min(0).max(20),
      })
    )
    .max(20),
  remainingSeconds: z.number().min(0).max(3600),
});

export type SubmitSocEngAttemptInput = z.infer<typeof submitSocEngAttemptSchema>;
