import { Suspense, useState, type ReactNode } from 'react';

export function DeferredQuestPanel({ title, children }: { title: string; children: ReactNode }) {
  const [opened, setOpened] = useState(false);

  return (
    <details className="quest-preview" onToggle={(event) => {
      if (event.currentTarget.open) setOpened(true);
    }}>
      <summary>{title}</summary>
      {opened && <Suspense fallback={<p>Loading quests.</p>}>{children}</Suspense>}
    </details>
  );
}
