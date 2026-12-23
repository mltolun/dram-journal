# Catalogue audit vs Distilld — 2026-12-23

Read-only audit. Detail log: `/tmp/dj-catalogue-audit.jsonl` · flagged rows CSV: `/tmp/dj-catalogue-audit.csv`

## Catalogue size & provenance
- Rows: **5711**
- flavor_method: llm-only=4365, web-research=1346
- `llm-only` rows have unsourced LLM-guessed profiles — treat their scores as unverified.

## Internal integrity
- Missing values: region=1291, age=2653, country=7, photo_url=8, nose=5, palate=5, distillery=6
- Literal `"null"` strings: none
- Score nulls: none
- Type values outside [scotch, irish, bourbon, japanese, other]: **0**
(none)
- ABV unparsable or outside 35–75%: **4**; odd format (no % / 2 decimals): **24**
- Ole Smoky Salty Caramel — abv="30%"
- Ole Smoky Peanut Butter — abv="30%"
- Lyre's American Malt — abv="0%"
- Jameson Orange — abv="30%"
- Country↔type conflicts (scotch≠Scotland, irish≠Ireland, japanese≠Japan, bourbon≠United States): **0**
(none)
- Countries: Scotland=4050, United States=458, Ireland=430, Japan=154, United Kingdom=112, France=86, Netherlands=46, Canada=43, Sweden=42, India=35, Belgium=34, Germany=32, Taiwan=29, Wales=26, Australia=18, Finland=17, Denmark=14, New Zealand=14, Romania=13, Spain=10, Switzerland=9, Israel=9, China=7, (missing)=7, Italy=4, South Korea=3, South Africa=2, Thailand=2, Mexico=2, Czech Republic=2, Iceland=1

### Duplicates
- Exact name+distillery groups: **1** · name-only groups: **2** · same Distilld photo-id groups: **0**
- samaroli diamond blended malt|samaroli: Samaroli Diamond blended malt [age=null abv=40% photo=7022 id=48c42aa1…]  vs  Samaroli Diamond Blended Malt [age=null abv=45% photo=3648 id=5767fe00…]

## Distilld comparison (5250 of 5711 rows compared)
- Outcomes: compared=5250, no-page=326, title-mismatch=112, expression-mismatch=23
- Rows with ≥1 fact mismatch (country/region/distillery/age/ABV): **482**
- Country granularity (Scotland/Wales vs United Kingdom): **2** — not an error, pick one convention
- Distilld states an age the catalogue lacks: **5** · region likewise: **1203**
- Douglas Laing 's The Epicurean (https://distilld.io/whisky/douglas-laing-s-the-epicurean-3664)
  region: catalogue=Islands distilld=Lowland
