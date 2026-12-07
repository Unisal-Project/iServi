import type { FastifyInstance } from "fastify";
import { PrintController } from "./print.controller.js";
import { makePrintService } from "./print.factory.js";
import type { PrintService } from "./print.service.js";

export async function printRoutes(
  app: FastifyInstance,
  options: { service?: PrintService } = {},
) {
  const controller = new PrintController(options.service ?? makePrintService());
  app.post("/attendances/:attendanceId/print-bill", (request, reply) =>
    controller.printBill(request, reply),
  );
}
