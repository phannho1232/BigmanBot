import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { freePortBlock } from "../../server/testing/ports.ts";

it.runIf(process.platform === "win32")("stops only the listener launched by this installation", async () => {
  const root = mkdtempSync(join(tmpdir(), "bigman test "));
  const port = String(await freePortBlock([0]));
  const opts = { cwd: root, windowsHide: true, env: { ...process.env, OMB_DATA_DIR: root, TEST_PORT: port } };
  const launcher = join(root, "scripts", "windows-local.ps1");
  const cli = join(root, "dist-server", "openmausbot.js");
  const listener = join(root, "dist-server", "index.js");
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "dist-server"));
  copyFileSync(new URL("../windows-local.ps1", import.meta.url), launcher);
  writeFileSync(cli, `
    require("node:child_process").spawn(process.execPath, [require("node:path").join(__dirname, "index.js")],
      { windowsHide: true, stdio: ["ignore", "inherit", "inherit", "ipc"] });
  `);
  writeFileSync(listener, `
    const server = require("node:net").createServer();
    process.once("disconnect", () => process.exit(0));
    server.listen(Number(process.env.TEST_PORT), "127.0.0.1", () => console.log("ready"));
    setTimeout(() => process.exit(2), 30000).unref();
  `);
  const stop = (script: string) => execFileSync("powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "stop", "-Port", port],
    { ...opts, encoding: "utf8", timeout: 15000, stdio: "pipe" });
  const child = spawn(process.execPath, [cli, "serve", "--port", port, "--no-pair", "--local"], opts);
  const exited = once(child, "exit");
  try {
    expect(String((await Promise.race([once(child.stdout, "data"), exited]))[0])).toContain("ready");
    const other = join(root, "other", "scripts");
    mkdirSync(other, { recursive: true });
    const foreign = join(other, "windows-local.ps1");
    copyFileSync(launcher, foreign);
    expect(() => stop(foreign)).toThrow(/Cannot verify/);
    expect(child.exitCode).toBeNull();
    expect(stop(launcher)).toContain("Bigman Bot stopped");
    expect((await exited)[0]).toBe(0);
  } finally {
    if (child.exitCode === null) child.kill();
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}, 45_000);
