import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

const LOG_DIR = path.join(os.homedir(), ".dev-agent", "logs");
const LOG_FILE = path.join(LOG_DIR, `dev-agent-${process.pid}.log`);

let logStream: fs.WriteStream | null = null;
let enabled = false;

function ensureLogDir(): void {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function getStream(): fs.WriteStream {
  if (!logStream) {
    ensureLogDir();
    logStream = fs.createWriteStream(LOG_FILE, { flags: "a" });
  }
  return logStream;
}

function formatMessage(level: string, component: string, message: string, data?: unknown): string {
  const timestamp = new Date().toISOString();
  const base = `[${timestamp}] [${level}] [${component}] ${message}`;
  if (data !== undefined) {
    return `${base} ${JSON.stringify(data)}\n`;
  }
  return `${base}\n`;
}

export const logger = {
  enable(): void {
    enabled = true;
  },

  disable(): void {
    enabled = false;
  },

  debug(component: string, message: string, data?: unknown): void {
    if (!enabled) return;
    getStream().write(formatMessage("DEBUG", component, message, data));
  },

  info(component: string, message: string, data?: unknown): void {
    if (!enabled) return;
    getStream().write(formatMessage("INFO", component, message, data));
  },

  warn(component: string, message: string, data?: unknown): void {
    if (!enabled) return;
    getStream().write(formatMessage("WARN", component, message, data));
  },

  error(component: string, message: string, data?: unknown): void {
    if (!enabled) return;
    getStream().write(formatMessage("ERROR", component, message, data));
  },

  close(): void {
    if (logStream) {
      logStream.end();
      logStream = null;
    }
  },
};
