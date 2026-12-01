import { useQuestProgress } from './QuestProgress';

interface QuestListRow {
  rowId: number;
  name: string;
  level: number;
  facets?: { startingZone?: string };
}

export function QuestList({ quests, showStartingZone = false }: {
  quests: readonly QuestListRow[];
  showStartingZone?: boolean;
}) {
  const { completed, setComplete } = useQuestProgress();
  const done = quests.filter(({ rowId }) => completed.has(rowId)).length;

  return (
    <>
      <p className="quest-progress-count">{done} of {quests.length} complete</p>
      <ol className="quest-list">
        {quests.map(({ rowId, name, level, facets }) => (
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
          </li>
        ))}
      </ol>
    </>
  );
}
