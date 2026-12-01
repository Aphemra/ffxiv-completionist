import { useState, type ChangeEvent } from 'react';

import type { PlayerProgress } from '../../../core/progress/playerProgressSchemas';

import { useProgressStore } from '../../../core/progress/progressStore';

import {
  serializeProgress,
  deserializeProgress,
  mergeProgress,
  downloadProgress,
  type SaveImportMode,
} from '../../../core/progress/progressTransfer';

interface SaveDataManagerProps {
  onImport: (profile: PlayerProgress) => void;
}

interface SaveDataStatus {
  message: string;
  isError: boolean;
}

export function SaveDataManager({ onImport }: SaveDataManagerProps) {
  const [importData, setImportData] = useState('');
  const [status, setStatus] = useState<SaveDataStatus | null>(null);

  const [isReadingFile, setIsReadingFile] = useState(false);

  function showSuccess(message: string) {
    setStatus({
      message,
      isError: false,
    });
  }

  function showError(error: unknown) {
    setStatus({
      message:
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred.',
      isError: true,
    });
  }

  async function handleCopy() {
    try {
      const profile = useProgressStore.getState().profile;

      const serialized = serializeProgress(profile);

      setImportData(serialized);

      try {
        await navigator.clipboard.writeText(serialized);

        showSuccess('Save data copied to clipboard.');
      } catch {
        showSuccess(
          'Clipboard access is unavailable. You can manually copy the JSON from the text area below.',
        );
      }
    } catch (error) {
      showError(error);
    }
  }

  function handleDownload() {
    try {
      const profile = useProgressStore.getState().profile;

      downloadProgress(profile);

      showSuccess('Save file download requested.');
    } catch (error) {
      showError(error);
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];

    event.currentTarget.value = '';

    if (!file) {
      return;
    }

    setIsReadingFile(true);
    setStatus(null);

    try {
      const text = await file.text();

      const importedProfile = deserializeProgress(text);

      setImportData(text);

      showSuccess(
        `Loaded ${file.name}. ` +
          `${importedProfile.completedQuestIds.length.toLocaleString()} completed quests found. ` +
          'Choose an import mode below.',
      );
    } catch (error) {
      setImportData('');
      showError(error);
    } finally {
      setIsReadingFile(false);
    }
  }

  function handleImport(mode: SaveImportMode) {
    try {
      const importedProfile = deserializeProgress(importData);

      const localProfile = useProgressStore.getState().profile;

      const nextProfile =
        mode === 'merge'
          ? mergeProgress(localProfile, importedProfile)
          : importedProfile;

      const confirmationMessage =
        mode === 'replace'
          ? [
              'Replace your current save data?',
              '',
              `Character: ${importedProfile.characterName || 'Unnamed'}`,
              `Current completed quests: ${localProfile.completedQuestIds.length.toLocaleString()}`,
              `Imported completed quests: ${importedProfile.completedQuestIds.length.toLocaleString()}`,
              '',
              'Your existing profile, quest completions, and quest notes will be replaced.',
              'Any unsaved profile edits will be discarded.',
            ].join('\n')
          : [
              'Merge your save data?',
              '',
              `Current completed quests: ${localProfile.completedQuestIds.length.toLocaleString()}`,
              `Imported completed quests: ${importedProfile.completedQuestIds.length.toLocaleString()}`,
              `Merged completed quests: ${nextProfile.completedQuestIds.length.toLocaleString()}`,
              '',
              'Quest completions will be combined.',
              'Local quest notes will take priority when conflicts occur.',
              'Your saved local character information will be preserved.',
              'Previously unchecked quests may become completed again.',
              'Any unsaved profile edits will be discarded.',
            ].join('\n');

      if (!window.confirm(confirmationMessage)) {
        return;
      }

      useProgressStore.getState().replaceProfile(nextProfile);

      onImport(nextProfile);

      setImportData('');

      showSuccess(
        mode === 'merge'
          ? 'Save data merged successfully.'
          : 'Save data imported successfully.',
      );
    } catch (error) {
      showError(error);
    }
  }

  return (
    <div className="profile-save-info save-data-manager">
      <h3>Save Data Management</h3>

      <p>
        Transfer your progress between browsers and devices, or create a backup
        of your local save.
      </p>

      <div className="save-data-manager__section">
        <h4>Export progress</h4>

        <div className="save-data-manager__actions">
          <button
            className="profile-button"
            type="button"
            onClick={handleCopy}
            disabled={isReadingFile}
          >
            Copy save data
          </button>

          <button
            className="profile-button"
            type="button"
            onClick={handleDownload}
          >
            Download JSON
          </button>
        </div>
      </div>

      <div className="save-data-manager__section">
        <h4>Import progress</h4>

        <label className="profile-field">
          <span className="profile-field__label">Save data</span>

          <textarea
            className="save-data-manager__textarea"
            value={importData}
            placeholder="Paste exported save data here..."
            spellCheck={false}
            disabled={isReadingFile}
            onChange={(event) => {
              setImportData(event.target.value);
              setStatus(null);
            }}
          />
        </label>

        <label className="save-data-manager__file">
          <span className="profile-field__label">
            Or choose a JSON save file
          </span>

          <input
            type="file"
            accept=".json,application/json"
            disabled={isReadingFile}
            onChange={handleFileUpload}
          />
        </label>

        {isReadingFile && <p>Reading save file...</p>}

        <div className="save-data-manager__actions">
          <button
            className="profile-button"
            type="button"
            disabled={!importData.trim() || isReadingFile}
            onClick={() => handleImport('replace')}
          >
            Replace progress
          </button>

          <button
            className="profile-button profile-button--primary"
            type="button"
            disabled={!importData.trim() || isReadingFile}
            onClick={() => handleImport('merge')}
          >
            Merge progress
          </button>
        </div>

        <p>
          Replacing overwrites your local save. Merging combines quest
          completions while preserving your local character information.
        </p>
      </div>

      {status && (
        <p
          className={
            status.isError
              ? 'save-data-manager__status save-data-manager__status--error'
              : 'save-data-manager__status'
          }
          role={status.isError ? 'alert' : 'status'}
        >
          {status.message}
        </p>
      )}
    </div>
  );
}
