import { describe, expect, it } from "vitest";
import { PHP_TRIGGER, isDestructiveShell, isShellTool } from "../src/hooks/php-context.js";

const SHELL = "bash";

describe("PHP_TRIGGER", () => {
  it("matches PHP ecosystem mentions", () => {
    expect(PHP_TRIGGER.test("add a phpunit data provider")).toBe(true);
    expect(PHP_TRIGGER.test("run composer audit")).toBe(true);
  });

  it("does not match unrelated topics", () => {
    expect(PHP_TRIGGER.test("fix the CSS layout")).toBe(false);
  });
});

describe("isShellTool", () => {
  it("accepts shell-like tool names only", () => {
    expect(isShellTool("bash")).toBe(true);
    expect(isShellTool("BASH")).toBe(true);
    expect(isShellTool("my/shell")).toBe(true);
    expect(isShellTool("read")).toBe(false);
    expect(isShellTool("php_lint")).toBe(false);
  });
});

describe("isDestructiveShell", () => {
  it("flags destructive composer and tool invocations", () => {
    expect(isDestructiveShell({ command: "composer update" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "vendor/bin/rector process src" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "php-cs-fixer fix src" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "vendor/bin/php-cs-fixer fix src" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell("phpcbf src/", SHELL)).not.toBeNull();
  });

  it("allows dry-run forms, including quoted options", () => {
    expect(isDestructiveShell({ command: "vendor/bin/rector process src --dry-run" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: "php-cs-fixer fix src --dry-run --diff" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: "rector process '--dry-run'" }, SHELL)).toBeNull();
  });

  it("does not flag benign mentions", () => {
    expect(isDestructiveShell({ command: "cat composer.lock" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: "git commit -m 'document rector process usage'" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: `git commit -m "php-cs-fixer fix src"` }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: "git commit -m 'phpcbf'" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: `echo "composer update"` }, SHELL)).toBeNull();
  });

  it("flags a raw command string", () => {
    expect(isDestructiveShell("composer update", SHELL)).not.toBeNull();
  });

  it("ignores non-command fields and non-shell input shapes", () => {
    expect(isDestructiveShell({ message: "docs: describe rector process usage" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ prompt: "please run composer update", file: "rector.php" }, SHELL)).toBeNull();
    expect(isDestructiveShell(["composer update"], SHELL)).toBeNull();
    expect(isDestructiveShell(42, SHELL)).toBeNull();
  });

  it("keeps quoted command words, -c payloads and substitutions meaningful", () => {
    expect(isDestructiveShell({ command: "composer 'update'" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: `sh -c 'composer update'` }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: `sh -c "phpcbf src"` }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "$(composer update)" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "echo $(composer update)" }, SHELL)).not.toBeNull();
  });

  it("detects substitutions inside quoted arguments and message values", () => {
    expect(isDestructiveShell({ command: `echo "$(composer update)"` }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "git commit -m $(composer update)" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: `git commit -m "$(composer update)"` }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "git commit -m 'composer update'" }, SHELL)).toBeNull();
  });

  it("resolves options inside substitutions before checking them", () => {
    expect(isDestructiveShell({ command: "echo $(bash -c 'composer update')" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "echo $(git commit -m 'phpcbf')" }, SHELL)).toBeNull();
  });

  it("keeps substitutions inside single quotes literal", () => {
    expect(isDestructiveShell({ command: "git commit -m '$(composer update)'" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: "echo '$(rector process)'" }, SHELL)).toBeNull();
    expect(isDestructiveShell({ command: `echo "$(rector process)"` }, SHELL)).not.toBeNull();
  });

  it("treats unquoted shell operators as command boundaries", () => {
    expect(isDestructiveShell({ command: "composer update; echo done" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "composer update&&echo done" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "composer update|grep x" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "composer; update" }, SHELL)).toBeNull();
  });

  it("treats newlines as command boundaries but not escaped continuations", () => {
    const newlineCase = "rector process src\nphp-cs-fixer fix src --dry-run";
    expect(isDestructiveShell({ command: newlineCase }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: newlineCase.replace(/\n/g, "\r\n") }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "rector process src \\\n --dry-run" }, SHELL)).toBeNull();
  });

  it("keeps boundaries inside substitutions and -c payloads", () => {
    expect(isDestructiveShell({ command: `echo "$(rector process && php-cs-fixer fix --dry-run)"` }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: `bash -c 'rector process && php-cs-fixer fix --dry-run'` }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: `rector process --dry-run "$(composer update)"` }, SHELL)).not.toBeNull();
  });

  it("does not let a later command's --dry-run suppress an earlier warning", () => {
    expect(isDestructiveShell({ command: "rector process src && php-cs-fixer fix src --dry-run" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "rector process src --dry-run && php-cs-fixer fix src" }, SHELL)).not.toBeNull();
  });

  it("terminates on an unmatched backtick", () => {
    expect(isDestructiveShell({ command: "composer update `unterminated" }, SHELL)).not.toBeNull();
    expect(isDestructiveShell({ command: "`unterminated" }, SHELL)).toBeNull();
  });

  it("only inspects shell-like tools", () => {
    const payload = { command: "composer update" };
    expect(isDestructiveShell(payload, "bash")).not.toBeNull();
    expect(isDestructiveShell(payload, "shell")).not.toBeNull();
    expect(isDestructiveShell(payload, "read")).toBeNull();
    expect(isDestructiveShell(payload, "php_lint")).toBeNull();
    expect(isDestructiveShell(payload, "")).toBeNull();
  });
});
