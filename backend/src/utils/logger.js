import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logsDir = path.join(__dirname, "../../logs");

// Ensure logs directory exists
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const LOG_LEVELS = {
  DEBUG: "DEBUG",
  INFO: "INFO",
  WARN: "WARN",
  ERROR: "ERROR",
};

class Logger {
  constructor() {
    this.level = process.env.LOG_LEVEL || "INFO";
  }

  format(level, message, data = {}) {
    const timestamp = new Date().toISOString();
    return {
      timestamp,
      level,
      message,
      ...data,
      env: process.env.NODE_ENV || "development",
    };
  }

  write(level, message, data) {
    if (process.env.NODE_ENV === "production") {
      const logFile = path.join(
        logsDir,
        `${level.toLowerCase()}-${new Date().toISOString().split("T")[0]}.log`,
      );
      const logEntry = JSON.stringify(this.format(level, message, data)) + "\n";
      fs.appendFileSync(logFile, logEntry);
    }
    console.log(JSON.stringify(this.format(level, message, data)));
  }

  debug(message, data) {
    this.write(LOG_LEVELS.DEBUG, message, data);
  }

  info(message, data) {
    this.write(LOG_LEVELS.INFO, message, data);
  }

  warn(message, data) {
    this.write(LOG_LEVELS.WARN, message, data);
  }

  error(message, data) {
    this.write(LOG_LEVELS.ERROR, message, data);
  }
}

export const logger = new Logger();

export async function logActivity(client, action, entityType, entityId, details = {}) {
  const activityId = uuidv4();
  await client.query(
    "INSERT INTO activity (id, action, entity_type, entity_id, details, created_at) VALUES ($1, $2, $3, $4, $5, NOW())",
    [activityId, action, entityType, entityId, JSON.stringify(details)],
  );
  return activityId;
}
