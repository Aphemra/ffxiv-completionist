# FFXIV Completionist 2.0

An app for tracking quest and collection progress in Final Fantasy XIV.

## Local development

Use Node.js 24 or newer. From the project directory, run:

```bash
npm ci
npm run dev
```

Open the URL Vite prints. To build the app and check the data CLI:

```bash
npm run build
npm run data -- --help
```

## Quest completion

Check off quests in any collection. Progress is saved in the current browser by XIVAPI quest row ID, so the same quest stays checked across views and after a reload. The 2.0 app starts with fresh progress.

Quest snapshots live under `src/data/quests/`. Progress is stored separately from the bundled catalog.

The quest drawer includes reviewed starting NPCs and locations, prerequisites, and required duties where available. Currency and allied society reputation amounts come from pinned XIVAPI quest reward fields.

`src/data/quests/details.json` holds reviewed item rewards, reward choices, and unlocks keyed by quest row ID. Aether Current rewards include the zone they apply to and the source pins are recorded in the file. Item-granted unlocks can reference the corresponding reward item so the details view can display it once. The regular collection refresh updates gil and EXP; updates to reviewed details are maintained separately.

Quest lists show gil and base EXP as separate values. Imports calculate base EXP at the quest's listed level using its XIVAPI EXP factor and the pinned `ParamGrow` table. Character-specific scaling and bonuses can change what the game awards.

## Job and role quests

Job collections use job names as filenames, such as `src/data/quests/jobs/bard.json`. Role collections use expansion and role slugs, such as `src/data/quests/roles/dawntrail-tank.json`. To refresh a collection at its bundled XIVAPI pins, run:

```bash
npm run data -- fetch:job bard
npm run data -- fetch:role dawntrail-tank
```

`fetch:bard` is also available as an alias. Checked-in snapshots let the app use quest data offline.

## Class and side quests

Class snapshots use class names under `src/data/quests/classes/`. Side-quest snapshots use region names under `src/data/quests/side/`. Browse class quests by class and side quests by region.

```bash
npm run data -- fetch:class archer
npm run data -- fetch:side gridania-black-shroud
```

Snapshots keep XIVAPI quest row IDs, ordered collection membership, and prerequisite links. Class and side quests also carry expansion, starting zone where known, and feature-quest status independently of their collection. In a side-quest region, choose a named questline to browse it in order or return to the full regional list. Both views share the same quest completion state.

## Crafting, gathering, and delivery questlines

Class questlines live under `src/data/quests/crafting/` and `src/data/quests/gathering/`. Crystalline Mean, Studium, and Wachumeqimeqi questlines live under `src/data/quests/deliveries/`. Delivery branches retain their discipline where applicable, and each series stores its shared quests in one collection.

```bash
npm run data -- fetch:crafting carpenter
npm run data -- fetch:gathering fisher
npm run data -- fetch:delivery studium-shared
```

## Relics, allied societies, and side stories

Snapshots live under `src/data/quests/relics/`, `src/data/quests/societies/`, and `src/data/quests/side-stories/`. These collections retain reviewed links, plus seasonal and repeatable quest flags where applicable.

```bash
npm run data -- fetch:relic zodiac-weapons
npm run data -- fetch:society sylph
npm run data -- fetch:side-story crystal-tower
```

`npm run test:data` also checks catalog coverage and duplicate quest row IDs across all bundled collections.

## A Realm Reborn 2.0 main scenario

Choose a starting city to see its opening quests and the quests reachable afterward.
The list includes the later Grand Company alternatives in quest order.
The bundle stores each of the 210 quest rows once, including rows shared across cities.
To refresh the quest names and levels from the pinned XIVAPI version, run:

```bash
npm run data -- fetch:msq 2.0
```

The importer uses the reviewed patch 2.0 quest links and replaces `src/data/quests/msq/2.0.json` after every batch passes validation. `fetch:arr` is also available as an alias.

## Remaining main scenario

The other MSQ collections cover patches 2.1 through 7.56. The app groups them by expansion and patch. Each collection has its own pinned snapshot and participates in patch checks and targeted rebuilds.

```bash
npm run data -- fetch:msq 3.0
```

Patch membership, order, and links are based on the reviewed quest exports. The refresh updates quest names and levels from XIVAPI.

## Patch comparison

Check the latest XIVAPI snapshot, review the report, then apply its pins:

```bash
npm run data -- patch:check
npm run data -- patch:apply
```

The last successful check saves the exact pins and a fingerprint of the proposed rebuild in a local, Git-ignored file. Apply rechecks at those pins and requires the same plan. If the plan changes, run check again. For a specific snapshot, pass both canonical pins to check and apply:

```bash
npm run data -- patch:check "$patch_version" "$patch_schema"
npm run data -- patch:apply "$patch_version" "$patch_schema"
```

The check compares named Quest rows at the target pins with each distinct bundled baseline. It reports added and removed row IDs, prerequisite changes, and changes to how prerequisites are combined. It also compares tracked collection rows, their base rewards, order, and metadata.

The drawer review flags upstream changes to item rewards, currency and reputation, direct unlocks, quest starts, class and job requirements, duty references, and Aether Current grants. It also flags missing reviewed entries. Drawer comparisons use the independent source pins in `details.json`, so applying a collection rebuild does not clear a pending drawer review. The reported fields are upstream inputs. Curated details and unlocks still need review before editing the drawer snapshot.

Catalog discoveries identify tracked collections or suggest possible placement based on direct prerequisite links to tracked quests. Additions with no such links are marked unassigned. ARR route links and collection membership come from reviewed local definitions. Edit those definitions to incorporate approved discoveries, then run check again to review the resulting rebuild.

Apply writes only the rebuilt snapshots shown by the approved plan. A missing expected row blocks its collection. A failed API request stops the entire plan before any write.

Run the offline regression checks with `npm run test:data`. They exercise ARR starting-city routes and the patch review, failure, and retry workflow with isolated snapshots.
