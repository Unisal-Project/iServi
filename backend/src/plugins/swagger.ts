import { createRequire } from "node:module";
import { fastifySwagger } from "@fastify/swagger";
import { fastifySwaggerUi } from "@fastify/swagger-ui";
import type { FastifyInstance } from "fastify";

const { version } = createRequire(import.meta.url)("../../../package.json");

export const swaggerPlugin = async (fastify: FastifyInstance) => {
  await fastify.register(fastifySwagger, {
    openapi: {
      info: {
        title: "iServi API",
        description: "Documentação da API do iServi",
        version,
      },
      servers: [{ url: "http://localhost:3333" }],
    },
  });

  await fastify.register(fastifySwaggerUi, {
    routePrefix: "/docs",
    uiConfig: {
      docExpansion: "full",
      deepLinking: false,
    },
  });
};
