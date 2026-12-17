# 🪔 Yojana Saathi (योजना साथी): government schemes in your language

**BharatGen Embeddathon 2026 · Problem: Government schemes finder**

**Result:** when the citizen's language differs from the scheme's, Param 2 puts a correct scheme in the top 3 for **100%** of queries; keyword search manages **12%**. (51 queries, 12 languages + Hinglish; [evaluation](evaluation/RESULTS.md))

Millions of Indians miss out on welfare schemes they qualify for. The information exists, but it is written in English or in one state's language, full of official terms, and spread over hundreds of portals. Yojana Saathi lets a citizen **describe their situation in their own words, in any Indian language**. It shows the schemes that fit, even when the scheme text is in a different language.

> A Punjabi daily-wage worker types *"ਮੈਂ ਦਿਹਾੜੀ ਮਜ਼ਦੂਰ ਹਾਂ, ਬੁਢਾਪੇ ਲਈ ਪੈਨਸ਼ਨ ਚਾਹੀਦੀ ਹੈ"* and gets PM Shram Yogi Maan-dhan and Atal Pension Yojana, matched against Hindi and English text. A Hindi speaker in Tamil Nadu can find a Tamil-only state scheme.

**Param 2 Embedding is the only AI model in the product.** No LLM, no re-ranker, no translation, speech or other embedding model. Every word on screen was written by a person. The model only decides *which* text to show.

## What it does

**For whom:** rural and low-income citizens (farmers, workers, women, students, senior citizens) and the CSC operators, ASHA and anganwadi workers and NGO volunteers who help them find schemes.

- **Search by meaning, across languages:** type in any Indian language (12 tested) or English. Romanised Hindi/Hinglish works too.
- **Shows the matched passage in its original language,** with a "Cross-lingual" tag when the match crossed a language boundary, plus the English benefit and eligibility line and a link to the official portal.
- **Confidence labels** (Strong, Good, Possible) and an "add more detail" hint when the best match is weak. The 0.48 floor was set on our evaluation set: out-of-scope queries peak at 0.42, real ones start at 0.53. Labels show topical fit, not certainty.
- **Filters:** All/Central/State tabs, a state picker (state schemes from other states are hidden) and category chips. These are plain rules, not a model.
- **Similar schemes:** "more like this" from stored vectors, with **zero extra model calls**.
- **Share on WhatsApp,** so a volunteer or CSC operator can forward the result to the family.
- **All schemes** view to browse everything in the index, and an **Updates** card listing the newest schemes in the index.
- **Interface language:** English, Hindi, Tamil, Bengali, Marathi or Telugu. The UI text is fixed, hand-written translation, not a model.
- Script detection (Devanagari, Tamil, Bengali and others) uses **Unicode ranges**, a rule rather than a model.

## Every model call the product makes

| # | Where | When | Request | Notes |
|---|---|---|---|---|
| 1 | `src/scripts/server.ps1` → `/api/embed` (local) or `src/api/embed.js` (Vercel) | Once per **new** search query | `POST {PARAM_API_URL}` (`/v1/embeddings`), `{"model":"param2-embedding","input":["<query>"]}` | Repeat queries are served from the server cache and the browser `sessionStorage`, with 0 calls |
| 2 | `src/scripts/build_index.ps1` | Offline, once, when the dataset changes | Same endpoint, batches of 48 passages | Vectors are cached by SHA-1 in `src/data/embed_cache.json`, so a rebuild only embeds changed text |
| 3 | `evaluation/run_eval.ps1` | Offline evaluation only | Same endpoint, batch of eval queries | Cached in `evaluation/query_vectors.json` |

There are no other network calls to any model. Ranking is cosine similarity computed in the browser (`src/web/app.js` → `rank()`).

## How it works

```
 citizen text (any language)
        │  1 call
        ▼
 Param 2 Embedding  ──►  2048-d query vector
                                │ cosine similarity (browser, ~5 ms)
                                ▼
  index.json: one vector per (scheme × language) passage, int8-quantised
                                │ best passage per scheme → rank → filters
                                ▼
        top schemes + matched passage + official link
```

- **Dataset (`src/data/schemes.json`):** 80 central and state schemes, 160 passages. Each scheme has an English description plus one or more descriptions in Hindi, Telugu, Tamil, Bengali, Malayalam, Odia, Punjabi, Gujarati, Marathi, Kannada or Assamese (hi, te, ta, bn, ml, or, pa, gu, mr, kn, as). State schemes are written in the state's language, which is what makes cross-lingual search necessary. The content is summarised in plain language from official public sources ([myScheme.gov.in](https://www.myscheme.gov.in) and ministry and state portals). Users should confirm details on the linked official site.
- **Index:** each passage is embedded once. Vectors are L2-normalised and stored as int8 with a per-vector scale, about 8× smaller than float JSON with no measurable change in ranking.
- **Scoring:** a scheme's score is its best-matching passage in any language (max-pooling), so a Tamil-only scheme competes fairly with ones that have a Hindi description.

