/**
 * GroundTruth AI — Framework Configuration
 */

const FRAMEWORKS = {
  react: {
    name: "React",
    baseUrl: "https://react.dev",
    icon: "⚛️"
  }
};

const COMMAND_REGEX = /^\/docs\s+([a-zA-Z0-9_-]+)\s+(.+)$/;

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
