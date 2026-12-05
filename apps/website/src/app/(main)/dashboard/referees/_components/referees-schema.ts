import { z } from "zod";

export const refereeSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  totalGames: z.number(),
  dateJoined: z.string(),
  status: z.enum(["Pending", "Registered"]),
});
