import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import detailsUrl from './data/quests/details.json?url';
import type { QuestListRow } from './QuestList';
import { useQuestProgress } from './QuestProgress';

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
  expansion?: string;
  items?: RewardItem[];
  choices?: RewardItem[];
  unlocks?: Unlock[];
  start?: { npc?: { name: string }; location?: { zone: string; x?: number; y?: number } };
  prerequisites?: { mode: 'all' | 'any'; quests: { rowId: number; name: string }[] };
  requirements?: { classJobName: string; level?: number }[];
  requiredDuties?: {
    id: string;
    name: string;
    level: number;
    minimumItemLevel?: number;
    partySize?: number;
    levelSync?: number;
  }[];
  currency?: { name: string; quantity: number };
  reputation?: { faction: string; quantity: number };
}

type DetailsIndex = Record<string, QuestDetails>;

const DetailsContext = createContext<{
  index: DetailsIndex | null;
  failed: boolean;
  open: (quest: QuestListRow, trigger: HTMLButtonElement) => void;
} | null>(null);

const number = new Intl.NumberFormat('en');

function unlockType(type: string) {
  return type === 'aether-current' ? 'Aether Current' : type.replaceAll('-', ' ');
}

function QuestRequirements({ details }: { details: QuestDetails }) {
  const { start, prerequisites, requirements = [], requiredDuties = [] } = details;
  const location = start?.location;
  return (
    <>
      {start && (
        <section>
          <h3>Quest start</h3>
          <p>
            {start.npc?.name}
            {start.npc && location && ' · '}
            {location?.zone}
            {location?.x != null && location.y != null && ` (X: ${location.x}, Y: ${location.y})`}
          </p>
        </section>
      )}
      {(prerequisites || requirements.length > 0 || requiredDuties.length > 0) && (
        <section>
          <h3>Requirements</h3>
          {prerequisites && (
            <>
              <p>{prerequisites.quests.length > 1
                ? prerequisites.mode === 'any' ? 'Complete any of these quests.' : 'Complete all of these quests.'
                : 'Complete this quest.'}</p>
              <ul>
                {prerequisites.quests.map(({ rowId, name }) => <li key={rowId}>{name}</li>)}
              </ul>
            </>
          )}
          {requirements.length > 0 && (
            <ul>
              {requirements.map(({ classJobName, level }, index) => (
                <li key={index}>{classJobName}{level != null && ` · Level ${level}`}</li>
              ))}
            </ul>
          )}
          {requiredDuties.length > 0 && (
            <>
              <p>Required duties</p>
              <ul>
                {requiredDuties.map(({ id, name, level, minimumItemLevel, partySize, levelSync }) => (
                  <li key={id}>
                    {name} · Level {level}
                    {minimumItemLevel != null && ` · Minimum item level ${minimumItemLevel}`}
                    {partySize != null && ` · Party size ${partySize}`}
                    {levelSync != null && ` · Sync level ${levelSync}`}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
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
  const { notes, setNote } = useQuestProgress();
  const [index, setIndex] = useState<DetailsIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [selection, setSelection] = useState<{ quest: QuestListRow } | null>(null);
  const quest = selection?.quest;
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function open(next: QuestListRow, button: HTMLButtonElement) {
    trigger.current = button;
    setSelection({ quest: next });
  }

  function close() {
    trigger.current?.focus();
    trigger.current = null;
  }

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
    if (selection && panel && !panel.open) {
      panel.showModal();
      panel.scrollTop = 0;
      closeButton.current?.focus();
    }
  }, [selection]);

  const details = quest ? index?.[quest.rowId] : undefined;
  const items = details?.items ?? [];
  const choices = details?.choices ?? [];
  const unlocks = details?.unlocks ?? [];
  const directUnlocks = unlocks.filter(({ rewardItemId }) =>
    !rewardItemId || ![...items, ...choices].some(({ itemId }) => itemId === rewardItemId),
  );

  return (
    <DetailsContext.Provider value={{ index, failed, open }}>
      {children}
      <dialog className="quest-drawer" ref={dialog} aria-labelledby="quest-drawer-title" closedby="any" onClose={close}>
        {quest && (
          <>
            <header className="quest-drawer-header">
              <h2 id="quest-drawer-title">{quest.name}</h2>
              <form method="dialog" className="quest-drawer-close"><button ref={closeButton}>Close</button></form>
              <div className="quest-drawer-meta">
                <span>Level {quest.level}</span>
                <span>{number.format(quest.rewards.gil)} gil</span>
                <span>{number.format(quest.rewards.experience)} base EXP</span>
              </div>
            </header>
            {!index && <p role="status">{failed ? 'Quest details could not be loaded.' : 'Loading quest details…'}</p>}
            {index && !details && <p>No additional reviewed details.</p>}
            {details && <QuestRequirements details={details} />}
            {(details?.currency || details?.reputation) && (
              <section>
                <h3>Currency and reputation</h3>
                <ul>
                  {details.currency && <li>{number.format(details.currency.quantity)} {details.currency.name}</li>}
                  {details.reputation && <li>{number.format(details.reputation.quantity)} reputation with the {details.reputation.faction}</li>}
                </ul>
              </section>
            )}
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
            <section>
              <h3><label htmlFor="quest-note">Quest notes</label></h3>
              <textarea id="quest-note" className="quest-note" rows={3} value={notes[quest.rowId] ?? ''}
                onChange={(event) => setNote(quest.rowId, event.currentTarget.value)} />
            </section>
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

function RewardGroupBadge({ quest, items, label }: {
  quest: QuestListRow;
  items: RewardItem[];
  label: string;
}) {
  const { open } = useQuestDetails();
  const previewId = useId();
  const [dismissed, setDismissed] = useState(false);
  const group = useRef<HTMLSpanElement>(null);

  function showPreview() {
    const badge = group.current;
    if (badge) {
      const viewportWidth = document.documentElement.clientWidth;
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const width = Math.min(18 * rem, viewportWidth - 1.5 * rem);
      const left = badge.getBoundingClientRect().left;
      const offset = Math.min(0, viewportWidth - 0.75 * rem - left - width);
      badge.style.setProperty('--reward-preview-inset', `${offset}px`);
    }
    setDismissed(false);
  }

  return (
    <span ref={group} className="quest-reward-group" onMouseEnter={showPreview}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-describedby={previewId}
        onFocus={showPreview}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setDismissed(true);
        }}
        onClick={(event) => {
          setDismissed(true);
          open(quest, event.currentTarget);
        }}
      >
        <span aria-hidden="true">▣ </span>{label}
      </button>
      <span id={previewId} role="tooltip" className="quest-reward-preview" data-dismissed={dismissed}>
        {items.map(({ itemName, quantity }, index) => (
          <span key={index}>{itemName}{quantity !== null && ` ×${quantity}`}</span>
        ))}
      </span>
    </span>
  );
}

export function QuestRewardBadges({ quest }: { quest: QuestListRow }) {
  const { index, open } = useQuestDetails();
  const details = index?.[quest.rowId];
  const unlocks = details?.unlocks ?? [];
  const linkedItems = new Set(unlocks.map(({ rewardItemId }) => rewardItemId));
  const routine = (details?.items ?? []).filter(({ itemId }) => !linkedItems.has(itemId));
  const choices = details?.choices ?? [];
  const routineChoices = choices.filter(({ itemId }) => !linkedItems.has(itemId));

  return (
    <span className="quest-reward-values">
      <span data-reward="experience">{number.format(quest.rewards.experience)} EXP</span>
      <span data-reward="gil">{number.format(quest.rewards.gil)} gil</span>
      {unlocks.map((unlock) => (
        <button type="button" key={unlock.id} aria-haspopup="dialog" onClick={(event) => open(quest, event.currentTarget)}>
          <span aria-hidden="true">◇ </span>{unlock.name}
          {unlock.rewardItemId && choices.some(({ itemId }) => itemId === unlock.rewardItemId) && ' (choice)'}
        </button>
      ))}
      {routine.length > 0 && (
        <RewardGroupBadge quest={quest} items={routine} label={`${routine.length} ${routine.length === 1 ? 'item' : 'items'}`} />
      )}
      {routineChoices.length > 0 && (
        <RewardGroupBadge quest={quest} items={routineChoices} label={`${routineChoices.length} ${routineChoices.length === 1 ? 'item choice' : 'item choices'}`} />
      )}
    </span>
  );
}
