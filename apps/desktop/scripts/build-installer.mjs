import { spawnSync } from "node:child_process";

// electron-builder expands ${POS_UPDATE_URL} from the build environment.
// Keep local builds working by default; CI/release builds can override it.
process.env.POS_UPDATE_URL ||= "http://localhost:4000/updates";

const args = process.argv.slice(2);
const command = process.platform === "win32" ? "electron-builder.cmd" : "electron-builder";
const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" });

if (result.error) throw result.error;
process.exit(result.status ?? 1);
