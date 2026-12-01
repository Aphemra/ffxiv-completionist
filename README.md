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

## Patch comparison

Check the latest XIVAPI snapshot, review the report, then apply its pins:

```bash
npm run data -- patch:check
npm run data -- patch:apply
```

The last successful check saves its exact version and schema in a local, Git-ignored file. Apply rechecks the collections at those pins. For a specific snapshot, pass both canonical pins explicitly:

```bash
npm run data -- patch:check "$patch_version" "$patch_schema"
npm run data -- patch:apply "$patch_version" "$patch_schema"
```

The comparison covers the currently tracked Bard and ARR quest names and levels, plus local collection order and metadata. Only collections with content changes are rebuilt. Each rebuilt snapshot records the pins used to generate it. ARR route links and collection membership come from reviewed local definitions. New upstream quests and upstream link changes require a separate discovery step. If an expected quest row is missing, the command fails before writing any snapshots.
