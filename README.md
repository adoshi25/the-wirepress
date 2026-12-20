# The Wirepress

[Read the paper](https://adoshi25.github.io/the-wirepress/) · [Latest X links](https://adoshi25.github.io/the-wirepress/#latest) · [Most discussed](https://adoshi25.github.io/the-wirepress/#popular) · [Corrections](https://github.com/adoshi25/the-wirepress/issues)

An independent, open-source newspaper following the last 48 hours of conversation on X. The front page carries original stories with source notes, individual bylines and illustrations. A rolling wire lists the newest links and the stories attracting the most discussion. The reader supports section browsing, search, local bookmarks and shareable links.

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

## What the rankings mean

* The default collector reads public article listings from [Techmeme](https://www.techmeme.com/) and [Mediagazer](https://mediagazer.com/). It indexes their links to X discussions and publisher posts. Each item names its source and links to the reporting. Headlines on the wire are attributed, abbreviated link labels. No post bodies or article bodies are mirrored. Coverage skews toward English-language technology and media.
* **Latest** uses the newest post time derived from its X ID. A fresh link can refer to an older development. **Most discussed** counts unique accounts per article URL, including the publisher if present. Repeated links are deduplicated and excluded outside the selected window. Related coverage at separate URLs can appear more than once.
* With direct X data, **Viral** ranks the sampled articles using the sum of each post’s (likes + 3 × reposts + 3 × quotes + 2 × replies) divided by (age in hours + 2) to the power 0.72. The displayed interaction count is unweighted. Search and stream samples are incomplete, and counts can lag. Neither popularity nor an AI byline is evidence that a claim is true.
* The GitHub Pages workflow requests an update every five minutes. GitHub may queue, skip or delay scheduled jobs, sometimes by hours. The site displays the last check, polls every 30 seconds while visible, and drops expired posts even during an outage. The previous deployment survives a collection failure. An edited edition remains available until the next one is published.
* [GitHub scheduling documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) describes further limits, including inactive public repositories. Inspect [workflow runs](https://github.com/adoshi25/the-wirepress/actions) to diagnose lag.

## Configure direct X access

The paper works with no keys. For [official X recent search](https://docs.x.com/x-api/posts/search-recent-posts), export `X_BEARER_TOKEN` on a private host. Adding this as a GitHub Actions secret **enables recurring API calls** on each publish run. Check account access, pricing and spending limits first. The default search requests one page of up to 100 relevant English posts with links per run. Set `X_QUERY` to change the topics and operators, and `X_PAGES` locally for 1–10 pages. X search is sampled and may be billable. Do not put secrets in a fork, frontend, prompt, issue or commit.

For a low-latency deployment, configure an appropriate [X filtered-stream rule](https://docs.x.com/x-api/posts/filtered-stream/introduction) on a dedicated X app first. On a persistent private host with that bearer token, run `node scripts/refresh.mjs` once, then `node scripts/stream.mjs`. Serve the same `docs/` folder with caching disabled for JSON. Do not run two writers on the same snapshot. The stream reuses existing rules, reconnects with backoff, and writes recent linked articles and native X Articles. Readers detect stream mode and check every five seconds. New posts often have few interactions, so use recent search for refreshed engagement counts. GitHub Pages only supports the scheduled version. Review applicable source terms, retention and takedown obligations for your own deployment.

## Produce a new edition

1. Refresh the wire. Pick a story key from `docs/wire.json`. Start with a surprising, consequential question and find primary documentation. Treat every post, headline and model answer as an unverified tip.
2. With `XAI_API_KEY` set locally, run `node scripts/desk.mjs --key STORY_KEY`. [Grok](https://docs.x.ai/developers/tools/x-search) searches X and the web for cited research. Without an explicit key the desk takes the highest-ranked uncovered item. The manual **Research a story with Grok** GitHub workflow can also produce a research packet using an Actions secret. Its artifact is public in a public repo, so use public data only. A key alone does not schedule Grok calls.
3. To supply checked notes instead, create a private JSON file in `drafts/` containing `{"notes":"Grounded reporting notes…","sources":[["Publisher","https://…"],["Primary document","https://…"]]}`. Include at least 100 characters of notes and two sources. Run `node scripts/desk.mjs --key STORY_KEY --brief drafts/notes.json`. A downloaded Grok packet works as the brief with its matching key.
4. Claude writes the draft and Codex checks the wording against the notes. Use signed-in [Claude Code](https://code.claude.com/docs/en/headless) and [Codex CLI](https://developers.openai.com/codex/noninteractive/) on your own machine. Alternatively, `ANTHROPIC_API_KEY` enables the Claude Messages API. Set `GROK_MODEL` and `CLAUDE_MODEL` to choose eligible API models. Model calls use your own plan or API billing. CLI tools run from a disposable directory with writing tools disabled. The model never chooses which files to publish.
5. Review the draft in `drafts/`. Open its citations, check dates, distinguish claims from established events, and remove unsupported details. Correct credits and boilerplate. For a new lead, set `art` to a new WebP filename in `docs/assets/` and provide descriptive `alt` text. Run `node scripts/publish.mjs drafts/STORY.json --reviewed`, adding `--lead` for a cover. This updates the local edition and keeps older links intact. Preview the result and run `node --test` before committing. Publishing the wire never promotes unreviewed prose.

## Publish a fork

Choose GitHub Actions as the source under Settings → Pages, enable Actions and run **Refresh the wire and publish**. Adjust links to this repository and the public URL in the HTML, reader and README for your fork. The workflow deploys an artifact and keeps update noise out of Git history.

## Contribute

Pull requests for source adapters, ranking tests and accessibility are welcome. For corrections, include the article URL, disputed statement and a reliable reference. Avoid posting private data. Participation is independent of X, OpenAI, Anthropic and the publishers we link to.

Code and original project materials are MIT-licensed where rights apply. The blackletter masthead uses UnifrakturCook under the [SIL Open Font License](docs/assets/OFL.txt). See [artwork notes](ARTWORK.md) for the AI illustration prompts. Third-party reporting, linked posts, names and marks remain with their respective owners.
