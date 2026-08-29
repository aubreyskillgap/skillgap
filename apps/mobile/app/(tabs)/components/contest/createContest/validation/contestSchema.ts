import { z } from "zod";
import { ContestEnvironment, ChallengeType } from "../types";

export const createContestSchema = (minStake: number, maxBalance: number) =>
  z
    .object({
      environment: z.enum(["online", "offline"] as const),
      categoryId: z.string().min(1, "Please select a category"),
      challengeType: z.enum(["1v1", "multi", "team"] as const),
      listInArena: z.boolean(),
      stake: z
        .number()
        .min(minStake, `Stake must be at least ₦${minStake.toLocaleString()}`)
        .max(maxBalance, `Insufficient balance. Available: ₦${maxBalance.toLocaleString()}`),
      description: z.string().trim().max(1000, "Description too long").default(""),
      hashtags: z.array(z.string()).default([]),
      opponentTag: z.string().trim().default(""),
      opponentId: z.string().default(""),
      opponentIds: z.array(z.string()).default([]),
      opponentUsernames: z.array(z.string()).default([]),
      teams: z
        .array(
          z.object({
            name: z.string().trim().default(""),
            captainId: z.string().optional(),
            memberIds: z.array(z.string()),
            memberUsernames: z.array(z.string()),
          })
        )
        .default([
          { name: "Team A", memberIds: [], memberUsernames: [] },
          { name: "Team B", memberIds: [], memberUsernames: [] },
        ]),
      refereeTag: z.string().trim().default(""),


      refereeEmail: z.string().trim().email("Invalid email").optional().or(z.literal("")),
    })
    .superRefine((data, ctx) => {
      // 1v1 mode (Invite) requires opponent
      if (data.challengeType === "1v1" && !data.listInArena && !data.opponentId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please select an opponent for direct challenge",
          path: ["opponentTag"],
        });
      }

      // Team mode validation
      if (data.challengeType === "team") {
        if (!data.teams || data.teams.length !== 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Team contests require 2 teams",
            path: ["teams"],
          });
          return;
        }

        const teamA = data.teams[0];
        const teamB = data.teams[1];

        if (teamA.memberIds.length < 2 || teamB.memberIds.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Each team must have at least 2 members",
            path: ["teams"],
          });
        }

        if (teamA.memberIds.length !== teamB.memberIds.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Teams must have equal number of members",
            path: ["teams"],
          });
        }
      }

      // Multi mode (Invite) - optional: require at least one invite if not Arena
      // For now, keep flexible - users can create and wait for Arena joiners
    });

export type CreateContestSchema = z.infer<ReturnType<typeof createContestSchema>>;

// Challenge Type + Discovery to API flags translation
export const translateToApiFlags = (
  challengeType: ChallengeType,
  listInArena: boolean,
  environment: ContestEnvironment
) => ({
  isOpen: listInArena,
  isGroup: challengeType !== "1v1",
  isTeamBased: challengeType === "team",
  isOnline: environment === "online",
});
