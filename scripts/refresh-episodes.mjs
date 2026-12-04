import { readFile } from "node:fs/promises";
import { build, fetchRss, parseEpisodes } from "./build-episodes.mjs";

// Fail visibly on RSS errors; do not overwrite a healthy site with an empty feed.
const episodes = parseEpisodes(await fetchRss());
if (!episodes.length) throw new Error("RSS contains no episodes.");
const cached = JSON.parse(await readFile(new URL("../data/episodes-cache.json", import.meta.url), "utf8"));
if (JSON.stringify(episodes) === JSON.stringify(cached.episodes)) {
  console.log("RSSに変更はありません。");
} else {
  await build({ episodes });
}
