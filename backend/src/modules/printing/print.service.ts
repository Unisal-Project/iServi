import type {
  PrintRepository,
  PrintJobOutcome,
} from "./repositories/print.repository.js";
import { AppError } from "../../shared/errors/app-errors.js";

import {
  buildBillTicket,
  formatDateTime,
  type BillData,
} from "./tickets/bill-ticket.js";
import { buildKitchenTicket } from "./tickets/kitchen-ticket.js";
import type { PrinterTransport } from "./transport/printer-transport.js";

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

/**
 * Envia comandas e contas à impressora. Cada tentativa usa um PrintJob
 * para auditoria: SENT quando os bytes foram entregues,
 * FAILED com o motivo quando a impressora não respondeu.
 */
export class PrintService {
  // Serializa os envios: o ESP32 atende uma conexão por vez e dois tickets
  // simultâneos não podem se intercalar no papel.
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly repository: PrintRepository,
    private readonly transport: PrinterTransport | null,
    private readonly columns: number,
    private readonly now = () => new Date(),
  ) {}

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
    return this.enqueue(async () => {
      const jobId = await this.repository.createBillJob(attendanceId);
      return this.deliver(jobId, () => ticket);
    });
  }

  async printOrder(orderId: bigint): Promise<void> {
    if (!this.transport) return;

    await this.enqueue(async () => {
      const jobId = await this.repository.claimPendingOrderJob(orderId);
      if (jobId === null) return;
      await this.deliver(jobId, () => this.loadKitchenTicket(orderId));
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async deliver(
    jobId: bigint,
    buildTicket: () => Buffer | Promise<Buffer>,
  ): Promise<PrintBillResult> {
    try {
      await this.transport!.send(await buildTicket());
    } catch (error) {
      await this.recordJob(jobId, {
        status: "FAILED",
        lastError: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
    await this.recordJob(jobId, { status: "SENT" });
    return { jobId: jobId.toString(), status: "SENT" };
  }

  // O resultado do envio manda: falha ao gravar o histórico não pode virar
  // erro para quem já imprimiu (levaria a reimpressão em duplicidade) nem
  // esconder o motivo real da falha da impressora.
  private async recordJob(id: bigint, data: PrintJobOutcome): Promise<void> {
    try {
      await this.repository.recordJob(id, data, this.now());
    } catch {
      console.warn(`Falha ao registrar o resultado do PrintJob ${id}.`);
    }
  }

  private async loadKitchenTicket(orderId: bigint): Promise<Buffer> {
    const order = await this.repository.findOrder(orderId);
    if (order.status === "CANCELLED") {
      throw new AppError("Pedido cancelado antes da impressão.", 409);
    }

    const { table } = order.attendance;
    const tableNumber = String(table.number).padStart(2, "0");
    const settings = await this.repository.findSettings();
    return buildKitchenTicket({
      orderId: order.id.toString(),
      orderLabel: order.dailyNumber,
      tableLabel: table.name ? `${tableNumber} (${table.name})` : tableNumber,
      observation: order.notes,
      printedAt: formatDateTime(
        order.createdAt,
        settings?.timezone ?? "America/Sao_Paulo",
      ),
      items: order.items.map((item) => ({
        name: item.product.name,
        category: item.product.category?.name,
        quantity: item.quantity,
        notes: item.notes,
      })),
    });
  }

  private async loadBill(
    attendanceId: bigint,
    { serviceFeeWaived = false }: PrintBillOptions,
  ): Promise<BillData> {
    const attendance = await this.repository.findAttendance(attendanceId);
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

    const settings = await this.repository.findSettings();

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
      restaurantName: settings?.name ?? null,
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
