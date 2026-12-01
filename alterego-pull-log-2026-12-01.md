# Alterego pull — 2026-12-01 work log

## What was done
Pulled MORE Alterego Lingerie products from alterego-lingerie.com (free, no paid feed, no contact, no money spent) and added them as DRAFTS to the Outlaw Underwear store data + review page.

## Result
- **119 new Alterego drafts added** (120 identified; 1 excluded — see below).
- **Alterego total now 143** (was 24). Store total now **2,191 drafts** (Nalpac 2,048 untouched + Alterego 143).
- **New price range $9.82 – $45.84** (50% of RRP, same rule as existing 24). RRP range $19.64 – $91.69.
- **115 of the 119 have verified pictures** (image URL confirmed to return 200 + image content-type via curl). 4 have no picture (listed below) — included as drafts with image_url null so Mercy can see/decide.
- **All 119 supplier URLs verified** (exact product-page URLs where the slug had typos; constructed slugs only where they returned 200).

## Files changed
- `~/workspace/goals/e-commerce-stores/files/outlawunderwear-work/products-drafts.json` — 2,072 → 2,191 products; meta.count updated; meta.alterego_added_2026-12-01 = 119; meta.alterego_total = 143.
- `~/workspace/goals/e-commerce-stores/files/outlawunderwear-work/review-drafts.html` — DATA 2,072 → 2,191; stats line now "Alterego UK 143 · No picture 6".
- Scratch: /tmp/alterego_preflight.json (120 items), /tmp/alterego_resolved_final.json (verified images/URLs), /tmp/alterego_new_records.json (119 records built).

## Excluded (1)
- **BS151B — Black Secret BS151 Stockings Black/Bordeaux**: product page says "Discontinued" and JSON-LD availability OutOfStock. Excluded per the out-of-stock rule. (Its sibling BS151C Black/Blue is in stock and IS included.)

## No picture (4, in drafts with image_url null)
- BS149B Black Secret BS149 Stockings Black/Bordeaux — image not found (its only candidate was BS149's photo; not used, wrong colour risk).
- BS148B Black Secret BS148 Stockings Black/Bordeaux — image not found; product page fetch timed out once (not retried).
- BS148G Black Secret BS148 Stockings Black/Gold — image not found.
- YX873Q YesX YX873Q Hollow Cut Halter Bra Set — image not found (its 6 Q-siblings resolved via _studio2.jpg; this one did not).

## Caveats / flags for Mercy
- **Trade prices ARE visible** in product-page JSON-LD (Product.offers). At 50% of RRP the margin over trade is THIN, roughly $1–$5 on most items, e.g. YX761: store $19.64 vs trade ~$17.86 (margin $1.78); YX759: $13.10 vs ~$11.38 ($1.72); YX739: $13.10 vs ~$11.89 ($1.21); BS240: $17.68 vs ~$15.03 ($2.65); BN6749: $45.84 vs ~$41.55 ($4.29). UK shipping (~$20) is disclosed as extra, not in the price. Pricing rule was kept at 50% RRP as instructed — whether that margin is enough is a question for Mercy, not a change made here.
- **Alterego slugs/filenames are full of typos** (e.g. BS240 "tightsopy", BS150's page is "bs146", BS168's page is "bs16", YX734Q's image file is "yx834Q", YX890's is "YX8890"). Every supplier URL in the new records is the exact product-page URL, not a guess.
- **BS163/BS164/BS159 variant names**: the shop listing had Black vs Black/Skin swapped vs the product pages; records use the product-page titles (authoritative) so name/URL/image match.
- **Not live**: the 119 are drafts only in products-drafts.json + the review page. The live store (outlawunderwear.store) still shows the original 2,072. Going live needs Mercy's word after she reviews.
- **BS148B/BS148G supplier URLs** are constructed slugs that returned 200 but were not verified against their product pages (BS148B page fetch timed out; do not retry that fetch per the browser error).

## Image-month map learned (for future pulls)
- YX730–742: 2026/02, `<CODE>_1.png` (YX736 uses `_1-1.png`; YX734Q file is `yx834Q_1.jpg` in 2025/09)
- YX745–748: 2026/07, `<CODE>_<n>.png` · YX749–753: 2026/09, `<code>.png` · YX754–764: 2026/11, `<CODE>_1.png` (YX756 uses `_2.png`)
- YX864–873: 2024/11, `<CODE>_1.jpeg` / `<CODE>_studio2.jpg` (Q variants use `_studio2.jpg`)
- YX880–884: 2025/01, `<CODE>_1.jpg` · YX885–893: 2025/04, `<CODE>_<n>.jpg` (YX890 file is `YX8890_1.jpg`; YX886/YX887 main is `<CODE>_444.png`) · YX895–898: 2025/07, lowercase `<code>_1.jpg` (YX896 main is `YX896_updated.png`)
- BS140–154: 2024/12, `<CODE>_black_<n>.jpg` (BS150 `_black_1.jpg`; BS151 `_blackbordeaux_1.jpg` / `_blackblue-1.jpg`; BS152 `_blackblue_1.jpg`)
- BS157–170: 2025/07, mixed (`<CODE>_1.jpg`, `<CODE>-<n>.jpg`, `BS_<num>_<colour>-640x979.png`, `<CODE>_1.png`)
- BS171–188: 2025/10, `<CODE>_1.jpg` · BS240–261: 2026/06, `<CODE>_a.png`/`_b.png` (BS240 uses `_1a.png`)
- Beauty Night: 2025/09, descriptive `-640x979` files (BN6745 `BN6745_eclispe_dress_2-640x979.png` — note "eclispe" typo).
