import { useQuestProgress } from './QuestProgress';

export interface QuestListRow {
  rowId: number;
  name: string;
  level: number;
  rewards: { gil: number; experience: number };
  facets?: { startingZone?: string };
}

const rewardFormat = new Intl.NumberFormat('en');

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
        {quests.map(({ rowId, name, level, rewards, facets }) => (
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
                <span className="quest-reward-values">
                  <span>{rewardFormat.format(rewards.gil)} gil</span>
                  <span>{rewardFormat.format(rewards.experience)} EXP</span>
                </span>
              </span>
            </label>
          </li>
        ))}
      </ol>
    </>
  );
}
