import { useState } from 'react';
import type { CharacterProfile } from './characterProfile';

const icons = {
  collections: 'm12 3 9 5-9 5-9-5 9-5Z M3 12l9 5 9-5 M3 16l9 5 9-5',
  dashboard: 'M3 3h7v8H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 15h7v6H3z',
  journal: 'M12 6v15 M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Z',
  profile: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
};

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

export function AppSidebar({ profile, page }: { profile: CharacterProfile; page: 'profile' | 'collections' | 'quests' }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <aside className="app-sidebar" data-expanded={expanded} aria-label="Application sidebar"
      onPointerEnter={(event) => { if (event.pointerType !== 'touch') setExpanded(true); }}
      onPointerLeave={() => setExpanded(false)}
      onFocusCapture={() => setExpanded(true)}
      onBlurCapture={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setExpanded(false);
      }}
      onClick={() => setExpanded(false)}>
      <header className="app-brand">
        <span className="app-brand-mark" aria-hidden="true">XIV</span>
        <div className="app-sidebar-copy">
          <p className="journal-eyebrow">Completion Tracker</p>
          <strong>Final Fantasy XIV</strong>
        </div>
      </header>
      <nav className="app-sidebar-nav" aria-label="Primary">
        <button className="app-sidebar-link" type="button" aria-label="Dashboard (coming later)" disabled>
          <span className="app-sidebar-icon"><Icon name="dashboard" /></span>
          <span className="app-sidebar-copy">Dashboard<small>Coming later</small></span>
        </button>
        <a className="app-sidebar-link" href="#/quests" aria-label="Quest Journal"
          aria-current={page === 'quests' ? 'page' : undefined}>
          <span className="app-sidebar-icon"><Icon name="journal" /></span>
          <span className="app-sidebar-copy">Quest Journal<small>Browse and track quests</small></span>
        </a>
        <a className="app-sidebar-link" href="#/collections" aria-label="Collections"
          aria-current={page === 'collections' ? 'page' : undefined}>
          <span className="app-sidebar-icon"><Icon name="collections" /></span>
          <span className="app-sidebar-copy">Collections<small>Track collectible unlocks</small></span>
        </a>
      </nav>
      <a className="app-sidebar-link app-sidebar-profile" href="#/profile" aria-label="Profile"
        aria-current={page === 'profile' ? 'page' : undefined}>
        <span className="app-sidebar-icon"><Icon name="profile" /></span>
        <span className="app-sidebar-copy">
          {profile.characterName || 'Profile'}<small>{profile.world || (profile.startingCity ? 'Local character' : 'Not configured')}</small>
        </span>
      </a>
    </aside>
  );
}
