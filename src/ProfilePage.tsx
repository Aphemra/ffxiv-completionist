import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  grandCompanies, isStartingCity, parseProfile, parseSave, startingClasses,
  type CharacterProfile, type ProfileSave,
} from './characterProfile';
import { importCollected, readCollected } from './collections/storage';
import { useQuestProgress } from './QuestProgress';
import { loadQuestIndex } from './questCatalog';
import { questCompletionCounts } from './questIndex';
import { questProfileKey } from './startingRoute';
import { dataCentersByRegion, normalizeHomeWorld, worldsForDataCenter } from './worlds';

function profileDraft(profile: CharacterProfile): CharacterProfile {
  return { ...profile, ...normalizeHomeWorld(profile.dataCenter, profile.world) };
}

export function ProfilePage({ profile, onSave }: {
  profile: CharacterProfile;
  onSave: (profile: CharacterProfile, updateProgress?: () => void) => void;
}) {
  const [draft, setDraft] = useState(() => profileDraft(profile));
  const [message, setMessage] = useState('');
  const [saveToast, setSaveToast] = useState<{ message: string }>();
  const [error, setError] = useState('');
  const [source, setSource] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const [clipboardOpen, setClipboardOpen] = useState(false);
  const clipboardId = useId();
  const { completed, notes, replaceProgress } = useQuestProgress();
  useEffect(() => {
    if (!saveToast) return;
    const timeout = window.setTimeout(() => setSaveToast(undefined), 3500);
    return () => window.clearTimeout(timeout);
  }, [saveToast]);
  const { startingCity, startingClass, initialGrandCompany } = profile;
  const scopeKey = questProfileKey(profile);
  const [catalog, setCatalog] = useState<{
    key: string;
    index: Awaited<ReturnType<typeof loadQuestIndex>>;
  }>();
  useEffect(() => {
    let active = true;
    void loadQuestIndex({ startingCity, startingClass, initialGrandCompany }).then((index) => {
      if (active) setCatalog({ key: scopeKey, index });
    }, () => {
      if (active) setCatalog(undefined);
    });
    return () => { active = false; };
  }, [scopeKey, startingCity, startingClass, initialGrandCompany]);
  const savedCount = catalog?.key === scopeKey
    ? questCompletionCounts(catalog.index.questsById.values(), completed).done.toLocaleString()
    : '—';

  function run(action: () => string) {
    setError('');
    setMessage('');
    try {
      setMessage(action());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The save operation failed.');
    }
  }

  function change(field: keyof CharacterProfile, value: string) {
    setDraft((current) => ({
      ...current, [field]: value,
      ...(field === 'startingCity' ? { startingClass: '' } : {}),
      ...(field === 'dataCenter' ? { world: '' } : {}),
    }));
    setMessage('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(() => {
      const next = parseProfile(draft);
      onSave(next);
      setDraft(profileDraft(next));
      setSaveToast({ message: 'Profile saved.' });
      return '';
    });
  }

  function exportData() {
    const save: ProfileSave = { format: 'ffxiv-completionist:2', profile, completed: [...completed], notes,
      collected: [...readCollected(window.localStorage)].sort() };
    return JSON.stringify(save, null, 2);
  }

  async function copySave() {
    let data: string;
    try { data = exportData(); } catch { setError('Could not read browser storage to export this save.'); return; }
    setError('');
    try {
      await navigator.clipboard.writeText(data);
      setMessage('Save data copied.');
    } catch {
      setSource(data);
      setMessage('Clipboard unavailable. You can copy the JSON from the text box.');
    }
  }

  function downloadSave() {
    const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ffxiv-completionist-2-save.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readFile(file: File) {
    setReadingFile(true);
    setSource('');
    setError('');
    setMessage('');
    try {
      const text = await file.text();
      run(() => {
        parseSave(text);
        setSource(text);
        return `${file.name} loaded. Choose Merge or Replace.`;
      });
    } catch {
      setError('The save file could not be read.');
    } finally {
      setReadingFile(false);
    }
  }

  function importSave(merge: boolean) {
    run(() => {
      const incoming = parseSave(source);
      const next = merge ? profile : incoming.profile;
      const nextCompleted = new Set(merge ? [...completed, ...incoming.completed] : incoming.completed);
      const nextNotes = merge ? { ...incoming.notes, ...notes } : incoming.notes;
      if (!window.confirm(merge
        ? 'Merge quest and collection progress? Your saved character profile and existing notes take priority. Unsaved edits will be discarded.'
        : 'Replace your character profile and the progress included in this save? Unsaved edits will be discarded.')) return '';
      onSave(next, () => importCollected(window.localStorage, incoming.collected, merge, () => replaceProgress(nextCompleted, nextNotes)));
      setDraft(profileDraft(next));
      setSource('');
      return merge ? 'Progress merged.' : 'Save replaced.';
    });
  }

  function resetProgress() {
    if (!window.confirm('Clear all quest completions and notes? Your character profile will be kept.')) return;
    run(() => {
      replaceProgress(new Set(), {});
      return 'Quest progress reset.';
    });
  }

  return (
    <main className="journal-shell">
      <header className="journal-heading">
        <p className="journal-eyebrow">Local Character</p>
        <h1>Profile</h1>
        <p className="journal-intro">Configure the character you track in this browser.</p>
        <p className="journal-total">Completed Quests <strong>{savedCount}</strong></p>
      </header>
      <div className="profile-layout">
        <section className="profile-panel">
          <h2>Character details</h2>
          <form className="profile-form" onSubmit={submit}>
            <label className="profile-wide">Character name
              <input value={draft.characterName} maxLength={80} onChange={(event) => change('characterName', event.target.value)} />
            </label>
            <label>Starting city
              <select required value={draft.startingCity} onChange={(event) => change('startingCity', event.target.value)}>
                <option value="">Select a city</option>
                {Object.keys(startingClasses).map((city) => <option key={city}>{city}</option>)}
              </select>
            </label>
            <label>Starting class
              <select disabled={!draft.startingCity} value={draft.startingClass}
                onChange={(event) => change('startingClass', event.target.value)}>
                <option value="">{draft.startingCity ? 'Select a class' : 'Select a city first'}</option>
                {isStartingCity(draft.startingCity) && startingClasses[draft.startingCity]
                  .map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label>Data Center
              <select value={draft.dataCenter} onChange={(event) => change('dataCenter', event.target.value)}>
                <option value="">Select a data center</option>
                {Object.entries(dataCentersByRegion).map(([region, centers]) => (
                  <optgroup key={region} label={region}>
                    {Object.keys(centers).map((name) => <option key={name}>{name}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>World
              <select disabled={!draft.dataCenter} value={draft.world} onChange={(event) => change('world', event.target.value)}>
                <option value="">{draft.dataCenter ? 'Select a world' : 'Select a data center first'}</option>
                {worldsForDataCenter(draft.dataCenter).map((world) => <option key={world}>{world}</option>)}
              </select>
            </label>
            {(['initialGrandCompany', 'currentGrandCompany'] as const).map((field) => (
              <label key={field}>{field === 'initialGrandCompany' ? 'Initial Grand Company' : 'Current Grand Company'}
                <select value={draft[field]} onChange={(event) => change(field, event.target.value)}>
                  <option value="">Not selected</option>
                  {grandCompanies.map((company) => <option key={company}>{company}</option>)}
                </select>
              </label>
            ))}
            <div className="profile-actions profile-wide">
              <button type="submit" className="profile-primary">Save Profile</button>
            </div>
          </form>
        </section>
        <section className="profile-panel">
          <h2>Import/Export Data</h2>
          <div className="profile-actions">
            <button type="button" onClick={() => run(() => { downloadSave(); return ''; })}>Download JSON</button>
          </div>
          <label>Upload JSON
            <input type="file" accept=".json,application/json" disabled={readingFile} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void readFile(file);
            }} />
          </label>
          <div className="profile-actions">
            <button type="button" disabled={readingFile || !source.trim()} onClick={() => importSave(true)}>Merge</button>
            <button type="button" disabled={readingFile || !source.trim()} onClick={() => importSave(false)}>Replace</button>
          </div>
          <button type="button" className="journal-filter-toggle" aria-expanded={clipboardOpen}
            aria-controls={clipboardId} onClick={() => setClipboardOpen((open) => !open)}>
            <span className="journal-filter-label">Copy or Paste JSON</span>
            <svg className="journal-filter-chevron" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m6 4 4 4-4 4" />
            </svg>
          </button>
          <div className="journal-disclosure" id={clipboardId} data-open={clipboardOpen} inert={!clipboardOpen}>
            <div className="journal-disclosure-clip">
              <div className="profile-clipboard">
                <div className="profile-actions">
                  <button type="button" disabled={readingFile} onClick={copySave}>Copy Save</button>
                </div>
                <label>Paste save data
                  <textarea rows={4} spellCheck={false} value={source} disabled={readingFile}
                    onChange={(event) => setSource(event.target.value)} />
                </label>
              </div>
            </div>
          </div>
          {message && <p className="profile-feedback" role="status">{message}</p>}
          <div className="profile-reset">
            <button type="button" className="profile-danger" onClick={resetProgress}>Reset Quest Progress</button>
          </div>
        </section>
      </div>
      <div className="profile-toast-region" role="status">
        {saveToast && <p className="profile-toast">{saveToast.message}</p>}
      </div>
      {error && <p className="profile-feedback profile-error" role="alert">{error}</p>}
    </main>
  );
}
