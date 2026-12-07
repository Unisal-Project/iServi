import type { FastifyInstance } from "fastify";

import { adminOrderRoutes } from "./admin-order.controller.js";
import {
  createOrderController,
  findOrdersByAttendanceIdController,
} from "./order.controller.js";

export async function orderRoutes(
  app: FastifyInstance,
  options: { onOrderCreated?: (orderId: bigint) => void } = {},
) {
  app.get(
    "/attendances/:attendanceId/orders",
    findOrdersByAttendanceIdController,
  );

  app.post("/orders", (request, reply) =>
    createOrderController(request, reply, options.onOrderCreated),
  );

  await adminOrderRoutes(app, options);
}
