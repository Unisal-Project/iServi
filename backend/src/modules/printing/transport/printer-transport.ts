import net from "node:net";

import { AppError } from "../../../shared/errors/app-errors.js";

export interface PrinterTarget {
  host: string;
  port: number;
  timeoutMs: number;
}

/** Entrega bytes ESC/POS à impressora (ou a quem a alimenta). */
export interface PrinterTransport {
  send(data: Buffer): Promise<void>;
}

/**
 * Envia os bytes por TCP cru (porta 9100, padrão JetDirect/RAW). O mesmo
 * protocolo atende o ESP32 (que repassa por serial à impressora) e a
 * PonteImpressora.java (que repassa por USB).
 */
export class TcpPrinterTransport implements PrinterTransport {
  constructor(private readonly target: PrinterTarget) {}

  send(data: Buffer): Promise<void> {
    const { host, port, timeoutMs } = this.target;
    return new Promise<void>((resolve, reject) => {
      const socket = net.connect({ host, port });
      let flushed = false;
      let settled = false;

      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (error) reject(error);
        else resolve();
      };

      // Cobre conexão e ociosidade. Depois que os bytes foram entregues, o
      // timeout é sucesso (o ESP pode demorar a fechar a conexão).
      socket.setTimeout(timeoutMs, () =>
        finish(
          flushed
            ? undefined
            : new AppError(
                `Impressora não respondeu em ${host}:${port} (tempo esgotado).`,
                502,
              ),
        ),
      );
      socket.once("error", (error) =>
        finish(
          new AppError(
            `Não foi possível conectar à impressora em ${host}:${port} (${error.message}).`,
            502,
          ),
        ),
      );
      socket.once("close", () => {
        if (flushed) finish();
        else
          finish(
            new AppError(
              "Conexão com a impressora encerrada antes do envio.",
              502,
            ),
          );
      });
      socket.once("connect", () => {
        socket.end(data, () => {
          flushed = true;
        });
      });
    });
  }
}
