import type { FastifyInstance } from "fastify";

import { PrintService } from "./print.service.js";
import { printBillBodySchema, printBillParamsSchema } from "./print.dto.js";

export async function printRoutes(
  app: FastifyInstance,
  options: { service?: PrintService } = {},
) {
  const service = options.service ?? new PrintService();

  // Imprime a conta do cliente (consumo + totais) na impressora de rede.
  // A comanda da cozinha segue pelo fluxo existente (frontend → ponte local).
  app.post("/attendances/:attendanceId/print-bill", async (request, reply) => {
    const { attendanceId } = printBillParamsSchema.parse(request.params);
    const { serviceFeeWaived } = printBillBodySchema.parse(request.body);

    reply.header("Cache-Control", "no-store");
    return service.printBill(attendanceId, { serviceFeeWaived });
  });
}
