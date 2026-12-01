import { QuestRewardBadges, useQuestDetails } from './QuestDetails';
import { useQuestProgress } from './QuestProgress';

import type { QuestListRow } from './questIndex';

export type { QuestListRow } from './questIndex';

export function QuestList({ quests, showStartingZone = false, contextByRowId }: {
  quests: readonly QuestListRow[];
  showStartingZone?: boolean;
  contextByRowId?: ReadonlyMap<number, string>;
}) {
  const { completed, setComplete } = useQuestProgress();
  const { open } = useQuestDetails();
  const done = quests.filter(({ rowId }) => completed.has(rowId)).length;

  return (
    <>
      <p className="quest-progress-count">{done} of {quests.length} complete</p>
      <ol className="quest-list">
        {quests.map((quest) => {
          const { rowId, name, level, facets } = quest;
          return (
            <li key={rowId}>
              <label className="quest-completion">
                <input
                  type="checkbox"
                  checked={completed.has(rowId)}
                  onChange={(event) => setComplete(rowId, event.currentTarget.checked)}
                />
                <span>
                  {name} · Level {level}
                  {showStartingZone && facets?.startingZone && ` · ${facets.startingZone}`}
                </span>
              </label>
              {contextByRowId?.get(rowId) && <p className="quest-search-context">{contextByRowId.get(rowId)}</p>}
              <button type="button" className="quest-details-button" aria-haspopup="dialog" onClick={(event) => open(quest, event.currentTarget)} aria-label={`Details for ${name}`}>Details</button>
              <QuestRewardBadges quest={quest} />
            </li>
          );
        })}
      </ol>
    </>
  );
}
