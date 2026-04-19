/**
 * Minimal robots.txt parser. Per the spec, a user-agent's specific block
 * takes precedence over the wildcard `*` block. We collect rules into
 * groups keyed by user-agent, then pick the best match for the requested UA.
 */
export function parseRobotsForUserAgent(robotsTxt: string, ua: string): string[] {
  const lines = robotsTxt.split(/\r?\n/);
  const groups = new Map<string, string[]>();
  let currentAgents: string[] = [];
  // Track whether the previous non-empty directive was user-agent, so we can
  // group multiple consecutive `User-agent:` lines together.
  let prevWasUserAgent = false;

  for (const raw of lines) {
    const line = raw.split("#")[0]!.trim();
    if (!line) continue;
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (key === "user-agent") {
      if (!prevWasUserAgent) currentAgents = [];
      currentAgents.push(value.toLowerCase());
      prevWasUserAgent = true;
      continue;
    }

    prevWasUserAgent = false;
    if (key === "disallow" && value) {
      for (const agent of currentAgents) {
        const list = groups.get(agent) ?? [];
        list.push(value);
        groups.set(agent, list);
      }
    }
  }

  const uaLower = ua.toLowerCase();
  // Specific match wins over wildcard.
  if (groups.has(uaLower)) return groups.get(uaLower)!;
  return groups.get("*") ?? [];
}

export function isDisallowedByRobots(url: string, disallowed: string[]): boolean {
  try {
    const path = new URL(url).pathname;
    return disallowed.some((p) => p && path.startsWith(p));
  } catch {
    return false;
  }
}
