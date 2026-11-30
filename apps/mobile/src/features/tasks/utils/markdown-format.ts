// RF-21 : la barre d'édition Markdown n'embarque pas de moteur riche. Elle
// applique des transformations déterministes au texte et à la sélection, ce qui
// garde la description stockée en Markdown lisible partout (web, mobile, export).
export const MARKDOWN_ACTIONS = ["bold", "italic", "link", "bullet", "checkbox"] as const;
export type MarkdownAction = (typeof MARKDOWN_ACTIONS)[number];

export type TextSelection = {
  readonly start: number;
  readonly end: number;
};

export type MarkdownEdit = {
  readonly text: string;
  readonly selection: TextSelection;
};

const PREFIXES: Readonly<Record<"bullet" | "checkbox", string>> = {
  bullet: "- ",
  checkbox: "- [ ] ",
};

function clampSelection(text: string, selection: TextSelection): TextSelection {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));
  return { start, end };
}

function wrap(
  text: string,
  selection: TextSelection,
  before: string,
  after: string,
): MarkdownEdit {
  const { start, end } = clampSelection(text, selection);
  const selected = text.slice(start, end);
  const next = `${text.slice(0, start)}${before}${selected}${after}${text.slice(end)}`;
  return {
    text: next,
    selection: {
      start: start + before.length,
      end: start + before.length + selected.length,
    },
  };
}

function toggleLinePrefix(
  text: string,
  selection: TextSelection,
  prefix: string,
): MarkdownEdit {
  const { start, end } = clampSelection(text, selection);
  const lineStart = text.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const lineEndIndex = text.indexOf("\n", end);
  const lineEnd = lineEndIndex === -1 ? text.length : lineEndIndex;
  const block = text.slice(lineStart, lineEnd);
  const lines = block.split("\n");

  const allPrefixed = lines.every((line) => line.startsWith(prefix));
  const nextLines = lines.map((line) =>
    allPrefixed ? line.slice(prefix.length) : `${prefix}${line}`,
  );
  const nextBlock = nextLines.join("\n");
  const next = `${text.slice(0, lineStart)}${nextBlock}${text.slice(lineEnd)}`;
  const delta = nextBlock.length - block.length;
  return {
    text: next,
    selection: {
      start: Math.max(lineStart, start + (allPrefixed ? -prefix.length : prefix.length)),
      end: Math.max(lineStart, end + delta),
    },
  };
}

export function applyMarkdownAction(
  text: string,
  selection: TextSelection,
  action: MarkdownAction,
): MarkdownEdit {
  if (action === "bold") return wrap(text, selection, "**", "**");
  if (action === "italic") return wrap(text, selection, "*", "*");
  if (action === "link") {
    const { start, end } = clampSelection(text, selection);
    const selected = text.slice(start, end);
    return {
      text: `${text.slice(0, start)}[${selected}]()${text.slice(end)}`,
      selection: {
        start: start + selected.length + 3,
        end: start + selected.length + 3,
      },
    };
  }
  return toggleLinePrefix(text, selection, PREFIXES[action]);
}
