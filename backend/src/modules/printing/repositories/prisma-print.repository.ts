import { PrismaConnector } from "../../../database/prisma.js";
import type { PrintRepository, PrintJobOutcome } from "./print.repository.js";

export class PrismaPrintRepository implements PrintRepository {
  constructor(private readonly prismaClient = PrismaConnector) {}

  async createBillJob(attendanceId: bigint) {
    const job = await this.prismaClient.printJob.create({
      data: { attendanceId, type: "BILL", attempts: 1 },
      select: { id: true },
    });
    return job.id;
  }

  async claimPendingOrderJob(orderId: bigint) {
    const pending = {
      orderId,
      type: "ORDER",
      status: "PENDING",
      attempts: 0,
    } as const;
    const job = await this.prismaClient.printJob.findFirst({
      where: pending,
      select: { id: true },
      orderBy: { id: "asc" },
    });
    if (!job) return null;

    // A atualização condicional impede que outro processo envie a mesma comanda.
    const claim = await this.prismaClient.printJob.updateMany({
      where: { id: job.id, ...pending },
      data: { attempts: 1 },
    });
    return claim.count ? job.id : null;
  }

  async recordJob(id: bigint, outcome: PrintJobOutcome, processedAt: Date) {
    await this.prismaClient.printJob.update({
      where: { id },
      data: { ...outcome, processedAt },
    });
  }

  findOrder(orderId: bigint) {
    return this.prismaClient.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        attendance: {
          select: { table: { select: { number: true, name: true } } },
        },
        items: {
          orderBy: { id: "asc" },
          include: {
            product: {
              select: { name: true, category: { select: { name: true } } },
            },
          },
        },
      },
    });
  }

  findAttendance(attendanceId: bigint) {
    return this.prismaClient.attendance.findUnique({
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
  }

  findSettings() {
    return this.prismaClient.restaurantSettings.findUnique({
      where: { id: 1 },
      select: {
        timezone: true,
        serviceFeeRate: true,
        name: true,
        address: true,
        contact: true,
      },
    });
  }
}
