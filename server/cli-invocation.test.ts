import { describe, expect, it } from "vitest";

import { cliCommand, cliPrefix, pairCommand } from "./cli-invocation.ts";

describe("cliPrefix", () => {
  it("prints commands the way the CLI was started", () => {
    expect(cliPrefix({}, "/home/me/.npm/_npx/1a2b/node_modules/bigmanbot/dist-server/openmausbot.js")).toBe("npx bigmanbot");
    expect(cliPrefix({ npm_command: "exec" }, "/repo/node_modules/vitest/vitest.mjs"), "another tool run by npx").toBe("bigmanbot");
    expect(cliPrefix({ npm_lifecycle_event: "omb" }, "/repo/server/openmausbot.ts")).toBe("pnpm omb");
    expect(cliPrefix({ OMB_CLI_PREFIX: "docker compose exec omb openmausbot" }, "/app/dist-server/openmausbot.js")).toBe("docker compose exec omb openmausbot");
    expect(cliPrefix({}, "/usr/lib/node_modules/bigmanbot/dist-server/openmausbot.js")).toBe("bigmanbot");
    expect(cliCommand("pair", {}, "C:\\Users\\me\\AppData\\Local\\npm-cache\\_npx\\9\\node_modules\\bigmanbot\\x.js")).toBe("npx bigmanbot pair");
    expect(pairCommand({}, "/usr/lib/node_modules/bigmanbot/dist-server/openmausbot.js")).toBe("bigmanbot pair");
    expect(pairCommand({ OMB_CLI_PREFIX: "docker compose exec omb openmausbot" })).toBe("cd /opt/openmausbot && sudo docker compose exec omb openmausbot pair");
  });
});
