import { Suspense, use, useId, useState, type ReactNode } from 'react';
import { QuestList } from './QuestList';
import { useIncompleteOnly } from './QuestBrowseProgress';
import { loadQuestCategory } from './questCatalog';
import { questCompletionCounts, type IndexedCollection, type QuestListRow } from './questIndex';
import { journalCategories, type QuestBrowseTarget } from './questSearchIndex';
import { useQuestProgress } from './QuestProgress';
import type { QuestProfile } from './startingRoute';

interface QuestGroup {
  id: string;
  title: string;
  quests: readonly QuestListRow[];
}

function groupQuests(collection: IndexedCollection): QuestGroup[] {
  if (!collection.questlines?.length && collection.startingCities?.length) {
    const routes = collection.startingCities.map((city) => ({
      id: city,
      title: `${city} start`,
      quests: collection.quests.filter(({ startingCities }) =>
        startingCities?.length === 1 && startingCities[0] === city),
    }));
    return [...routes, {
      id: 'shared',
      title: 'Shared main scenario',
      quests: collection.quests.filter(({ startingCities }) => startingCities?.length !== 1),
    }].filter(({ quests }) => quests.length > 0);
  }

  if (!collection.questlines?.length) return [];
  const questsById = new Map(collection.quests.map((quest) => [quest.rowId, quest]));
  const groupedIds = new Set(collection.questlines.flatMap(({ rowIds }) => rowIds));
  const groups = collection.questlines.map(({ id, title, rowIds }) => ({
    id, title, quests: rowIds.map((rowId) => questsById.get(rowId)!),
  }));
  const ungrouped = collection.quests.filter(({ rowId }) => !groupedIds.has(rowId));
  if (ungrouped.length) groups.push({ id: 'other', title: 'Other quests', quests: ungrouped });
  return groups;
}

function JournalGroup({ title, eyebrow, description, quests, initialOpen, nested, children }: {
  title: string;
  eyebrow: string;
  description?: string;
  quests: readonly QuestListRow[];
  initialOpen: boolean;
  nested?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [visited, setVisited] = useState(initialOpen);
  const id = useId();
  const { completed } = useQuestProgress();
  const { done, total } = questCompletionCounts(quests, completed);
  const complete = total > 0 && done === total;
  const hideCompleted = useIncompleteOnly();
  if (hideCompleted && complete) return null;

  const Heading = nested ? 'h3' : 'h2';

  return (
    <section className={nested ? 'journal-subgroup' : 'journal-collection'} data-complete={complete}>
      <Heading className="journal-group-heading">
        <button type="button" className="journal-group-toggle" aria-expanded={open}
          aria-controls={id} onClick={() => {
            setVisited(true);
            setOpen((current) => !current);
          }}>
          <span className="journal-group-labels">
            <span className="journal-eyebrow">{eyebrow}</span>
            <span className="journal-group-title">{title}</span>
            {description && <span className="journal-group-description">{description}</span>}
          </span>
          <span className="journal-group-status">
            {total > 0 && <span className="quest-progress-count">{done} of {total} complete</span>}
          </span>
          <span className="journal-group-indicators">
            {complete && <span className="journal-complete-badge">Completed</span>}
            <span className="journal-chevron" aria-hidden="true" />
          </span>
        </button>
      </Heading>
      <div className="journal-disclosure" id={id} data-open={open} inert={!open}>
        <div className="journal-disclosure-clip">
          <div className="journal-group-body">{visited && children}</div>
        </div>
      </div>
    </section>
  );
}

function CollectionQuests({ collection, selection }: {
  collection: IndexedCollection;
  selection?: QuestBrowseTarget;
}) {
  const category = journalCategories.find(([id]) => id === collection.category)?.[1] ?? collection.category;
  const msq = collection.category === 'msq';
  const patch = collection.patch ?? '2.0';
  const expansion = collection.expansion ?? (msq ? 'A Realm Reborn' : undefined);
  const groups = groupQuests(collection);

  return (
    <JournalGroup title={collection.title}
      eyebrow={[expansion ?? collection.series, category].filter(Boolean).join(' · ')}
      description={msq ? `${expansion} main scenario quests introduced in Patch ${patch}.` : undefined}
      quests={collection.quests} initialOpen={Boolean(selection)}>
      {groups.length ? groups.map((group) => (
        <JournalGroup key={group.id} title={group.title}
          eyebrow={msq && collection.questlines?.length ? 'Quest range'
            : collection.startingCities?.length ? 'Quest route' : 'Questline'}
          quests={group.quests} nested
          initialOpen={group.id === (selection?.questlineId ?? selection?.startingCity ?? 'shared')}>
          <QuestList quests={group.quests} categoryLabel={category} showStartingZone />
        </JournalGroup>
      )) : <QuestList quests={collection.quests} categoryLabel={category} showStartingZone />}
    </JournalGroup>
  );
}

function CategoryCollections({ category, expansion, initialSelection, profile }: {
  profile: QuestProfile;
  category: string;
  expansion: string;
  initialSelection?: QuestBrowseTarget;
}) {
  const { collectionsById } = use(loadQuestCategory(category, profile));
  const collections = [...collectionsById.values()]
    .filter((entry) => category !== 'msq' || !expansion || (entry.expansion ?? 'A Realm Reborn') === expansion)
    .sort((a, b) => category === 'msq'
      ? (a.patch ?? '2.0').localeCompare(b.patch ?? '2.0', 'en', { numeric: true })
      : (a.series ?? '').localeCompare(b.series ?? '') || a.title.localeCompare(b.title));

  return collections.length ? collections.map((collection) => (
    <CollectionQuests key={collection.id} collection={collection}
      selection={initialSelection?.collectionId === collection.id ? initialSelection : undefined} />
  )) : <p>No collections are available for this selection.</p>;
}

export function JournalCollections({ category, expansion, initialSelection, profile }: {
  profile: QuestProfile;
  category: string;
  expansion: string;
  initialSelection?: QuestBrowseTarget;
}) {
  return (
    <section className="journal-browser" aria-label="Quest collections">
      <Suspense fallback={<p role="status">Loading collections.</p>}>
        <CategoryCollections key={category} category={category} expansion={expansion} profile={profile}
          initialSelection={initialSelection?.category === category ? initialSelection : undefined} />
        <p className="journal-all-hidden" role="status">All collections in this selection are complete. Select Show Completed to view them.</p>
      </Suspense>
    </section>
  );
}
