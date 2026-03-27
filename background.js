/**
 * GroundTruth AI — Background Service Worker
 *
 * Handles the two-step documentation fetch pipeline:
 *   1. Query Algolia DocSearch for the canonical URL
 *   2. Fetch clean Markdown via Jina Reader
 */

// ── Config ───────────────────────────────────────────────────────────

const FRAMEWORKS = {
  react: {
    name: "React",
    appId: "1FCF9AYYAT",
    apiKey: "1b7ad4e1c89e645e351e59d40544eda1",
    indexName: "beta-react",
    baseUrl: "https://react.dev",
    icon: "⚛️"
  }
};

const JINA_READER_BASE = "https://r.jina.ai/";

function buildPromptTemplate(frameworkName, query, sourceUrl, markdown) {
  return `📚 GroundTruth Documentation Context
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

The following is the official, up-to-date documentation for **${frameworkName}** on the topic of "${query}".

🔗 Source: ${sourceUrl}

---

${markdown}

---

⚠️ IMPORTANT: Use ONLY the documentation above as your source of truth for ${frameworkName}. Do NOT rely on your training data for this framework's API — it may be outdated.

🎯 My Question:
`;
}

// ── Algolia Search ───────────────────────────────────────────────────

async function searchAlgolia(framework, query) {
  const endpoint = `https://${framework.appId}-dsn.algolia.net/1/indexes/${framework.indexName}/query`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "X-Algolia-Application-Id": framework.appId,
      "X-Algolia-API-Key": framework.apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      query: query,
      hitsPerPage: 5,
      attributesToRetrieve: ["url", "hierarchy", "anchor", "content", "objectID"],
      attributesToSnippet: ["content:30"]
    })
  });

  if (!response.ok) {
    throw new Error(`Algolia search failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  if (!data.hits || data.hits.length === 0) {
    throw new Error(`No documentation found for "${query}" in ${framework.name}.`);
  }

  const topHit = data.hits[0];
  let url = topHit.url;

  if (url && !url.startsWith("http")) {
    url = `${framework.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  const hierarchy = topHit.hierarchy || {};
  const title = hierarchy.lvl1 || hierarchy.lvl0 || query;

  return { url, title };
}

// ── Jina Markdown Extraction ─────────────────────────────────────────

async function fetchMarkdown(url) {
  const jinaUrl = `${JINA_READER_BASE}${url}`;

  const response = await fetch(jinaUrl, {
    method: "GET",
    headers: {
      "Accept": "text/markdown",
      "X-Return-Format": "markdown"
    }
  });

  if (!response.ok) {
    throw new Error(`Jina Reader failed: ${response.status} ${response.statusText}`);
  }

  const markdown = await response.text();

  if (!markdown || markdown.trim().length < 50) {
    throw new Error("Retrieved documentation was empty or too short.");
  }

  return markdown;
}

// ── Main Message Handler ─────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== "FETCH_DOCS") return false;

  const { frameworkKey, query } = message;

  const framework = FRAMEWORKS[frameworkKey.toLowerCase()];
  if (!framework) {
    const supported = Object.keys(FRAMEWORKS).join(", ");
    sendResponse({
      success: false,
      error: `Unknown framework "${frameworkKey}". Supported: ${supported}`
    });
    return false;
  }

  (async () => {
    try {
      console.log(`[GroundTruth] Searching ${framework.name} docs for: "${query}"`);

      const { url, title } = await searchAlgolia(framework, query);
      console.log(`[GroundTruth] Found: ${title} → ${url}`);

      const markdown = await fetchMarkdown(url);
      console.log(`[GroundTruth] Fetched ${markdown.length} chars of Markdown`);

      const prompt = buildPromptTemplate(framework.name, query, url, markdown);

      sendResponse({
        success: true,
        prompt,
        sourceUrl: url,
        title,
        frameworkName: framework.name
      });
    } catch (error) {
      console.error("[GroundTruth] Error:", error.message);
      sendResponse({ success: false, error: error.message });
    }
  })();

  return true;
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    console.log("[GroundTruth] Extension installed. Use: /docs react <query>");
  }
});
