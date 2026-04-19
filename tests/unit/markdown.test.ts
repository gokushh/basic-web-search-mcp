import { describe, it, expect } from "vitest";
import { htmlToMarkdown } from "../../src/lib/markdown.js";

describe("htmlToMarkdown", () => {
  it("converts basic headings and paragraphs", () => {
    const md = htmlToMarkdown("<h1>Title</h1><p>Body text.</p>");
    expect(md).toContain("# Title");
    expect(md).toContain("Body text.");
  });

  it("preserves code blocks with language hint", () => {
    const html = `<pre><code class="language-typescript">const x = 1;</code></pre>`;
    const md = htmlToMarkdown(html);
    expect(md).toContain("```typescript");
    expect(md).toContain("const x = 1;");
    expect(md).toContain("```");
  });

  it("handles code blocks with 'lang-*' class naming", () => {
    const html = `<pre><code class="lang-python">print(1)</code></pre>`;
    const md = htmlToMarkdown(html);
    expect(md).toContain("```python");
  });

  it("handles code blocks with highlight.js class naming", () => {
    const html = `<pre><code class="hljs language-rust">fn main() {}</code></pre>`;
    const md = htmlToMarkdown(html);
    expect(md).toContain("```rust");
  });

  it("falls back to empty fence when no language class", () => {
    const html = `<pre><code>raw code</code></pre>`;
    const md = htmlToMarkdown(html);
    expect(md).toMatch(/```\n?raw code/);
  });

  it("strips script and style tags completely", () => {
    const html = `
      <p>visible</p>
      <script>alert("hack")</script>
      <style>body{}</style>
    `;
    const md = htmlToMarkdown(html);
    expect(md).toContain("visible");
    expect(md).not.toContain("alert");
    expect(md).not.toContain("body{}");
  });

  it("converts links to inline markdown", () => {
    const md = htmlToMarkdown(`<a href="https://x.com">click</a>`);
    expect(md).toContain("[click](https://x.com)");
  });

  it("collapses excessive newlines", () => {
    const html = "<p>a</p><p>b</p><p>c</p>";
    const md = htmlToMarkdown(html);
    // No triple+ newlines in output.
    expect(md).not.toMatch(/\n{3,}/);
  });

  it("handles empty input", () => {
    expect(htmlToMarkdown("")).toBe("");
  });

  it("handles HTML with only whitespace", () => {
    expect(htmlToMarkdown("   \n\t  ")).toBe("");
  });

  it("preserves code blocks even with embedded special characters", () => {
    const html = `<pre><code class="language-bash">echo "hello" | grep '*'</code></pre>`;
    const md = htmlToMarkdown(html);
    expect(md).toContain(`echo "hello" | grep '*'`);
  });
});
