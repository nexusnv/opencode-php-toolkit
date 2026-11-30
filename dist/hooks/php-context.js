export const PHP_TRIGGER = /(php|composer|phpunit|pest|phpstan|psalm|rector|cs-fixer|phpcs|mago|xdebug)/i;
/** OpenCode v2 shell-like tool names whose input carries a shell command. */
const SHELL_TOOLS = new Set(["bash", "shell", "exec", "execute"]);
/** Options whose value is inert text (a commit message, title or body), not shell code. */
const DATA_OPTIONS = new Set(["-m", "--message", "--title", "--body"]);
/** Options whose value is itself a shell command, e.g. `sh -c 'composer update'`. */
const COMMAND_OPTIONS = new Set(["-c", "-lc", "-xc", "--command"]);
const OPERATORS = new Set([";", "&", "|", "(", ")"]);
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
 * Executed substitutions are not inert message data, but their own options must
 * be resolved first so nested `-c` payloads expand and literal `-m` messages stay
 * excluded before the tokens join the enclosing command.
 */
function asSubstitutions(tokens, depth) {
    return executableTokens(tokens, depth).map((token) => ({
        value: token.value,
        kind: token.kind === "separator" ? "separator" : "substitution",
    }));
}
/**
 * Minimal shell lexer. Quotes are removed but their contents are kept as one
 * word, so quoted prose cannot form a multi-word command sequence. Executed
 * substitutions are kept as separate tokens, and unquoted operators become
 * separators so one command cannot suppress another.
 */
function tokenize(command, depth = 0) {
    if (depth > MAX_DEPTH)
        return [];
    const tokens = [];
    let i = 0;
    while (i < command.length) {
        const ch = command[i];
        // A newline ends a command, like `;`. CRLF is one boundary; an escaped
        // newline is consumed by the word loop below and stays within the command.
        if (ch === "\r" && command[i + 1] === "\n")
            i++;
        if (command[i] === "\n" || command[i] === "\r") {
            tokens.push({ value: "\n", kind: "separator" });
            i++;
            continue;
        }
        if (/\s/.test(ch)) {
            i++;
            continue;
        }
        if (ch === "$" && command[i + 1] === "(") {
            const sub = readSubstitution(command, i + 2);
            tokens.push(...asSubstitutions(tokenize(sub.text, depth + 1), depth + 1));
            i = sub.next;
            continue;
        }
        if (ch === "`") {
            const end = command.indexOf("`", i + 1);
            if (end === -1) {
                i++; // Unmatched backtick: consume it so the lexer always advances.
                continue;
            }
            tokens.push(...asSubstitutions(tokenize(command.slice(i + 1, end), depth + 1), depth + 1));
            i = end + 1;
            continue;
        }
        if (ch === "'" || ch === '"') {
            const quote = ch;
            let value = "";
            const substitutions = [];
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
                // Single quotes make `$(...)` literal text; only double quotes expand it.
                if (quote === '"' && c === "$" && command[i + 1] === "(") {
                    const sub = readSubstitution(command, i + 2);
                    const inner = tokenize(sub.text, depth + 1);
                    value += inner.map((token) => token.value).join(" ");
                    substitutions.push(...asSubstitutions(inner, depth + 1));
                    i = sub.next;
                    continue;
                }
                value += c;
                i++;
            }
            tokens.push({ value, kind: "word" }, ...substitutions);
            continue;
        }
        if (OPERATORS.has(ch)) {
            tokens.push({ value: ch, kind: "separator" });
            i++;
            continue;
        }
        let value = "";
        while (i < command.length && !/[\s'"`;&|()]/.test(command[i])) {
            if (command[i] === "$" && command[i + 1] === "(")
                break;
            if (command[i] === "\\" && i + 1 < command.length) {
                value += command[i + 1];
                i += 2;
                continue;
            }
            value += command[i];
            i++;
        }
        if (value)
            tokens.push({ value, kind: "word" });
    }
    return tokens;
}
/** Drops inert data arguments and recursively expands `-c` payloads. */
function executableTokens(tokens, depth = 0) {
    if (depth > MAX_DEPTH)
        return [];
    const result = [];
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        const value = token.value.toLowerCase();
        if (token.kind !== "substitution" && DATA_OPTIONS.has(value)) {
            const next = tokens[i + 1];
            if (next && next.kind === "word")
                i++; // Literal message/payload is inert.
            continue;
        }
        if (token.kind !== "substitution" && COMMAND_OPTIONS.has(value)) {
            const next = tokens[i + 1];
            if (next && next.kind === "word") {
                result.push(...executableTokens(tokenize(next.value, depth + 1), depth + 1));
                i++;
            }
            continue;
        }
        result.push(token);
    }
    return result;
}
/** Splits the token stream at shell operators so options stay with their command. */
function splitCommands(tokens) {
    const commands = [[]];
    for (const token of tokens) {
        if (token.kind === "separator")
            commands.push([]);
        else
            commands[commands.length - 1].push(token);
    }
    return commands;
}
function basename(value) {
    const cut = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
    return cut === -1 ? value : value.slice(cut + 1);
}
function matches(tokens, pattern) {
    const words = tokens.map((token) => basename(token.value.toLowerCase()));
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
 * inert and each command is checked independently.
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
        for (const part of splitCommands(executableTokens(tokenize(command)))) {
            for (const pattern of DESTRUCTIVE) {
                if (matches(part, pattern))
                    return pattern.label;
            }
        }
    }
    return null;
}
//# sourceMappingURL=php-context.js.map