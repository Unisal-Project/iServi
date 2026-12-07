type Amount = { toString(): string };
type PrintTable = { number: number; name: string | null };

interface BillAttendance {
  id: bigint;
  status: string;
  openedAt: Date;
  serviceFee: Amount;
  table: PrintTable;
  payments: { method: string | null; amount: Amount }[];
  orders: {
    items: {
      productId: bigint;
      quantity: number;
      unitPrice: Amount;
      product: { name: string };
    }[];
  }[];
}

interface KitchenOrder {
  id: bigint;
  dailyNumber: number;
  status: string;
  createdAt: Date;
  notes: string | null;
  attendance: { table: PrintTable };
  items: {
    quantity: number;
    notes: string | null;
    product: { name: string; category: { name: string } | null };
  }[];
}

interface PrintSettings {
  name: string | null;
  address: string | null;
  contact: string | null;
  timezone: string;
  serviceFeeRate: Amount;
}

export type PrintJobOutcome =
  { status: "SENT" } | { status: "FAILED"; lastError: string };

export interface PrintRepository {
  findAttendance(attendanceId: bigint): Promise<BillAttendance | null>;
  findOrder(orderId: bigint): Promise<KitchenOrder>;
  findSettings(): Promise<PrintSettings | null>;
  createBillJob(attendanceId: bigint): Promise<bigint>;
  claimPendingOrderJob(orderId: bigint): Promise<bigint | null>;
  recordJob(
    id: bigint,
    outcome: PrintJobOutcome,
    processedAt: Date,
  ): Promise<void>;
}
