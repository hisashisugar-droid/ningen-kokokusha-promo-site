const { readFile } = require("node:fs/promises");
const path = require("node:path");

// Static pages are served first. This handles episodes published after deployment.
module.exports = async function handler(request, response) {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.setHeader("Allow", "GET, HEAD");
    return response.status(405).end();
  }
  const url = new URL(request.url, "https://site.invalid");
  const slug = request.query?.slug ?? url.searchParams.get("slug");
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  if (typeof slug !== "string" || !/^episode-(?:[0-9]+|archive-[a-z0-9]+)$/.test(slug)) {
    response.setHeader("Cache-Control", "no-store");
    return response.status(404).end("Not Found");
  }
  try {
    const [{ loadLiveEpisodes }, { episodePage, relatedEpisodesFor }] = await Promise.all([
      import("../lib/live-episodes.mjs"), import("../scripts/build-episodes.mjs"),
    ]);
    const { episodes, stale } = await loadLiveEpisodes();
    const index = episodes.findIndex((episode) => episode.slug === slug);
    if (index === -1) {
      response.setHeader("Cache-Control", stale ? "no-store" : "s-maxage=30");
      if (stale) response.setHeader("Retry-After", "30");
      return response.status(stale ? 503 : 404).end(stale ? "Please try again shortly." : "Not Found");
    }
    const episode = episodes[index];
    let transcript;
    // Only read existing cached transcripts. A new episode never waits for transcription.
    if (/^[a-zA-Z0-9_-]+$/.test(episode.guid)) {
      try {
        transcript = JSON.parse(await readFile(path.join(process.cwd(), "data", "transcripts", `${episode.guid}.json`), "utf8"));
      } catch { /* Transcript is optional. */ }
    }
    const html = episodePage(episode, episodes[index + 1], episodes[index - 1], relatedEpisodesFor(episode, episodes), transcript);
    response.setHeader("Cache-Control", stale ? "s-maxage=30" : "s-maxage=300, stale-while-revalidate=600");
    return response.status(200).end(request.method === "HEAD" ? "" : html);
  } catch (error) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Retry-After", "30");
    return response.status(503).end("Please try again shortly.");
  }
};