## Evaluation

See **[evaluation/RESULTS.md](evaluation/RESULTS.md)**, generated by `evaluation/run_eval.ps1` from `evaluation/queries.json`. It covers hand-written citizen-style queries in many languages, including Hinglish and out-of-scope queries, and compares Param 2 Embedding with a no-AI keyword-overlap baseline. It reports Hit@1, Hit@3, Hit@5 and MRR, broken down for cross-lingual and same-language queries and by query language, plus the similarity distributions used to set the confidence thresholds.

**Headline results** (54 hand-written citizen-style queries in 12 languages plus romanised Hindi and Tamil, 3 of them out of scope; Hit@K = an expected scheme appears in the top K):

| Method | Subset | Hit@1 | Hit@3 | MRR |
|---|---|---|---|---|
| **Param 2 Embedding** | All in-scope (51) | **76%** | **100%** | **0.879** |
| **Param 2 Embedding** | Cross-lingual only (25) | **72%** | **100%** | **0.853** |
| Keyword overlap (no AI) | All in-scope (51) | 41% | 49% | 0.488 |
| Keyword overlap (no AI) | Cross-lingual only (25) | 8% | 12% | 0.158 |

- Every in-scope query has a correct scheme in the **top 3**. When the query and the scheme text are in different languages, keyword search almost always fails (12% Hit@3) and Param 2 still gets 100%.
- **Out-of-scope queries** (cricket score, pizza, weather) peak at 0.42 similarity, below the app's 0.48 floor, so they get "add more detail" instead of fake results. Real queries start at 0.53.
- 9 of the 12 top-1 misses are another state's version of the same benefit (e.g. Kerala KASP for a Hindi hospital query). The correct scheme is still #2 or #3, and setting your State filter removes other states' schemes.
- The weak spots are romanised text and Bengali/Odia Hit@1 (a correct scheme still ranks #2). See the per-language table.

## Run it (Windows, nothing to install)

Uses only Windows PowerShell 5.1, which is built into Windows.

```powershell
copy .env.example .env      # then put your BharatGen endpoint + key in .env
powershell -ExecutionPolicy Bypass -File src\scripts\build_index.ps1   # embeds the dataset → src\web\data\index.json
powershell -ExecutionPolicy Bypass -File src\scripts\server.ps1        # http://localhost:8787
powershell -ExecutionPolicy Bypass -File evaluation\run_eval.ps1        # writes evaluation\RESULTS.md
```

`src/web/data/index.json` is committed, so after cloning you only need `.env` and `server.ps1`.

**Deploy on Vercel:** import the repo, set the root directory to `src`, and set `PARAM_API_URL`, `PARAM_API_KEY` and `PARAM_MODEL` as environment variables. `src/vercel.json` serves static files from `web/`, and `api/embed.js` is the serverless twin of the local proxy. The API key always stays on the server.

## Project layout

```
src/
  web/            index.html · style.css · app.js · i18n.js · bg3d.js · data/index.json   (the product)
  api/embed.js    Vercel serverless proxy to Param 2 Embedding
  scripts/        lib.ps1 (API client + C# vector math) · build_index.ps1 · server.ps1
  data/           schemes.json (dataset) · embed_cache.json
  vercel.json     Vercel config (root directory: src)
evaluation/       queries.json · run_eval.ps1 · RESULTS.md
extra/            FORM_ANSWERS.md (submission form drafts)
```

## Limitations and next steps

- The dataset is a curated subset. Next would be ingesting the myScheme catalogue and every state portal, with passages per eligibility clause.
- There's no voice input yet. Speech-to-text would be a second model, which the rules don't allow. A future version could pair Param 2 with an approved ASR model.
- Romanised text in languages other than Hindi works less well than native script. See the per-language table in [evaluation/RESULTS.md](evaluation/RESULTS.md).

## Languages tested

**Queries tested (12 languages + 2 romanised forms):** Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese and English, plus romanised Hindi (Hinglish) and romanised Tamil. **Dataset passages:** English plus the same 11 Indian languages. Interface language: English, Hindi, Tamil, Bengali, Marathi and Telugu. Per-language scores are in [evaluation/RESULTS.md](evaluation/RESULTS.md).

## Credits

- Built for the BharatGen Embeddathon 2026 (Techfest, IIT Bombay) on **BharatGen Param 2 Embedding**.
- Scheme information comes from public Government of India and state government sources ([myScheme.gov.in](https://www.myscheme.gov.in) and ministry and state portals).
- [three.js](https://threejs.org) (MIT): the background spheres, loaded from the jsdelivr CDN.
- [Liquid Glass UI](https://liquidglass.onemorethink.dev) by onemorethink (MIT): the design inspiration; components were ported to vanilla JS.
- Code was written with AI coding assistance, which the rules allow. The product itself runs only Param 2 Embedding.
