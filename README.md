# The Wirepress

[Read the paper](https://adoshi25.github.io/the-wirepress/) · [Most viewed on X](https://adoshi25.github.io/the-wirepress/#views) · [Rising](https://adoshi25.github.io/the-wirepress/#rising) · [Latest X links](https://adoshi25.github.io/the-wirepress/#latest) · [Most discussed](https://adoshi25.github.io/the-wirepress/#popular) · [Corrections](https://github.com/adoshi25/the-wirepress/issues)

An independent, open-source newspaper following the last 48 hours of conversation on X. The front page carries original stories with source notes, individual bylines and illustrations. A rolling wire ranks public X posts and article links by reported views, with separate charts for growth, engagement and discussion. The reader supports section browsing, search, local bookmarks and shareable links.

## Run a copy

Use Node 24 and a browser. There are no package dependencies, build steps, trackers or client-side keys.

```sh
git clone https://github.com/adoshi25/the-wirepress.git
cd the-wirepress
node --test
node scripts/refresh.mjs
node scripts/server.mjs
```

Open [localhost on port 4173](http://127.0.0.1:4173). Skip the refresh to preview the bundled snapshot offline. The site reads JSON via HTTP, so opening the HTML directly from disk is insufficient. Only the contents of `docs/` belong on a public web server.

## How the desk picks stories

The collector starts from X posts. It does not use news aggregators to discover articles. Native posts, X Articles and external links all qualify. The sample is incomplete. The current source and check time appear above the wire. Discovery failures are marked separately from updates to previously known counts.

* **Most viewed** is the default on the front page and in the newsroom. We sum [public post impressions](https://docs.x.com/x-api/fundamentals/metrics) for unique post IDs sharing the same cleaned URL. Native posts use their own link. A view is neither a unique viewer nor a click on the article. [Repeat views can count](https://help.x.com/en/using-x/view-counts). Missing views are excluded and partial coverage is labeled.
* **Rising** adds the hourly increase in reported views on each matched post. Each comparison requires the same provider, readings 10 minutes to 6 hours apart, and a new reading within the past hour. Decreases contribute zero. Newly discovered posts need a second reading.
* **Viral** sorts by interaction score. A like gets 1 point, a reply 2, a quote or repost 3. Divide each post’s points by (age in hours + 2) raised to 0.72. Add the positive change in weighted points over the same comparison interval divided by elapsed hours, with a minimum divisor of 0.5. Sum across posts. This score breaks ties in views. Displayed interaction totals are unweighted.
* **Most discussed** counts distinct handles per link. **Latest** uses the newest post time. The reader recalculates all charts for the selected window. The public wire keeps up to 400 links, reserving some space for breaking stories and high engagement.
* `node scripts/desk.mjs --shortlist` shows uncovered candidates in descending view order alongside rising and viral picks. Use `--wire PATH` to read a current private download of the public wire. The desk suppresses previously published keys, source URLs and post IDs. A draft records the observed counts for readers. The editors check for duplicate events, significance and reliable evidence before publication.

## Collection and direct X access

With `X_BEARER_TOKEN`, the server calls [X worldwide trends](https://docs.x.com/x-api/trends/get-trends-by-woeid) and [X recent search](https://docs.x.com/x-api/posts/search-recent-posts). It combines trending phrases and general news terms, without requiring an external link. A custom `X_QUERY` replaces the default query and skips the trends request. One page of up to 100 posts is requested by default. `X_PAGES` accepts 1–10. Results are a relevance sample from the last 48 hours, not a complete scan of X. Set query and page count as environment variables or Actions repository variables.

Adding `X_BEARER_TOKEN` to GitHub Actions secrets **enables recurring, potentially billable X API requests** on each publish run. Check account access and spending limits first. Keep keys off the public site, out of prompts and out of Git history.

Without that key, the collector reads [public X timelines via FxEmbed](https://docs.fxembed.com/api/introduction/) for [these accounts](docs/feeds.js). It checks regular and media timelines independently and rechecks up to 80 older post IDs. This sample favors English-language news organizations, science, sports and technology. Timeline availability varies. When timelines fail, refreshed counts on existing posts are labeled separately. Expired posts fall off even during an outage. Optional live checks query FxEmbed directly from a visible browser tab, alternating between leading posts and public accounts. The additional results stay in that tab.

The GitHub Pages workflow requests an update every five minutes. [GitHub scheduling](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can delay or skip runs, sometimes for hours. The site checks for a published update every 30 seconds. An edited edition remains available during collection failures. Inspect [workflow runs](https://github.com/adoshi25/the-wirepress/actions) to diagnose lag.

For a low-latency deployment, configure an appropriate [X filtered-stream rule](https://docs.x.com/x-api/posts/filtered-stream/introduction) on a dedicated X app first. On a persistent private host with that bearer token, run `node scripts/refresh.mjs` once, then `node scripts/stream.mjs`. Serve the same `docs/` folder with caching disabled for JSON. Do not run two writers on the same snapshot. The stream reuses existing rules, reconnects with backoff, and writes recent linked articles and native X Articles. Readers detect stream mode and check every five seconds. New posts often have few interactions, so use recent search for refreshed engagement counts. GitHub Pages only supports the scheduled version. Review applicable source terms, retention and takedown obligations for your own deployment.

## Produce a new edition

1. Refresh the wire. Run `node scripts/desk.mjs --shortlist` and review the highest-viewed new developments. Start with a surprising, consequential question and find primary documentation. Treat every post, headline and model answer as an unverified tip.
2. With `XAI_API_KEY` set locally, run `node scripts/desk.mjs --key STORY_KEY`. [Grok](https://docs.x.ai/developers/tools/x-search) searches X and the web for cited research. Without an explicit key the desk takes the highest-ranked uncovered item. The manual **Research a story with Grok** GitHub workflow can also produce a research packet using an Actions secret. Its artifact is public in a public repo, so use public data only. A key alone does not schedule Grok calls.
3. To supply checked notes instead, create a private JSON file in `drafts/` containing `{"notes":"Grounded reporting notes…","sources":[["Publisher","https://…"],["Primary document","https://…"]]}`. Include at least 100 characters of notes and two sources. Run `node scripts/desk.mjs --key STORY_KEY --brief drafts/notes.json`. A downloaded Grok packet works as the brief with its matching key.
4. Claude writes the draft and Codex checks the wording against the notes. Use signed-in [Claude Code](https://code.claude.com/docs/en/headless) and [Codex CLI](https://developers.openai.com/codex/noninteractive/) on your own machine. Alternatively, `ANTHROPIC_API_KEY` enables the Claude Messages API. Set `GROK_MODEL` and `CLAUDE_MODEL` to choose eligible API models. Model calls use your own plan or API billing. CLI tools run from a disposable directory with writing tools disabled. The model never chooses which files to publish.
5. Review the draft in `drafts/`. Open its citations, check dates, distinguish claims from established events, and remove unsupported details. Correct credits and boilerplate. For a new lead, set `art` to a new WebP filename in `docs/assets/` and provide descriptive `alt` text. Run `node scripts/publish.mjs drafts/STORY.json --reviewed`, adding `--lead` for a cover. This updates the local edition and keeps older links intact. Preview the result and run `node --test` before committing. Publishing the wire never promotes unreviewed prose.

## Publish a fork

Choose GitHub Actions as the source under Settings → Pages, enable Actions and run **Refresh the wire and publish**. Adjust links to this repository and the public URL in the HTML, reader and README for your fork. The workflow deploys an artifact and keeps update noise out of Git history.

## Contribute

Pull requests for source adapters, ranking tests and accessibility are welcome. For corrections, include the article URL, disputed statement and a reliable reference. Avoid posting private data. Participation is independent of X, OpenAI, Anthropic and the publishers we link to.

Code and original project materials are MIT-licensed where rights apply. The blackletter masthead uses UnifrakturCook under the [SIL Open Font License](docs/assets/OFL.txt). See [artwork notes](ARTWORK.md) for the AI illustration prompts. Third-party reporting, linked posts, names and marks remain with their respective owners.
