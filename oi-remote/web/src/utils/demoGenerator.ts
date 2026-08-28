const DEMO_REPLIES: Array<(prompt: string) => string> = [
  (prompt) =>
    `Got it — I'll treat that as a desktop command.\n\n` +
    `**Plan**\n` +
    `1. Interpret: "${prompt.trim().slice(0, 120)}${prompt.trim().length > 120 ? '…' : ''}"\n` +
    `2. Choose the safest tool (shell / browser / files)\n` +
    `3. Run it and report the result\n\n` +
    `Demo mode is simulating generation so you can see streaming replies. Pair with the desktop gateway for real computer control.`,
  (prompt) =>
    `Working through that now.\n\n` +
    '```bash\n' +
    `# Simulated action for: ${prompt.trim().slice(0, 60) || 'your request'}\necho "demo: command accepted"\n` +
    '```\n\n' +
    `Output looks clean. In live mode this would execute on your machine after SAFE confirmation (or immediately in YOLO).`,
  () =>
    `I'm online in **demo mode**.\n\n` +
    `You should see tokens appear as they generate — that was the missing piece in the empty chat UI.\n\n` +
    `Try prompts like:\n` +
    `• Open Chrome and search for weather\n` +
    `• List files on the desktop\n` +
    `• Take a screenshot`,
];

export function buildDemoReply(prompt: string, turn: number): string {
  const builder = DEMO_REPLIES[turn % DEMO_REPLIES.length];
  return builder(prompt);
}

/** Yields growing prefixes so the UI can animate generation. */
export async function* streamText(
  fullText: string,
  options: { chunkSize?: number; delayMs?: number; signal?: AbortSignal } = {},
): AsyncGenerator<string> {
  const chunkSize = options.chunkSize ?? 3;
  const delayMs = options.delayMs ?? 18;
  let out = '';
  for (let i = 0; i < fullText.length; i += chunkSize) {
    if (options.signal?.aborted) return;
    out += fullText.slice(i, i + chunkSize);
    yield out;
    await new Promise((r) => setTimeout(r, delayMs));
  }
}
