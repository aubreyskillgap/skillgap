import { z } from "zod";

export const disputeSchema = z.object({
  id: z.string(),
  contestId: z.string(),
  category: z.string(),
  date: z.string(),
  participants: z.string(),
  referee: z.string(),
  stake: z.number(),
  status: z.enum(["Ongoing", "Resolved"]),
  settled: z.boolean(),
  winnerId: z.string().nullish(),
  winnerTeamId: z.string().nullish(),
  contest: z.object({
    id: z.string(),
    description: z.string().nullish(),
    isGroup: z.boolean().nullish(),
    isTeamBased: z.boolean().nullish(),
    category: z.object({
      name: z.string(),
    }).nullish(),
    winnerId: z.string().nullish(),
    winnerTeamId: z.string().nullish(),
    winner: z.object({
      id: z.string(),
      username: z.string(),
      image: z.string().nullish(),
      firstname: z.string(),
      lastname: z.string(),
    }).nullish(),
    winnerTeam: z.object({
      id: z.string(),
      teamName: z.string(),
    }).nullish(),
    participants: z.array(z.object({
      id: z.string(),
      userId: z.string(),
      status: z.string(),
      user: z.object({
        id: z.string(),
        username: z.string(),
        image: z.string().nullish(),
        firstname: z.string(),
        lastname: z.string(),
      }),
    })).nullish(),
    teams: z.array(z.object({
      id: z.string(),
      teamName: z.string(),
      captainId: z.string().nullish(),
      captain: z.object({
        id: z.string(),
        username: z.string(),
        image: z.string().nullish(),
        firstname: z.string(),
        lastname: z.string(),
      }).nullish(),
      participants: z.array(z.object({
        id: z.string(),
        userId: z.string(),
        user: z.object({
           id: z.string(),
           username: z.string(),
           image: z.string().nullish(),
           firstname: z.string(),
           lastname: z.string(),
        })
      })).nullish(),
    })).nullish(),
  }).nullish(),
  host: z.object({
    id: z.string(),
    firstname: z.string(),
    lastname: z.string(),
    username: z.string(),
    image: z.string().nullish(),
  }).nullish(),
  opponent: z.object({
    id: z.string(),
    firstname: z.string(),
    lastname: z.string(),
    username: z.string(),
    image: z.string().nullish(),
  }).nullish(),
  contestParticipants: z.array(z.object({
    id: z.string(),
    userId: z.string(),
    status: z.string(),
    user: z.object({
      id: z.string(),
      username: z.string(),
      image: z.string().nullish(),
      firstname: z.string(),
      lastname: z.string(),
    }),
  })).nullish(),
});
