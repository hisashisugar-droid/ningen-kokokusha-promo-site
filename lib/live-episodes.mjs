import { readFile } from "node:fs/promises";
import { parseEpisodes, fetchRss } from "../scripts/build-episodes.mjs";

// The same parser supplies the static build, latest cards, and on-demand pages.
// Keep an in-flight request shared so concurrent visitors do not refetch the feed.
export function createEpisodeLoader({ fetchFeed = () => fetchRss(8000), readCache = async () =>
  JSON.parse(await readFile(new URL("../data/episodes-cache.json", import.meta.url), "utf8")).episodes,
  now = Date.now } = {}) {
  let cached = null;
  let expiresAt = 0;
  let pending = null;

  return async function loadEpisodes() {
    if (cached && now() < expiresAt) return cached;
    if (pending) return pending;

    pending = (async () => {
      try {
        const episodes = parseEpisodes(await fetchFeed());
        if (!episodes.length) throw new Error("RSS contains no episodes.");
        cached = { episodes, stale: false };
        expiresAt = now() + 5 * 60 * 1000;
      } catch (error) {
        const episodes = cached?.episodes ?? await readCache();
        if (!Array.isArray(episodes) || !episodes.length) throw error;
        cached = { episodes, stale: true };
        expiresAt = now() + 30 * 1000;
      }
      return cached;
    })();
    try {
      return await pending;
    } finally {
      pending = null;
    }
  };
}

export const loadLiveEpisodes = createEpisodeLoader();
