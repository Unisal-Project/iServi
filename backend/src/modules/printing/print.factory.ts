import { env } from "../../config/env.js";
import { PrismaPrintRepository } from "./repositories/prisma-print.repository.js";
import { PrintService } from "./print.service.js";
import { TcpPrinterTransport } from "./transport/printer-transport.js";

export function makePrintService(): PrintService {
  const transport = env.PRINTER_HOST
    ? new TcpPrinterTransport({
        host: env.PRINTER_HOST,
        port: env.PRINTER_PORT,
        timeoutMs: env.PRINTER_TIMEOUT_MS,
      })
    : null;
  return new PrintService(
    new PrismaPrintRepository(),
    transport,
    env.PRINTER_COLUMNS,
  );
}
