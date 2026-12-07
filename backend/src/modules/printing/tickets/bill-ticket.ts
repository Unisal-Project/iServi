import { displayRestaurantName } from "../../../shared/utils/restaurant-name.js";
import { EscPosBuilder } from "./escpos.js";

export interface BillLine {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface BillPayment {
  label: string;
  amountCents: number;
}

export interface BillData {
  restaurantName: string | null;
  address?: string | null;
  contact?: string | null;
  tableLabel: string;
  attendanceId: string;
  openedAt: Date;
  printedAt: Date;
  timezone: string;
  lines: BillLine[];
  subtotalCents: number;
  /** Taxa de serviço em centavos; 0 quando dispensada. */
  serviceFeeCents: number;
  /** Percentual da taxa (ex.: 10); null quando a taxa foi dispensada. */
  serviceFeeRate: number | null;
  /** true enquanto a conta está aberta: a taxa ainda pode ser dispensada. */
  isPreview: boolean;
  totalCents: number;
  payments: BillPayment[];
}

/** 12345 → "123,45"; 123456 → "1.234,56". */
export function formatMoney(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const centavos = (abs % 100).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${reais},${centavos}`;
}

export function formatDateTime(date: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: timezone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(date)
      .replace(",", "");
  } catch {
    // Fuso inválido nas configurações: usa UTC em vez de impedir a impressão.
    return formatDateTime(date, "UTC");
  }
}

/** Ticket do cliente: consumo, totais e (se já paga) formas de pagamento. */
export function buildBillTicket(data: BillData, columns: number): Buffer {
  const ticket = new EscPosBuilder(columns).init();

  ticket.align("center").size("double");
  // Fonte dupla: metade das colunas por linha.
  ticket.wrapped(
    displayRestaurantName(data.restaurantName),
    0,
    Math.floor(columns / 2),
  );
  ticket.size("normal");
  if (data.address) ticket.wrapped(data.address);
  if (data.contact) ticket.wrapped(data.contact);
  ticket.align("left").separator("=");

  ticket.bold(true).line(`CONTA - ${data.tableLabel}`).bold(false);
  ticket.line(`Atendimento #${data.attendanceId}`);
  ticket.line(`Abertura: ${formatDateTime(data.openedAt, data.timezone)}`);
  ticket.line(`Impressao: ${formatDateTime(data.printedAt, data.timezone)}`);
  ticket.separator();

  for (const item of data.lines) {
    const total = item.quantity * item.unitPriceCents;
    ticket.columnsLine(`${item.quantity}x ${item.name}`, formatMoney(total));
    if (item.quantity > 1) {
      ticket.line(
        `   ${item.quantity} x ${formatMoney(item.unitPriceCents)} cada`,
      );
    }
  }
  ticket.separator();

  ticket.columnsLine("Subtotal", `R$ ${formatMoney(data.subtotalCents)}`);
  if (data.serviceFeeRate !== null) {
    ticket.columnsLine(
      `Taxa de servico (${data.serviceFeeRate}%)`,
      `R$ ${formatMoney(data.serviceFeeCents)}`,
    );
  }
  ticket.bold(true).size("tall");
  ticket.columnsLine("TOTAL", `R$ ${formatMoney(data.totalCents)}`);
  ticket.size("normal").bold(false);

  if (data.payments.length > 0) {
    ticket.separator();
    ticket.line("Pagamento:");
    for (const payment of data.payments) {
      ticket.columnsLine(
        payment.label,
        `R$ ${formatMoney(payment.amountCents)}`,
        2,
      );
    }
  }

  ticket.separator();
  ticket.align("center");
  if (data.isPreview && data.serviceFeeRate !== null) {
    ticket.wrapped("Taxa de servico opcional, sujeita a confirmacao.");
  }
  ticket.line("Obrigado pela visita!");
  ticket.line("Documento sem valor fiscal");

  return ticket.feed(5).cut().build();
}
