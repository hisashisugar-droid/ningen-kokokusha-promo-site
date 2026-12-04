import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { createEpisodeLoader } from "../lib/live-episodes.mjs";

const require = createRequire(import.meta.url);
const episodeHandler = require("../api/episode.js");
const latestHandler = require("../api/episodes.js");
const feed = `<?xml version="1.0"?><rss><channel><item>
<title><![CDATA[まだビルドされていない「新着」 & 話題 #999999]]></title>
<guid>new-episode</guid><pubDate>Fri, 04 Dec 2026 21:30:00 GMT</pubDate>
<link>https://open.spotify.com/episode/EXAMPLE</link>
<itunes:duration>00:15:20</itunes:duration>
<description><![CDATA[<p>消費者心理を考える。</p><p>感想もどうぞ。</p>]]></description>
</item></channel></rss>`;

function responseStub() {
  return {
    headers: {}, statusCode: 200,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    end(body = "") { this.body = body; return this; },
    json(value) { this.value = value; return this.end(JSON.stringify(value)); },
  };
}

test("concurrent visitors share one RSS request and refresh after expiry", async () => {
  let requests = 0;
  let clock = 0;
  const load = createEpisodeLoader({ now: () => clock, fetchFeed: async () => { requests += 1; return feed; } });
  const results = await Promise.all([load(), load(), load()]);
  assert.equal(requests, 1);
  assert.equal(results[0].episodes[0].slug, "episode-999999");
  await load();
  assert.equal(requests, 1);
  clock = 300001;
  await load();
  assert.equal(requests, 2);
});

test("RSS outage serves cached episodes and retries after a short interval", async () => {
  let offline = true;
  let clock = 0;
  const load = createEpisodeLoader({ now: () => clock,
    fetchFeed: async () => { if (offline) throw new Error("offline"); return feed; },
    readCache: async () => [{ slug: "episode-278" }],
  });
  assert.equal((await load()).stale, true);
  assert.equal((await load()).episodes[0].slug, "episode-278");
  offline = false;
  clock = 30001;
  assert.equal((await load()).episodes[0].slug, "episode-999999");
  assert.equal((await load()).stale, false);
});

test("empty RSS cannot erase the last healthy live feed", async () => {
  let xml = feed;
  let clock = 0;
  const load = createEpisodeLoader({ now: () => clock, fetchFeed: async () => xml });
  await load();
  clock = 300001;
  xml = "<rss><channel></channel></rss>";
  const result = await load();
  assert.equal(result.stale, true);
  assert.equal(result.episodes[0].slug, "episode-999999");
});

test("a post-deployment episode links to an immediately renderable page", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(feed, { status: 200 });
  try {
    const latest = responseStub();
    await latestHandler({ method: "GET", url: "/api/episodes" }, latest);
    assert.equal(latest.statusCode, 200);
    assert.equal(latest.value.episodes[0].detailUrl, "/episodes/episode-999999");

    const detail = responseStub();
    await episodeHandler({ method: "GET", url: "/api/episode?slug=episode-999999" }, detail);
    assert.equal(detail.statusCode, 200);
    assert.match(detail.body, /まだビルドされていない「新着」 &amp; 話題/);
    assert.match(detail.body, /rel="canonical" href="https:\/\/ningen-kokokusha-promo-site.vercel.app\/episodes\/episode-999999"/);
    assert.match(detail.body, /href="\/#request"/);
    assert.match(detail.body, /https:\/\/open.spotify.com\/episode\/EXAMPLE/);

    const unknown = responseStub();
    await episodeHandler({ method: "GET", url: "/api/episode?slug=episode-999998" }, unknown);
    assert.equal(unknown.statusCode, 404);

    const invalid = responseStub();
    await episodeHandler({ method: "GET", url: "/api/episode?slug=../../secret" }, invalid);
    assert.equal(invalid.statusCode, 404);

    const post = responseStub();
    await episodeHandler({ method: "POST", url: "/api/episode?slug=episode-999999" }, post);
    assert.equal(post.statusCode, 405);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
