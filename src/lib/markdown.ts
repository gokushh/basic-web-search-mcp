import TurndownService from "turndown";

let instance: TurndownService | null = null;

function getTurndown(): TurndownService {
  if (instance) return instance;

  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    fence: "```",
    bulletListMarker: "-",
    emDelimiter: "_",
    linkStyle: "inlined",
  });

  // Preserve code blocks with language hints when available.
  td.addRule("fencedCodeWithLanguage", {
    filter: (node) =>
      node.nodeName === "PRE" &&
      node.firstChild != null &&
      node.firstChild.nodeName === "CODE",
    replacement: (_content, node) => {
      const codeEl = (node as HTMLElement).querySelector("code");
      if (!codeEl) return _content;

      const className = codeEl.getAttribute("class") ?? "";
      const langMatch = className.match(/(?:language-|lang-|hljs\s+language-)([\w+-]+)/);
      const lang = langMatch ? langMatch[1] : "";
      const code = codeEl.textContent ?? "";

      return `\n\n\`\`\`${lang}\n${code.replace(/\n+$/, "")}\n\`\`\`\n\n`;
    },
  });

  // Strip truly noisy elements.
  td.remove(["script", "style", "noscript", "iframe"]);

  instance = td;
  return instance;
}

export function htmlToMarkdown(html: string): string {
  const td = getTurndown();
  return td
    .turndown(html)
    .replace(/\n{3,}/g, "\n\n") // collapse excessive newlines
    .trim();
}
