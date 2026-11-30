export const PHP_TRIGGER = /(php|composer|phpunit|pest|phpstan|psalm|rector|cs-fixer|phpcs|mago|xdebug)/i;
/** OpenCode v2 shell-like tool names whose input carries a shell command. */
const SHELL_TOOLS = new Set(["bash", "shell", "exec", "execute"]);
/** Options whose value is inert text (a commit message, title or body), not shell code. */
const DATA_OPTIONS = new Set(["-m", "--message", "--title", "--body"]);
/** Options whose value is itself a shell command, e.g. `sh -c 'composer update'`. */
const COMMAND_OPTIONS = new Set(["-c", "-lc", "-xc", "--command"]);
const DESTRUCTIVE = [
    { label: "composer update", words: ["composer", "update"], suppressedByDryRun: false },
    { label: "rector process without --dry-run", words: ["rector", "process"], suppressedByDryRun: true },
    { label: "php-cs-fixer fix without --dry-run", words: ["php-cs-fixer", "fix"], suppressedByDryRun: true },
    { label: "phpcbf", words: ["phpcbf"], suppressedByDryRun: false },
];
const MAX_DEPTH = 8;
/** Reads a `$(...)` body, returning its text and the index just past the closing `)`. */
function readSubstitution(source, start) {
    let depth = 0;
    for (let i = start; i < source.length; i++) {
        if (source[i] === "(")
            depth++;
        else if (source[i] === ")") {
            if (depth === 0)
                return { text: source.slice(start, i), next: i + 1 };
            depth--;
        }
    }
    return { text: source.slice(start), next: source.length };
}
/**
 * Minimal shell lexer. Quotes are removed but their contents are kept as one
 * word, so quoted command words and `-c` payloads stay meaningful while quoted
 * prose cannot form a multi-word command sequence. Substitutions are expanded.
 */
function tokenize(command, depth = 0) {
    if (depth > MAX_DEPTH)
        return [];
    const tokens = [];
    let i = 0;
    while (i < command.length) {
        const ch = command[i];
        if (/\s/.test(ch)) {
            i++;
            continue;
        }
        if (ch === "$" && command[i + 1] === "(") {
            const sub = readSubstitution(command, i + 2);
            tokens.push(...tokenize(sub.text, depth + 1));
            i = sub.next;
            continue;
        }
        if (ch === "`") {
            const end = command.indexOf("`", i + 1);
            if (end !== -1) {
                tokens.push(...tokenize(command.slice(i + 1, end), depth + 1));
                i = end + 1;
                continue;
            }
        }
        if (ch === "'" || ch === '"') {
            const quote = ch;
            let value = "";
            i++;
            while (i < command.length) {
                const c = command[i];
                if (c === "\\" && quote === '"' && i + 1 < command.length) {
                    value += command[i + 1];
                    i += 2;
                    continue;
                }
                if (c === quote) {
                    i++;
                    break;
                }
                if (c === "$" && command[i + 1] === "(") {
                    const sub = readSubstitution(command, i + 2);
                    value += tokenize(sub.text, depth + 1).join(" ");
                    i = sub.next;
                    continue;
                }
                value += c;
                i++;
            }
            tokens.push(value);
            continue;
        }
        let value = "";
        while (i < command.length && !/[\s'"`]/.test(command[i])) {
            if (command[i] === "\\" && i + 1 < command.length) {
                value += command[i + 1];
                i += 2;
                continue;
            }
            if (command[i] === "$" && command[i + 1] === "(") {
                const sub = readSubstitution(command, i + 2);
                value += tokenize(sub.text, depth + 1).join(" ");
                i = sub.next;
                continue;
            }
            value += command[i];
            i++;
        }
        if (value)
            tokens.push(value);
    }
    return tokens;
}
/** Drops inert data arguments and recursively expands `-c` payloads. */
function executableTokens(tokens, depth = 0) {
    if (depth > MAX_DEPTH)
        return [];
    const result = [];
    for (let i = 0; i < tokens.length; i++) {
        const value = tokens[i].toLowerCase();
        if (DATA_OPTIONS.has(value)) {
            i++;
            continue;
        }
        if (COMMAND_OPTIONS.has(value)) {
            if (tokens[i + 1]) {
                result.push(...executableTokens(tokenize(tokens[i + 1], depth + 1), depth + 1));
            }
            i++;
            continue;
        }
        result.push(tokens[i]);
    }
    return result;
}
function basename(value) {
    const cut = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
    return cut === -1 ? value : value.slice(cut + 1);
}
function matches(words, pattern) {
    for (let i = 0; i <= words.length - pattern.words.length; i++) {
        let found = true;
        for (let j = 0; j < pattern.words.length; j++) {
            if (words[i + j] !== pattern.words[j]) {
                found = false;
                break;
            }
        }
        if (!found)
            continue;
        if (pattern.suppressedByDryRun) {
            const rest = words.slice(i + pattern.words.length);
            if (rest.some((word) => word === "--dry-run" || word.startsWith("--dry-run=")))
                continue;
        }
        return true;
    }
    return false;
}
/** Whether a hook's tool name is a shell tool whose command input should be checked. */
export function isShellTool(tool) {
    const name = tool.slice(tool.lastIndexOf("/") + 1).toLowerCase();
    return SHELL_TOOLS.has(name);
}
/**
 * Warns about destructive commands only for shell-like tools. Tokens are
 * inspected rather than raw text: quoted command words, `-c` payloads and
 * substitutions stay meaningful, while quoted prose and message arguments are
 * inert.
 */
export function isDestructiveShell(input, tool) {
    if (!isShellTool(tool))
        return null;
    const commands = [];
    if (typeof input === "string")
        commands.push(input);
    else if (input !== null && typeof input === "object" && !Array.isArray(input)) {
        const command = input.command;
        if (typeof command === "string")
            commands.push(command);
    }
    for (const command of commands) {
        const words = executableTokens(tokenize(command)).map((token) => basename(token.toLowerCase()));
        for (const pattern of DESTRUCTIVE) {
            if (matches(words, pattern))
                return pattern.label;
        }
    }
    return null;
}
//# sourceMappingURL=php-context.js.map