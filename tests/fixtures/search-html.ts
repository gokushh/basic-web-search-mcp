export const DDG_HTML_OK = `
<!DOCTYPE html><html><body>
  <div class="result">
    <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa&amp;rut=abc">Example A</a></h2>
    <a class="result__snippet">Snippet for A.</a>
  </div>
  <div class="result">
    <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fb">Example B</a></h2>
    <a class="result__snippet">Snippet for B.</a>
  </div>
  <div class="result result--ad">
    <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fad.example.com">Ad</a></h2>
    <a class="result__snippet">An ad.</a>
  </div>
</body></html>
`;

// Edge case: malformed href (no uddg, no scheme) should be skipped.
export const DDG_HTML_MALFORMED = `
<!DOCTYPE html><html><body>
  <div class="result">
    <h2><a class="result__a" href="javascript:void(0)">Broken</a></h2>
    <a class="result__snippet">Junk.</a>
  </div>
  <div class="result">
    <h2><a class="result__a">No href at all</a></h2>
    <a class="result__snippet">Junk2.</a>
  </div>
  <div class="result">
    <h2><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fgood.example.com">Good</a></h2>
    <a class="result__snippet">Only this should survive.</a>
  </div>
</body></html>
`;

export const DDG_HTML_EMPTY = `<!DOCTYPE html><html><body></body></html>`;

export const BRAVE_HTML_OK = `
<!DOCTYPE html><html><body>
  <div class="snippet" data-type="web">
    <a class="heading-serpresult" href="https://brave-a.example.com">
      <div class="title">Brave A</div>
    </a>
    <div class="snippet-description">Snippet Brave A</div>
  </div>
  <div class="snippet" data-type="web">
    <a class="heading-serpresult" href="https://brave-b.example.com">
      <div class="title">Brave B</div>
    </a>
    <div class="snippet-description">Snippet Brave B</div>
  </div>
</body></html>
`;

export const SEARXNG_JSON_OK = JSON.stringify({
  results: [
    { title: "Searx A", url: "https://searx-a.example.com", content: "Snippet A" },
    { title: "Searx B", url: "https://searx-b.example.com", content: "Snippet B" },
    { title: "No URL", content: "should be filtered" }, // edge: missing url
  ],
});

export const SEARXNG_JSON_MALFORMED = "not-json-at-all";
