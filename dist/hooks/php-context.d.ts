export declare const PHP_TRIGGER: RegExp;
/** Whether a hook's tool name is a shell tool whose command input should be checked. */
export declare function isShellTool(tool: string): boolean;
/**
 * Warns about destructive commands only for shell-like tools. Tokens are
 * inspected rather than raw text: quoted command words, `-c` payloads and
 * substitutions stay meaningful, while quoted prose and message arguments are
 * inert and each command is checked independently.
 */
export declare function isDestructiveShell(input: unknown, tool: string): string | null;
