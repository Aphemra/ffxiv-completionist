import { QuestRewardBadges, useQuestDetails } from './QuestDetails';
import { useQuestProgress } from './QuestProgress';
import { useIncompleteOnly } from './QuestBrowseProgress';

import { isQuestCompleted, isQuestTrackable, type QuestListRow } from './questIndex';
import type { QuestBrowseLink, QuestBrowseTarget } from './questSearchIndex';

export type { QuestListRow } from './questIndex';

export function QuestList({
  quests, showStartingZone = false, contextByRowId, categoryLabel, browseLinksByRowId, matchesByRowId, onBrowse,
}: {
  quests: readonly QuestListRow[];
  showStartingZone?: boolean;
  contextByRowId?: ReadonlyMap<number, string>;
  categoryLabel?: string;
  browseLinksByRowId?: ReadonlyMap<number, QuestBrowseLink[]>;
  matchesByRowId?: ReadonlyMap<number, string[]>;
  onBrowse?: (target: QuestBrowseTarget) => void;
}) {
  const { completed, setComplete } = useQuestProgress();
  const { open, index } = useQuestDetails();
  const incompleteOnly = useIncompleteOnly();
  const visibleQuests = incompleteOnly ? quests.filter((quest) => !isQuestCompleted(quest, completed)) : quests;

  return (
    <>
      {incompleteOnly && !visibleQuests.length && <p>No incomplete quests in this collection.</p>}
      <ol className="quest-list" role="list">
        {visibleQuests.map((quest) => {
          const { rowId, name, level, facets } = quest;
          const zone = index?.[rowId]?.start?.location?.zone ?? facets?.startingZone;
          const browseLinks = browseLinksByRowId?.get(rowId) ?? [];
          const context = contextByRowId?.get(rowId)?.split(' · ')
            .filter((part) => !browseLinks.some(({ label }) => label === part)).join(' · ');
          const trackable = isQuestTrackable(quest);
          const checked = isQuestCompleted(quest, completed);
          return (
            <li className="journal-quest-card" key={rowId} data-completed={checked} data-repeatable={!trackable}>
              {trackable ? <input className="quest-row-checkbox" type="checkbox" checked={checked}
                aria-label={`Completion for ${name}`}
                onChange={(event) => setComplete(rowId, event.currentTarget.checked)} /> : <span aria-hidden="true" />}
              <div className="quest-row-content">
                {onBrowse && browseLinks.length > 0 && (
                  <div className="quest-result-path" role="group" aria-label={`Browse collections for ${name}`}>
                    {browseLinks.map(({ label, target }) => (
                      <button key={label + ':' + (target.questlineId ?? target.collectionId)} type="button"
                        onClick={() => onBrowse(target)}>{label}</button>
                    ))}
                  </div>
                )}
                <button type="button" className="quest-title-button" aria-haspopup="dialog"
                  onClick={(event) => open(quest, event.currentTarget)} aria-label={`Details for ${name}`}>{name}</button>
                <p className="quest-search-context">{[
                  `Level ${level}`, categoryLabel, context, showStartingZone && zone,
                ].filter(Boolean).join(' · ')}</p>
                {matchesByRowId?.get(rowId)?.map((match) => (
                  <p className="quest-search-match" key={match}>{match}</p>
                ))}
                <QuestRewardBadges quest={quest} />
              </div>
              {checked && <span className="journal-complete-badge">Completed</span>}
              {!trackable && <span className="journal-complete-badge quest-repeatable-badge">Repeatable</span>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
