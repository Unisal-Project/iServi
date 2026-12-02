import { z } from "zod";

export const printBillParamsSchema = z.object({
  attendanceId: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform((value) => BigInt(value)),
});

export const printBillBodySchema = z
  .object({ serviceFeeWaived: z.boolean().default(false) })
  .default({ serviceFeeWaived: false });
