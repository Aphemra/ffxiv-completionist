import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import detailsUrl from './data/quests/details.json?url';
import type { QuestListRow } from './QuestList';

interface RewardItem {
  itemId: string;
  itemName: string;
  quantity: number | null;
  quality?: string;
  stainId?: string;
  stainName?: string;
}

interface Unlock {
  id: string;
  type: string;
  name: string;
  details?: string;
  rewardItemId?: string;
}

interface QuestDetails {
  items?: RewardItem[];
  choices?: RewardItem[];
  unlocks?: Unlock[];
}

type DetailsIndex = Record<string, QuestDetails>;

const DetailsContext = createContext<{
  index: DetailsIndex | null;
  open: (quest: QuestListRow) => void;
} | null>(null);

const number = new Intl.NumberFormat('en');

function unlockType(type: string) {
  return type === 'aether-current' ? 'Aether Current' : type.replaceAll('-', ' ');
}

function ItemRewards({ title, items, unlocks }: {
  title: string;
  items: RewardItem[];
  unlocks: Unlock[];
}) {
  if (!items.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {items.map((item, index) => (
          <li key={index}>
            {item.itemName}{item.quantity !== null && ` ×${item.quantity}`}
            {item.quality === 'high-quality' && ' · HQ'}
            {item.stainId && item.stainName && ` · ${item.stainName}`}
            {unlocks.filter((unlock) => unlock.rewardItemId === item.itemId).map((unlock) => (
              <span key={unlock.id}> · Unlocks {unlockType(unlock.type)}
                {unlock.name !== item.itemName && ` (${unlock.name})`}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QuestDetailsProvider({ children }: { children: ReactNode }) {
  const [index, setIndex] = useState<DetailsIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [quest, setQuest] = useState<QuestListRow | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(detailsUrl, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Quest details request failed.');
        const data: { byRowId: DetailsIndex } = await response.json();
        if (!controller.signal.aborted) setIndex(data.byRowId);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const panel = dialog.current;
    if (quest && panel && !panel.open) panel.showModal();
  }, [quest]);

  const details = quest ? index?.[quest.rowId] : undefined;
  const items = details?.items ?? [];
  const choices = details?.choices ?? [];
  const unlocks = details?.unlocks ?? [];
  const directUnlocks = unlocks.filter(({ rewardItemId }) =>
    !rewardItemId || ![...items, ...choices].some(({ itemId }) => itemId === rewardItemId),
  );

  return (
    <DetailsContext.Provider value={{ index, open: setQuest }}>
      {children}
      <dialog className="quest-drawer" ref={dialog} aria-labelledby="quest-drawer-title" onClose={() => setQuest(null)}>
        <form method="dialog" className="quest-drawer-close"><button>Close</button></form>
        {quest && (
          <>
            <h2 id="quest-drawer-title">{quest.name}</h2>
            <p>Level {quest.level}{quest.facets?.startingZone && ` · ${quest.facets.startingZone}`}</p>
            <p>{number.format(quest.rewards.gil)} gil · {number.format(quest.rewards.experience)} base EXP</p>
            {!index && <p role="status">{failed ? 'Quest details could not be loaded.' : 'Loading quest details…'}</p>}
            {index && !details && <p>No additional reviewed rewards or unlocks.</p>}
            {directUnlocks.length > 0 && (
              <section>
                <h3>Unlocks</h3>
                <ul>
                  {directUnlocks.map((unlock) => (
                    <li key={unlock.id}>
                      <strong>{unlock.name}</strong>
                      {unlock.type !== 'aether-current' && ` · ${unlockType(unlock.type)}`}
                      {unlock.details && <p>{unlock.details}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <ItemRewards title="Guaranteed items" items={items} unlocks={unlocks} />
            <ItemRewards title="Choose one reward" items={choices} unlocks={unlocks} />
          </>
        )}
      </dialog>
    </DetailsContext.Provider>
  );
}

export function useQuestDetails() {
  const context = useContext(DetailsContext);
  if (!context) throw new Error('Quest lists require a quest details provider.');
  return context;
}

export function QuestRewardBadges({ quest }: { quest: QuestListRow }) {
  const { index, open } = useQuestDetails();
  const details = index?.[quest.rowId];
  const unlocks = details?.unlocks ?? [];
  const linkedItems = new Set(unlocks.map(({ rewardItemId }) => rewardItemId));
  const routine = (details?.items ?? []).filter(({ itemId }) => !linkedItems.has(itemId));
  const choices = details?.choices ?? [];
  const summarize = (items: RewardItem[]) => items.map(({ itemName, quantity }) =>
    quantity === null ? itemName : `${itemName} ×${quantity}`,
  ).join(', ');

  return (
    <span className="quest-reward-values">
      <span>{number.format(quest.rewards.gil)} gil</span>
      <span>{number.format(quest.rewards.experience)} EXP</span>
      {unlocks.map((unlock) => (
        <button type="button" key={unlock.id} onClick={() => open(quest)} title={unlockType(unlock.type)}>
          <span aria-hidden="true">◇ </span>{unlock.name}
          {unlock.rewardItemId && choices.some(({ itemId }) => itemId === unlock.rewardItemId) && ' (choice)'}
        </button>
      ))}
      {routine.length > 0 && (
        <button type="button" onClick={() => open(quest)} title={summarize(routine)}>
          <span aria-hidden="true">▣ </span>{routine.length} {routine.length === 1 ? 'item' : 'items'}
        </button>
      )}
      {choices.length > 0 && (
        <button type="button" onClick={() => open(quest)} title={summarize(choices)}>
          <span aria-hidden="true">▣ </span>{choices.length} {choices.length === 1 ? 'choice' : 'choices'}
        </button>
      )}
    </span>
  );
}
