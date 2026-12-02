import { fileURLToPath } from "node:url";
import { config } from "dotenv";

if (process.env.NODE_ENV !== "test") {
  config({
    path: fileURLToPath(new URL("../../../.env", import.meta.url)),
    quiet: true,
  });
}

const getEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Environment variable ${name} is not defined.`);
  }
  return value;
};

// Opcional: só valida o formato quando definida.
const optionalRedisUrl = (name: string) => {
  const value = process.env[name];
  if (!value) return undefined;
  if (!/^rediss?:\/\/[^\s]+$/.test(value) || !URL.canParse(value)) {
    throw new Error(`Environment variable ${name} must be a redis:// URL.`);
  }
  return value;
};

// Inteiro opcional dentro de [min, max]; vazio usa o padrão.
const optionalInt = (
  name: string,
  fallback: number,
  min: number,
  max: number,
) => {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(
      `Environment variable ${name} must be an integer between ${min} and ${max}.`,
    );
  }
  return value;
};

// Valores de exemplo/dev conhecidos: aceitos fora de produção, nunca em produção.
const PLACEHOLDER_SECRETS = new Set([
  "change-me",
  "development-only-change-me",
  "replace-with-a-long-random-secret",
  "test-jwt-secret",
  "test-secret",
]);

/** Em produção o JWT_SECRET (HS256) precisa ter >= 32 bytes e não ser exemplo. */
export function checkJwtSecret(secret: string, nodeEnv = process.env.NODE_ENV) {
  if (nodeEnv !== "production") return secret;
  if (PLACEHOLDER_SECRETS.has(secret) || Buffer.byteLength(secret) < 32) {
    throw new Error(
      "JWT_SECRET fraco: use pelo menos 32 bytes aleatórios (ex.: openssl rand -base64 48).",
    );
  }
  return secret;
}

export const env = {
  PORT: Number(process.env.PORT ?? 3333),
  JWT_SECRET: checkJwtSecret(getEnv("JWT_SECRET")),
  FRONTEND_URL: getEnv("FRONTEND_URL"),
  DATABASE_URL: getEnv("DATABASE_URL"),
  VALKEY_URL: optionalRedisUrl("VALKEY_URL"),
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || undefined,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || undefined,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || undefined,
  // Impressora térmica de rede (ESP32 ou ponte local). Sem PRINTER_HOST a
  // impressão da conta fica desativada e a rota responde 503.
  PRINTER_HOST: process.env.PRINTER_HOST?.trim() || undefined,
  PRINTER_PORT: optionalInt("PRINTER_PORT", 9100, 1, 65535),
  PRINTER_TIMEOUT_MS: optionalInt("PRINTER_TIMEOUT_MS", 5000, 500, 60000),
  // 48 colunas = papel 80 mm, fonte A (Epson TM-T20); 32 para papel 58 mm.
  PRINTER_COLUMNS: optionalInt("PRINTER_COLUMNS", 48, 24, 64),
};
