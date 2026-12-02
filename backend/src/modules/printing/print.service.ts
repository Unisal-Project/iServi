import { PrismaConnector } from "../../database/prisma.js";
import { AppError } from "../../shared/errors/app-errors.js";
import { env } from "../../config/env.js";
import { buildBillTicket, type BillData } from "./bill-ticket.js";
import {
  TcpPrinterTransport,
  type PrinterTransport,
} from "./printer-transport.js";

const toCents = (value: { toString(): string } | number | null | undefined) =>
  Math.round(Number(value ?? 0) * 100);

const paymentLabels: Record<string, string> = {
  CASH: "Dinheiro",
  PIX: "Pix",
  CREDIT_CARD: "Credito",
  DEBIT_CARD: "Debito",
};

export interface PrintBillOptions {
  /** Só vale para conta aberta; conta fechada usa a taxa gravada no fechamento. */
  serviceFeeWaived?: boolean;
}

export interface PrintBillResult {
  jobId: string;
  status: "SENT";
}

interface PrintServiceOptions {
  prismaClient?: typeof PrismaConnector;
  transport?: PrinterTransport | null;
  columns?: number;
  now?: () => Date;
}

/**
 * Monta e envia a conta do cliente à impressora. Cada tentativa vira um
 * PrintJob (BILL) para auditoria: SENT quando os bytes foram entregues,
 * FAILED com o motivo quando a impressora não respondeu.
 */
export class PrintService {
  private readonly prismaClient: typeof PrismaConnector;
  private readonly transport: PrinterTransport | null;
  private readonly columns: number;
  private readonly now: () => Date;
  // Serializa os envios: o ESP32 atende uma conexão por vez e dois tickets
  // simultâneos não podem se intercalar no papel.
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: PrintServiceOptions = {}) {
    this.prismaClient = options.prismaClient ?? PrismaConnector;
    this.columns = options.columns ?? env.PRINTER_COLUMNS;
    this.now = options.now ?? (() => new Date());
    this.transport =
      options.transport !== undefined
        ? options.transport
        : env.PRINTER_HOST
          ? new TcpPrinterTransport({
              host: env.PRINTER_HOST,
              port: env.PRINTER_PORT,
              timeoutMs: env.PRINTER_TIMEOUT_MS,
            })
          : null;
  }

  isConfigured(): boolean {
    return this.transport !== null;
  }

  async printBill(
    attendanceId: bigint,
    options: PrintBillOptions = {},
  ): Promise<PrintBillResult> {
    if (!this.transport) {
      throw new AppError(
        "Impressora não configurada. Defina PRINTER_HOST no servidor.",
        503,
      );
    }
    const bill = await this.loadBill(attendanceId, options);
    const ticket = buildBillTicket(bill, this.columns);
    return this.enqueue(() => this.deliver(attendanceId, ticket));
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async deliver(
    attendanceId: bigint,
    ticket: Buffer,
  ): Promise<PrintBillResult> {
    const job = await this.prismaClient.printJob.create({
      data: { attendanceId, type: "BILL", attempts: 1 },
    });
    try {
      await this.transport!.send(ticket);
    } catch (error) {
      await this.recordJob(job.id, {
        status: "FAILED",
        lastError: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
    await this.recordJob(job.id, { status: "SENT" });
    return { jobId: job.id.toString(), status: "SENT" };
  }

  // O resultado do envio manda: falha ao gravar o histórico não pode virar
  // erro para quem já imprimiu (levaria a reimpressão em duplicidade) nem
  // esconder o motivo real da falha da impressora.
  private async recordJob(
    id: bigint,
    data: { status: "SENT" | "FAILED"; lastError?: string },
  ): Promise<void> {
    try {
      await this.prismaClient.printJob.update({
        where: { id },
        data: { ...data, processedAt: this.now() },
      });
    } catch {
      console.warn(`Falha ao registrar o resultado do PrintJob ${id}.`);
    }
  }

  private async loadBill(
    attendanceId: bigint,
    { serviceFeeWaived = false }: PrintBillOptions,
  ): Promise<BillData> {
    const attendance = await this.prismaClient.attendance.findUnique({
      where: { id: attendanceId },
      include: {
        table: { select: { number: true, name: true } },
        payments: { where: { status: "PAID" }, orderBy: { id: "asc" } },
        orders: {
          where: { status: { not: "CANCELLED" } },
          orderBy: { id: "asc" },
          include: {
            items: {
              orderBy: { id: "asc" },
              include: { product: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!attendance) throw new AppError("Atendimento não encontrado.", 404);
    if (attendance.status === "CANCELLED") {
      throw new AppError("Atendimento cancelado não tem conta.", 409);
    }

    // Itens iguais (mesmo produto e preço) de pedidos diferentes viram uma linha.
    const grouped = new Map<
      string,
      { name: string; quantity: number; unitPriceCents: number }
    >();
    for (const order of attendance.orders) {
      for (const item of order.items) {
        const unitPriceCents = toCents(item.unitPrice);
        const key = `${item.productId}:${unitPriceCents}`;
        const line = grouped.get(key);
        if (line) line.quantity += item.quantity;
        else
          grouped.set(key, {
            name: item.product.name,
            quantity: item.quantity,
            unitPriceCents,
          });
      }
    }
    const lines = [...grouped.values()];
    const subtotalCents = lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPriceCents,
      0,
    );
    if (subtotalCents <= 0) {
      throw new AppError("Não há itens na conta para imprimir.", 409);
    }

    const settings = await this.prismaClient.restaurantSettings.findUnique({
      where: { id: 1 },
    });

    const isClosed = attendance.status === "CLOSED";
    let serviceFeeCents: number;
    let serviceFeeRate: number | null;
    if (isClosed) {
      // Conta paga: vale o que foi gravado no fechamento.
      serviceFeeCents = toCents(attendance.serviceFee);
      // A taxa pode ter mudado nas configurações depois do fechamento:
      // o percentual impresso é derivado do valor realmente cobrado.
      serviceFeeRate =
        serviceFeeCents > 0
          ? Math.round((serviceFeeCents * 10_000) / subtotalCents) / 100
          : null;
    } else if (serviceFeeWaived || !settings) {
      serviceFeeCents = 0;
      serviceFeeRate = null;
    } else {
      // Mesma regra do fechamento (prisma-payment.repository): pontos-base.
      const basisPoints = Math.round(Number(settings.serviceFeeRate) * 100);
      serviceFeeCents = Math.round((subtotalCents * basisPoints) / 10_000);
      serviceFeeRate = Number(settings.serviceFeeRate);
      if (serviceFeeCents === 0) serviceFeeRate = null;
    }

    const table = attendance.table;
    return {
      restaurantName: settings?.name ?? "iServi",
      address: settings?.address,
      contact: settings?.contact,
      tableLabel: table.name
        ? `Mesa ${table.number} (${table.name})`
        : `Mesa ${table.number}`,
      attendanceId: attendance.id.toString(),
      openedAt: attendance.openedAt,
      printedAt: this.now(),
      timezone: settings?.timezone ?? "America/Sao_Paulo",
      lines,
      subtotalCents,
      serviceFeeCents,
      serviceFeeRate,
      isPreview: !isClosed,
      totalCents: subtotalCents + serviceFeeCents,
      payments: isClosed
        ? attendance.payments.map((payment) => ({
            label: payment.method
              ? (paymentLabels[payment.method] ?? payment.method)
              : "Pagamento",
            amountCents: toCents(payment.amount),
          }))
        : [],
    };
  }
}
