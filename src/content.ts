import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// src/ -> package root
export const PKG_ROOT = join(here, "..");

export async function loadText(rel: string): Promise<string> {
  return readFile(join(PKG_ROOT, rel), "utf8");
}

// Only single-line `key: value` pairs are parsed. Continuation lines and
// multi-line YAML values are not interpreted; they are ignored by the parser.
export function parseFrontmatter(body: string): { front: Record<string, string>; content: string } {
  if (!body.startsWith("---")) return { front: {}, content: body };
  const text = body.replace(/\r\n/g, "\n");
  // A delimiter is a whole line: `---` must be followed by a newline or EOF.
  const closing = /\n---(?=\n|$)/.exec(text);
  if (!closing) return { front: {}, content: body };
  const end = closing.index;
  const raw = text.slice(3, end).trim();
  const content = text.slice(end + 4).replace(/^\n/, "");
  const front: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (m) front[m[1]] = m[2].trim();
  }
  return { front, content };
}

export const SKILL_IDS = [
  "php-standards",
  "php-static-analysis",
  "php-testing",
  "php-security",
  "php-modernize",
  "php-composer",
  "php-architecture",
  "php-debug",
  "php-design-patterns",
  "php-pattern-strategy",
  "php-pattern-adapter",
  "php-pattern-decorator",
  "php-pattern-state",
] as const;

/** Core pattern skills are attached by the router, not advertised for autoinvoke. */
export const HIDDEN_SKILL_IDS: ReadonlySet<string> = new Set([
  "php-pattern-strategy",
  "php-pattern-adapter",
  "php-pattern-decorator",
  "php-pattern-state",
]);

export const COMMAND_DEFS = [
  { file: "commands/php-review.md", name: "php-review", fallback: "Review PHP code for correctness, security, and style" },
  { file: "commands/php-analyze.md", name: "php-analyze", fallback: "Run PHP static analysis guidance (PHPStan/Psalm)" },
  { file: "commands/php-fix-style.md", name: "php-fix-style", fallback: "Fix PHP code style (dry-run first)" },
  { file: "commands/php-test.md", name: "php-test", fallback: "Run and improve PHP tests (PHPUnit/Pest)" },
  { file: "commands/php-audit.md", name: "php-audit", fallback: "Audit PHP dependencies and security" },
  { file: "commands/php-upgrade.md", name: "php-upgrade", fallback: "Plan PHP 8.1+ upgrade with Rector dry-run" },
  { file: "commands/php-design.md", name: "php-design", fallback: "Shape a PHP design with risk-based approval" },
  { file: "commands/php-architect.md", name: "php-architect", fallback: "Plan a significant PHP architecture change and wait for approval" },
  { file: "commands/php-scaffold.md", name: "php-scaffold", fallback: "Scaffold PSR-4 PHP class + test" },
  { file: "commands/php-toolkit-status.md", name: "php-toolkit-status", fallback: "Show PHP toolkit routing diagnostics" },
] as const;
