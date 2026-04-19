export const ARTICLE_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>The Real Title</title>
</head>
<body>
  <nav>Site nav that should not appear in content</nav>
  <header>Banner header</header>
  <article>
    <h1>The Real Title</h1>
    <p class="byline">By Jane Doe</p>
    <p>This is a long article body that Readability should pick up because it has enough text density to qualify as the main content. It talks about web scraping and Readability heuristics in depth.</p>
    <p>A second paragraph adds more context and demonstrates that we correctly preserve paragraph structure when converting to markdown.</p>
    <pre><code class="language-typescript">const x: number = 42;
console.log(x);</code></pre>
    <p>After the code, a third paragraph confirms the flow continues.</p>
    <a href="/docs/intro">Intro link</a>
    <a href="https://external.example.com/x">External link</a>
    <a href="mailto:test@example.com">Email link (not http)</a>
  </article>
  <footer>Site footer</footer>
  <script>console.log("should be stripped")</script>
</body>
</html>
`;

// SPA shell: tiny body, lots of scripts.
export const SPA_SHELL_HTML = `
<!DOCTYPE html>
<html>
<head><title>Loading...</title></head>
<body>
  <div id="root"></div>
  <script src="/a.js"></script>
  <script src="/b.js"></script>
  <script src="/c.js"></script>
</body>
</html>
`;

// Content-rich page (not a SPA shell).
export const CONTENT_RICH_HTML = `
<!DOCTYPE html>
<html>
<body>
  <p>${"word ".repeat(200)}</p>
  <p>${"another ".repeat(200)}</p>
</body>
</html>
`;

// Page with unicode so we can verify truncation is byte-safe.
export const UNICODE_HTML = `
<!DOCTYPE html>
<html><body><article><p>${"café 🚀 ".repeat(500)}</p></article></body></html>
`;

export const DOCS_INDEX_HTML = `
<!DOCTYPE html>
<html><body>
  <h1>Docs Home</h1>
  <nav>
    <a href="/docs/getting-started">Getting Started</a>
    <a href="/docs/api">API Reference</a>
    <a href="/blog/something">Blog (should not follow with pathPrefix)</a>
    <a href="https://external.example.com/page">External (should not follow)</a>
    <a href="/docs/guide.pdf">PDF (should skip)</a>
  </nav>
</body></html>
`;

export const DOCS_PAGE_HTML = (title: string) => `
<!DOCTYPE html>
<html><body>
  <article>
    <h1>${title}</h1>
    <p>This page has enough text content to be successfully extracted by Readability without issue. It is just a docs page used in the browse_site integration tests to verify the crawler visits, extracts, and enqueues links correctly.</p>
    <a href="/docs/deep-link">Deep link</a>
  </article>
</body></html>
`;

export const ROBOTS_TXT = `
# A comment
User-agent: Googlebot
Disallow: /private-for-google

User-agent: *
Disallow: /private
Disallow: /admin
Allow: /public
# trailing comment
`;
