import type { FastifyReply, FastifyRequest } from "fastify";
import {
  printBillBodySchema,
  printBillParamsSchema,
} from "./dto/print-bill.dto.js";
import type { PrintService } from "./print.service.js";

export class PrintController {
  constructor(private readonly service: PrintService) {}

  async printBill(request: FastifyRequest, reply: FastifyReply) {
    const { attendanceId } = printBillParamsSchema.parse(request.params);
    const options = printBillBodySchema.parse(request.body);
    reply.header("Cache-Control", "no-store");
    return this.service.printBill(attendanceId, options);
  }
}
