# Publishing the read-only Atlas

Netlify builds the main branch at [www.oncomap.org](https://www.oncomap.org/). The apex domain redirects there. A pull request receives an isolated preview. The deploy uses the Python standard library, the release in `atlas/` and the hosting rules in `netlify.toml`. No server or database connection is required.

```sh
bash scripts/build_site.sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory _site
```

Visit [the local Atlas](http://127.0.0.1:8765/). The simple server serves files only. Use the Netlify preview to test the response headers and old deep links. The only publish directory is `_site`. It contains the shell, CSS, two browser scripts, public JSON, manifest and host rules. Only the listed routes rewrite to the app. Other paths such as API requests return 404.

## Public links

Use `/explore`, `/statistics`, `/reference`, `/about`, `/contact`, `/assays` and `/cohorts` for direct links. Each analysis has a path, including `/statistics/spatial-proteins` and `/statistics/protein-benchmark`. The selected CPTAC study can be linked with `/statistics/cptac?study=PDC000341`. Links identify the panel. Other chart controls can change without changing the URL.

Existing bookmarks such as `/#Statistics` and `/#Explore?source=cBioPortal` are converted in the browser with a history replacement. The host must send the same shell on refresh for each path listed in `atlas/_redirects`. Keep the route inventory in the assembler in sync. Preserve the explicit allowlist so private paths and missing data files still return 404.

## Checking a new release

1. Check that the new snapshot includes only reviewed public assets and aggregate statistics. The 26 JSON sections are gzip streams stored in numbered chunks of up to 480 KiB. Their manifest hashes cover the original expanded bytes. Refresh the entire chunk directory together and review any change to the assembler pins.
2. Run `uv run --locked python build/compile.py`. If the spatial catalog changes, refresh the corresponding Atlas data, regenerate `atlas/site.json.gz` with `gzip -n -c build/dist/site.json >atlas/site.json.gz` and review the new digest. This file preserves the historical spatial metadata feed. Atlas search uses the full release catalog.
3. Run `bash scripts/build_site.sh --check --compare build/dist/site.json` for a clean verification without replacing local output. The validation workflow checks the same inventory, data counts, checksums, curation grades and exact spatial feed.
4. In the deploy preview check search, export, source links, EGFR protein comparisons, CPTAC phosphosites, RNA, single-cell and spatial summaries, simulated examples and old dataset links. Confirm CSP compliance and the absence of writable routes. Merge the tested revision after checks pass.
5. Check the live `/atlas-manifest.json`, its four assets and 26 data digests against the reviewed revision. Confirm the domain redirect and deep links. For recovery, republish the previous successful Netlify deploy and revert the release through a reviewed pull request. DNS and email settings stay in place.
