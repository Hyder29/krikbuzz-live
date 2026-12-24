import { spawn } from "node:child_process";
import open from "open";

const next = spawn(
  process.execPath,
  ["./node_modules/next/dist/bin/next", "dev"],
  { stdio: ["inherit", "pipe", "inherit"] }
);

let browserOpened = false;

next.stdout.on("data", async (data) => {
  const output = data.toString();
  process.stdout.write(output);

  const match = output.match(/Local:\s+(https?:\/\/[^\s]+)/);

  if (match && !browserOpened) {
    browserOpened = true;
    await open(match[1]);
  }
});

next.on("exit", (code) => {
  process.exitCode = code ?? 0;
});