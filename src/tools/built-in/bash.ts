import { spawn } from "node:child_process";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";

const inputSchema = z.object({
  command: z.string().describe("The shell command to execute"),
  timeout: z.number().int().positive().default(30000).describe("Timeout in milliseconds (default 30s)"),
});

type Input = z.infer<typeof inputSchema>;

export const bashTool: ToolDefinition<Input> = {
  name: "bash",
  description:
    "Execute a shell command and return its output. Commands run in the current working directory. Use timeout to control how long to wait.",
  inputSchema,
  permissionLevel: PermissionLevel.HIGH,

  describeAction(input) {
    const short = input.command.length > 60 ? input.command.slice(0, 57) + "..." : input.command;
    return `Run: ${short}`;
  },

  async execute(input, context) {
    return new Promise((resolve) => {
      const chunks: Buffer[] = [];
      const errChunks: Buffer[] = [];

      const proc = spawn("bash", ["-c", input.command], {
        cwd: context.cwd,
        env: { ...process.env },
        stdio: ["ignore", "pipe", "pipe"],
      });

      const timeout = setTimeout(() => {
        proc.kill("SIGTERM");
        setTimeout(() => {
          if (!proc.killed) proc.kill("SIGKILL");
        }, 5000);
      }, input.timeout);

      proc.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
      proc.stderr.on("data", (chunk: Buffer) => errChunks.push(chunk));

      if (context.abortSignal) {
        context.abortSignal.addEventListener("abort", () => {
          proc.kill("SIGTERM");
        });
      }

      proc.on("close", (code) => {
        clearTimeout(timeout);
        const stdout = Buffer.concat(chunks).toString("utf-8");
        const stderr = Buffer.concat(errChunks).toString("utf-8");

        let output = "";
        if (stdout) output += stdout;
        if (stderr) output += (output ? "\n" : "") + `[stderr]\n${stderr}`;
        if (!output) output = "(no output)";

        if (code !== 0) {
          output += `\n[exit code: ${code}]`;
        }

        resolve({
          output: output.slice(0, 100_000),
          isError: code !== 0,
          metadata: { exitCode: code },
        });
      });

      proc.on("error", (err) => {
        clearTimeout(timeout);
        resolve({
          output: `Error executing command: ${err.message}`,
          isError: true,
        });
      });
    });
  },
};
