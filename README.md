# web-search-mcp

MCP server que dá a LLMs locais (Gemma, Qwen, Llama etc. no LM Studio) acesso **completo e confiável** à web — sem API keys, sem login.

## 4 ferramentas expostas

| Tool | Quando usar |
|---|---|
| **`web_search`** | Descobrir URLs. Retorna só título + snippet, rápido e barato. |
| **`web_fetch`** | Ler uma URL específica. Retorna Markdown por padrão (preserva code blocks, tabelas, links). |
| **`deep_research`** | Pesquisa multi-fonte. Aceita **múltiplas queries** em paralelo + fetch automático dos top N. |
| **`browse_site`** | Estudar um site inteiro. BFS com limite de profundidade, respeita `robots.txt`. |

Todas suportam filtros `site:`, `timeRange` (day/week/month/year), `language` (BCP-47).

## Arquitetura

- **Search** com fallback em cadeia: DuckDuckGo HTML → SearXNG (instâncias públicas) → Brave HTML.
- **Fetch** com Readability (motor do Firefox Reader) + **Turndown** (HTML → Markdown) com code blocks preservados.
- **SPAs (Twitter, QuintoAndar, etc):** fallback opcional pra **Playwright** — detecta shell vazio automaticamente e renderiza só quando necessário.
- **Cache** TTL em memória (10min search / 30min fetch).
- **Dedupe** por URL canônica (remove `utm_*`, `ref`, `#hash`, etc).
- Zero telemetria, zero logins, zero API keys.

## Instalação

```bash
npm install
npm run build
```

**Opcional — habilitar Playwright pra SPAs:**
```bash
npx playwright install chromium
# depois, na config do MCP, adicione a env var ENABLE_PLAYWRIGHT=true
```

## Uso no LM Studio

`Program > Install > Edit mcp.json`:

```json
{
  "mcpServers": {
    "web-search": {
      "command": "node",
      "args": ["/caminho/absoluto/para/web-search-mcp/dist/index.js"],
      "env": {
        "ENABLE_PLAYWRIGHT": "false"
      }
    }
  }
}
```

## Uso no Claude Code

```bash
claude mcp add web-search -- node /caminho/absoluto/para/web-search-mcp/dist/index.js
```

Com Playwright:
```bash
claude mcp add web-search --env ENABLE_PLAYWRIGHT=true -- node /caminho/absoluto/dist/index.js
```

## Exemplos de uso por cenário

**Estudar docs do Zod:**
```
browse_site { startUrl: "https://zod.dev", maxPages: 8, maxDepth: 1 }
```

**Comparar abordagens (pesquisa estratégica):**
```
deep_research {
  queries: [
    "nextjs server actions",
    "nextjs server actions vs trpc",
    "server actions limitations 2025"
  ]
}
```

**Restringir a uma fonte confiável:**
```
web_search { query: "useEffect cleanup", site: "react.dev" }
```

**Notícias recentes:**
```
web_search { query: "openai model release", timeRange: "week" }
```

**Site dinâmico (precisa Playwright):**
```
ENABLE_PLAYWRIGHT=true
web_fetch { url: "https://www.quintoandar.com.br/alugar/imovel/campinas-sp" }
```

## System prompt recomendado pra modelos pequenos

```
Você tem 4 ferramentas de web:
- web_search: descobrir URLs. Use primeiro se não souber a fonte.
- web_fetch: ler 1 URL específica. Use quando o usuário dá uma URL, ou após web_search.
- deep_research: pesquisa multi-fonte em paralelo. Use para perguntas que exigem sintetizar várias fontes. Aceita múltiplas queries.
- browse_site: explorar um site (docs, referência). Exige URL inicial.

Para perguntas factuais atuais, prefira deep_research com 2-3 queries variadas.
Para ler documentação técnica, use browse_site com pathPrefix.
Sempre cite as URLs nas suas respostas.
```

## Configuração via env (nao necessario)

| Variável | Default | Descrição |
|---|---|---|
| `ENABLE_PLAYWRIGHT` | `false` | Liga fallback headless browser pra SPAs |
| `SEARXNG_INSTANCES` | (lista padrão) | CSV de instâncias SearXNG customizadas |
