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

## Quest preview

The app displays **To the Bannock** (Quest row `65564`) from `src/data/quest-preview.json`.
The checked-in snapshot is bundled into the app, so development and builds can use it offline.
To refresh it from XIVAPI using the game version and schema pinned in the importer, run:

```bash
npm run data -- fetch:quest
```

The command validates the row before replacing the snapshot. Review any changes to the JSON before committing them.

## Bard quest collection

The app also bundles 18 Bard quests in reviewed questline order. To regenerate the collection from its pinned XIVAPI snapshot, run:

```bash
npm run data -- fetch:bard
```

The importer validates every expected row before replacing `src/data/bard-job-quests.json`.

## A Realm Reborn 2.0 main scenario

Choose a starting city to see its opening quests and the quests reachable afterward.
The list includes the later Grand Company alternatives in quest order.
The bundle stores each of the 210 quest rows once, including rows shared across cities.
To refresh the quest names and levels from the pinned XIVAPI version, run:

```bash
npm run data -- fetch:arr
```

The importer uses the reviewed patch 2.0 quest links and replaces the snapshot after every batch passes validation.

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

The check compares named Quest rows at the target pins with the catalog at each distinct bundled baseline. It reports added and removed row IDs, changes to prerequisite row IDs, and changes to how those prerequisites are combined. It also compares the currently tracked Bard and ARR quest names and levels, local collection order, and metadata.

Catalog discoveries identify tracked collections or suggest possible placement based on direct prerequisite links to tracked quests. Additions with no such links are marked unassigned. ARR route links and collection membership come from reviewed local definitions. Edit those definitions to incorporate approved discoveries, then run check again to review the resulting rebuild.

Apply writes only the rebuilt snapshots shown by the approved plan. A missing expected row blocks its collection. A failed API request stops the entire plan before any write.

Run the offline regression checks with `npm run test:data`. They exercise ARR starting-city routes and the patch review, failure, and retry workflow with isolated snapshots.
