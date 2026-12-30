import "dotenv/config";

function required(name, value) {
  if (value === undefined || value === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV || "development";
const jwtSecret = required("JWT_SECRET", process.env.JWT_SECRET);

export function parseTrustProxy(value) {
  if (value === undefined || value === "") return false;
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

export const config = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  port: Number(process.env.PORT) || 4000,

  db: {
    host: process.env.PGHOST || "localhost",
    port: Number(process.env.PGPORT) || 5432,
    database: required("PGDATABASE", process.env.PGDATABASE),
    user: required("PGUSER", process.env.PGUSER),
    password: process.env.PGPASSWORD || "",
    maxPoolSize: Number(process.env.PG_POOL_MAX) || 10,
  },

  jwt: {
    secret: jwtSecret,
    refreshSecret: process.env.JWT_REFRESH_SECRET || `${jwtSecret}:refresh`,
    expiresIn: process.env.JWT_EXPIRES_IN || "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d",
  },

  clientOrigins: (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),

  rateLimit: {
    authWindowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    authMax: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
    messageSendWindowMs:
      Number(process.env.MESSAGE_SEND_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
    messageSendMax: Number(process.env.MESSAGE_SEND_RATE_LIMIT_MAX) || 30,
    messageEditWindowMs:
      Number(process.env.MESSAGE_EDIT_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
    messageEditMax: Number(process.env.MESSAGE_EDIT_RATE_LIMIT_MAX) || 20,
  },

  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || "",
    privateKey: process.env.VAPID_PRIVATE_KEY || "",
    subject: process.env.VAPID_SUBJECT || "",
  },
};

export default config;