- Fercullen 8 years Whiskey (https://distilld.io/whisky/fercullen-8-years-whiskey-2112)
  distillery: catalogue=Fercullen distilld=The Powerscourt Distillery
- The Whistler 9 years Finish Single Cask (https://distilld.io/whisky/the-whistler-9-years-finish-single-cask-5177)
  distillery: catalogue=The Whistler distilld=Boann
- The English Co. Smokey (https://distilld.io/whisky/the-english-co-smokey-8759)
  distillery: catalogue=The English Co. distilld=The English Whisky Co.
- Bain's Cape Mountain (https://distilld.io/whisky/bains-cape-mountain-2221)
  distillery: catalogue=Bain's distilld=James Sedgwick
- Makers Mark 101 (https://distilld.io/whisky/makers-mark-101-3032)
  region: catalogue=Bourbon distilld=Kentucky
  distillery: catalogue=Makers Mark distilld=Maker's Mark
- Mitchell&Son Green Spot Léoville Barton (https://distilld.io/whisky/mitchell-son-green-spot-leoville-barton-3942)
  distillery: catalogue=Mitchell&Son distilld=Midleton
- Kyrö Company Kyro Malt (https://distilld.io/whisky/kyro-company-kyro-malt-8379)
  distillery: catalogue=Kyrö Company distilld=Kyrö
- Kilkerran Heavily Peated Batch 4 (https://distilld.io/whisky/kilkerran-heavily-peated-batch-4-5148)
  distillery: catalogue=Kilkerran distilld=Glengyle
- Kujira 24 years Ryukyu (https://distilld.io/whisky/kujira-24-years-ryukyu-7112)
  distillery: catalogue=Kujira distilld=Masahiro Shuzo
- Finlaggan Eilean Mor (https://distilld.io/whisky/finlaggan-eilean-mor-2530)
  region: catalogue=Speyside distilld=Islay
- Millstone Special No.19 Peated Amarone Cask (https://distilld.io/whisky/millstone-special-no19-peated-amarone-cask-4329)
  distillery: catalogue=Millstone distilld=Zuidam
- Green Spot 12 years (https://distilld.io/whisky/green-spot-12-years-5311)
  distillery: catalogue=Green Spot distilld=Midleton
- The Whisky Agency Various 43 years Speyside Region (https://distilld.io/whisky/the-whisky-agency-various-43-years-speyside-region-5482)
  region: catalogue=Islay distilld=Speyside
- Robert Burns (Arran) 20 years White Stag Second Release (https://distilld.io/whisky/robert-burns-arran-20-years-white-stag-second-release-9524)
  distillery: catalogue=Robert Burns (Arran) distilld=Arran
- Ledaig 17 years Seasons Autumn (https://distilld.io/whisky/ledaig-17-years-seasons-autumn-7527)
  distillery: catalogue=Ledaig distilld=Tobermory
- Ledaig 10 years Single Malt (https://distilld.io/whisky/ledaig-10-years-single-malt-124)
  distillery: catalogue=Ledaig distilld=Tobermory
- Octomore 5 years /2_140 (https://distilld.io/whisky/octomore-5-years-2-140-9235)
  distillery: catalogue=Octomore distilld=Bruichladdich
- The Whistler 9 years Premier Cru Bordeaux Finish Single Cask (https://distilld.io/whisky/the-whistler-9-years-premier-cru-bordeaux-finish-single-cask-3059)
  distillery: catalogue=The Whistler distilld=Boann
- Singleton of Dufftown 12 years (https://distilld.io/whisky/singleton-of-dufftown-12-years-211)
  distillery: catalogue=Singleton of Dufftown distilld=Dufftown
- Fercullen 10 years Single (https://distilld.io/whisky/fercullen-10-years-single-2124)
  distillery: catalogue=Fercullen distilld=The Powerscourt Distillery
- Indri Trini Three Wood Indian Single Malt (https://distilld.io/whisky/indri-trini-three-wood-indian-single-malt-5197)
  distillery: catalogue=Indri distilld=Piccadily Distillery
- The English Co. Smokey Virgin Oak Cask bottled (https://distilld.io/whisky/the-english-co-smokey-virgin-oak-cask-bottled-8758)
  distillery: catalogue=The English Co. distilld=The English Whisky Co.
- Blanton's Straight from the Barrel 385 (https://distilld.io/whisky/blantons-straight-from-the-barrel-385-4992)
  region: catalogue=Bourbon distilld=Kentucky
  distillery: catalogue=Blanton's distilld=Buffalo Trace
- Hunter Laing Singleton of Dufftown 44 years (https://distilld.io/whisky/hunter-laing-singleton-of-dufftown-44-years-855)
  distillery: catalogue=Singleton of Dufftown distilld=Dufftown
- Armorik Triagoz Single Malt (https://distilld.io/whisky/armorik-triagoz-single-malt-4013)
  distillery: catalogue=Armorik distilld=Warenghem
- Millstone Whisky 4 years 2014 (https://distilld.io/whisky/millstone-whisky-4-years-2014-8463)
  distillery: catalogue=Millstone Whisky distilld=Zuidam
- Millstone 10 years Single Malt French Oak (https://distilld.io/whisky/millstone-10-years-single-malt-french-oak-3380)
  distillery: catalogue=Millstone distilld=Zuidam
- Fujimi 7 years The Virtues of the Samurai (https://distilld.io/whisky/fujimi-7-years-the-virtues-of-the-samurai-2895)
  distillery: catalogue=Fujimi distilld=Fuji
- Judas Priest (Whisky) Invincible Shield (https://distilld.io/whisky/judas-priest-whisky-invincible-shield-9402)
  distillery: catalogue=Judas Priest (Whisky) distilld=St. Kilian
- Douglas Laing The Epicurean Small Batch Release (https://distilld.io/whisky/douglas-laing-the-epicurean-small-batch-release-7290)
  region: catalogue=Islands distilld=Lowland
- Yellowstone Select (https://distilld.io/whisky/yellowstone-select-1783)
  distillery: catalogue=Yellowstone distilld=Limestone Branch
- Ballechin Bordeaux Cask Matured (https://distilld.io/whisky/ballechin-bordeaux-cask-matured-4983)
  distillery: catalogue=Ballechin distilld=Edradour
- Octomore 5 years (https://distilld.io/whisky/octomore-5-years-5803)
  distillery: catalogue=Octomore distilld=Bruichladdich
- Millstone 4 years Special No33 Amontillado Cask (https://distilld.io/whisky/millstone-4-years-special-no33-amontillado-cask-9163)
  distillery: catalogue=Millstone distilld=Zuidam
- Indri Agneya (https://distilld.io/whisky/indri-agneya-9490)
  distillery: catalogue=Indri distilld=Piccadily Distillery
- Turntable Spirits Track 02 Firestarter (https://distilld.io/whisky/turntable-spirits-track-02-firestarter-8791)
  country: catalogue=Netherlands distilld=Scotland
- Moon Import Longrow 17 years (https://distilld.io/whisky/moon-import-longrow-17-years-1411)
  distillery: catalogue=Longrow distilld=Springbank
- Longmorn 11 years Red Cabernet Franc Cask Finish (https://distilld.io/whisky/longmorn-11-years-red-cabernet-franc-cask-finish-8741)
  region: catalogue=Speyside distilld=Campbeltown
  distillery: catalogue=Longmorn distilld=Springbank
- The Coopers Choice 9 years Highland Park The Golden Cut Malaga Cask (https://distilld.io/whisky/the-coopers-choice-9-years-highland-park-the-golden-cut-malaga-cask-9214)
  country: catalogue=United States distilld=Scotland
  region: catalogue=Kentucky distilld=Island
  distillery: catalogue=The Coopers Choice distilld=Highland Park
… and 442 more (see CSV/log)

### Fact mismatches by kind
- country: 27 · region: 75 · distillery: 419 · age: 0 · abv: 0

## Flavour-profile flags (heuristic, no LLM)
Rows flagged: **350** (of which `llm-only`: 199). Flags mean "Distilld tags/bars/description contradict the stored score" — review, then re-score those rows with `assess-catalogue-distilld.js`.
- Highland Park 30 years Vintage [web-research] Mild bar 88% (light pole) but cuerpo=4
- Jura The Road [web-research] Smooth bar 83% but especiado=4
- George T Stagg 15 years [web-research] Mild bar 74% (light pole) but cuerpo=5
- Bruichladdich 32 years [llm-only] Mild bar 70% (light pole) but cuerpo=4
- Glengoyne 10 years Single Malt [llm-only] smoke/peat in description but ahumado=1
- Bowmore 100 Degrees Proof [web-research] Mild bar 88% (light pole) but cuerpo=4
- Rosebank 21 years [web-research] Mild bar 72% (light pole) but cuerpo=4
- Ballantine's Finest [web-research] Peaty tag but ahumado=1
- Ledaig 10 years Single Malt [web-research] Mild bar 75% (light pole) but cuerpo=4
- Canadian Club 12 years Classic [llm-only] Peaty tag but ahumado=1
- Glenallachie 12 years [web-research] Mild bar 70% (light pole) but cuerpo=4
- Bowmore 15 years Darkest [web-research] Mild bar 75% (light pole) but cuerpo=4
- Singleton of Dufftown 12 years [web-research] Mild bar 74% (light pole) but cuerpo=4
- Mortlach Rare Old [web-research] Mild bar 80% (light pole) but cuerpo=4
- Lagavulin 8 years [llm-only] Mild bar 73% (light pole) but cuerpo=4
- Glenfarclas The Family Casks 1960 [llm-only] Mild bar 74% (light pole) but cuerpo=5
- Wolfburn Langskip [web-research] Mild bar 70% (light pole) but cuerpo=4
- Ardbeg Ardbog [llm-only] Mild bar 80% (light pole) but cuerpo=4
- Octomore 5 years [llm-only] Mild bar 87% (light pole) but cuerpo=4
- Scarabus Islay Single Malt [web-research] Mild bar 80% (light pole) but cuerpo=4
- Longmorn 23 years Single Malt [web-research] Mild bar 77% (light pole) but cuerpo=4
- Laphroaig Brodir Port Wood Final Batch [llm-only] Mild bar 100% (light pole) but cuerpo=4
- Glenkinchie 12 years Single Malt [web-research] Peaty tag but ahumado=1
- Ole Smoky Salty Caramel [llm-only] smoke/peat in description but ahumado=0
- Redbreast 12 years Cask Strength [llm-only] Mild bar 77% (light pole) but cuerpo=4
- Dalmore 18 years The Single Malt [llm-only] Mild bar 88% (light pole) but cuerpo=4
- Nikka Super Rare Old [llm-only] Fruity tag but frutado=0; honey/sweet/caramel in description but dulzor=0; Spicy bar 96% but especiado=0
- Balvenie 12 years The Sweet Toast Of American Oak [llm-only] Peaty tag but ahumado=1
- Michter's US*1 Small Batch [llm-only] Peaty tag but ahumado=1
- E.H. Taylor Small Batch [web-research] Mild bar 74% (light pole) but cuerpo=4
- Nikka From the Barrel [web-research] Mild bar 76% (light pole) but cuerpo=5
- Glenlivet 21 years [web-research] Mild bar 90% (light pole) but cuerpo=4
- Dewar's 12 years [web-research] smoke/peat in description but ahumado=1
- Bunnahabhain Eirigh Na Greine [llm-only] Mild bar 79% (light pole) but cuerpo=4
- Bowmore 23 years Port Matured [web-research] Mild bar 83% (light pole) but cuerpo=4
- Aberlour 100 Proof [llm-only] Mild bar 76% (light pole) but cuerpo=4
- Dimple Golden Selection [llm-only] Peaty tag but ahumado=1
- Starward Two Fold [llm-only] Spicy tag but especiado=1
- Glenallachie 11 years Premier Cru Classé Finish [web-research] smoke/peat in description but ahumado=0
- Amrut 10 years Greedy Angels Peated Sherry Finish [web-research] Mild bar 76% (light pole) but cuerpo=5
… and 310 more (see CSV/log)

## Suggested fix order
1. Resolve exact duplicates (keep one id, repoint user whiskies — check references first).
2. Normalise literal `"null"` countries and the odd type value(s); enforce the type enum.
3. For fact mismatches: trust Distilld (it's the original source) — patch country/region/age/abv/distillery, snapshot first.
4. Backfill missing age/region from Distilld where its verdict is missing-in-catalogue.
5. Re-score profile-flagged rows from Distilld (assess script), llm-only first.
6. Decide one country convention for UK constituents.
