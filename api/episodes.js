async function resolveSpotifyEpisodeLink(episode) {
  const episodeId = episode.link.match(/-([a-z0-9]+)(?:[?#].*)?$/i)?.[1];

  if (!episodeId) return episode;

  try {
    const pageResponse = await fetch(episode.link, {
      signal: AbortSignal.timeout(4000),
      headers: {
        "user-agent": "ningen-kokokusha-promo-site/1.0",
      },
    });

    if (!pageResponse.ok) return episode;

    const page = (await pageResponse.text())
      .replace(/\\u002F/g, "/")
      .replace(/\\u0026/g, "&");
    const escapedId = episodeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const spotifyMatch = page.match(
      new RegExp(`"episodeId":"${escapedId}"[\\s\\S]{0,6000}?"spotifyUrl":"(https://open\\.spotify\\.com/episode/[A-Za-z0-9]+)"`),
    );

    return spotifyMatch ? { ...episode, link: spotifyMatch[1] } : episode;
  } catch (error) {
    return episode;
  }
}

module.exports = async function handler(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    return response.status(405).end();
  }
  try {
    const { loadLiveEpisodes } = await import("../lib/live-episodes.mjs");
    const { episodes, stale } = await loadLiveEpisodes();
    const latest = await Promise.all(episodes.slice(0, 3).map((episode) => resolveSpotifyEpisodeLink({
      title: episode.title,
      pubDate: episode.pubDate,
      duration: episode.duration,
      description: episode.description,
      link: episode.spotifyUrl,
      detailUrl: `/episodes/${episode.slug}`,
    })));
    response.setHeader("Cache-Control", stale ? "s-maxage=30" : "s-maxage=300, stale-while-revalidate=600");
    response.status(200).json({ episodes: latest });
  } catch (error) {
    response.setHeader("Cache-Control", "no-store");
    response.status(502).json({ episodes: [], message: "Failed to load episodes." });
  }
};
