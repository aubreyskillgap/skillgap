import z from "zod";

export const transactionSchema = z.object({
  id: z.string(),
  amount: z.number(),
  type: z.string(),
  status: z.string(),
  timestamp: z.string(),
  metadata: z.any().optional(),
  senderId: z.string().nullable().optional(),
  receiverId: z.string().nullable().optional(),
  sender: z.object({
    id: z.string(),
    username: z.string().nullable(),
    firstname: z.string().nullable(),
    lastname: z.string().nullable(),
  }).nullable().optional(),
  receiver: z.object({
    id: z.string(),
    username: z.string().nullable(),
    firstname: z.string().nullable(),
    lastname: z.string().nullable(),
  }).nullable().optional(),
});

export const playerSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  totalGames: z.number(),
  totalDispute: z.number(),
  dateJoined: z.string(),
  country: z.string(),
  avatar: z.string().nullable().optional(),
  totalEarnings: z.string(),
  winnings: z.number(),
  losses: z.number(),
  status: z.enum(["active", "blocked", "with_dispute"]),
  statusReason: z.string().optional().nullable(),
  transactions: z.array(transactionSchema).optional(),
});
