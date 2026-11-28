#!/usr/bin/env node
// Cross-platform virtualenv helper for apps/api.
//   node scripts/venv.mjs setup            -> create .venv and install dependencies
//   node scripts/venv.mjs run <cmd> [args] -> run a command inside .venv
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const venv = join(root, ".venv");
const isWin = process.platform === "win32";
const binDir = join(venv, isWin ? "Scripts" : "bin");
const venvPython = join(binDir, isWin ? "python.exe" : "python");

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: false });
  if (r.error) {
    console.error(`Failed to run "${cmd}": ${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
}

function hasUv() {
  const r = spawnSync("uv", ["--version"], {
    cwd: root,
    stdio: "ignore",
    shell: false,
  });
  return !r.error && r.status === 0;
}

function setup() {
  if (hasUv()) {
    const r = spawnSync("uv", ["sync", "--frozen"], {
      cwd: root,
      stdio: "inherit",
      shell: false,
    });
    if (!r.error && r.status === 0) return;
    console.warn(
      "`uv sync` failed, falling back to `python -m venv .venv` + `pip`...",
    );
  }

  if (!existsSync(venvPython)) {
    // Windows: `python -m venv .venv`; Linux/macOS: `python3 -m venv .venv`
    run(isWin ? "python" : "python3", ["-m", "venv", ".venv"]);
  }
  run(venvPython, ["-m", "pip", "install", "--upgrade", "pip"]);
  // Install runtime + dev dependencies declared in pyproject.toml.
  const script = [
    "import tomllib, subprocess, sys",
    "d = tomllib.load(open('pyproject.toml', 'rb'))",
    "deps = d['project']['dependencies'] + d.get('dependency-groups', {}).get('dev', [])",
    "sys.exit(subprocess.call([sys.executable, '-m', 'pip', 'install', *deps]))",
  ].join("\n");
  run(venvPython, ["-c", script]);
}

const [command, ...rest] = process.argv.slice(2);
if (command === "setup") {
  setup();
} else if (command === "run" && rest.length > 0) {
  if (!existsSync(venvPython)) {
    console.error("Virtual environment not found. Run `pnpm setup` first.");
    process.exit(1);
  }
  const [cmd, ...args] = rest;
  const exe = join(binDir, isWin ? `${cmd}.exe` : cmd);
  run(existsSync(exe) ? exe : cmd, args);
} else {
  console.error("Usage: venv.mjs setup | run <command> [args...]");
  process.exit(1);
}
