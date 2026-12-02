import { useState } from 'react';
import { DEFAULT_SETTINGS, NAME_MAX } from '../../../shared/constants.ts';
import type { RoomSettings } from '../../../shared/types.ts';
import { actions, savedName } from '../net/store.ts';
import { SettingsEditor } from './Settings.tsx';

export function CreateRoom({ onBack }: { onBack: () => void }) {
  const [name, setName] = useState(savedName());
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    await actions.create(name.trim(), settings);
    setBusy(false);
  };

  return (
    <div className="screen narrow">
      <form className="panel stack" onSubmit={create}>
        <h1 className="screen-title">Nouvelle partie</h1>
        <label>
          Ton pseudo
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder="Ex. Camille" autoFocus />
        </label>
        <SettingsEditor value={settings} onChange={(p) => setSettings((s) => ({ ...s, ...p }))} />
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onBack}>Retour</button>
          <button className="btn btn-primary grow" disabled={busy || !name.trim()}>{busy ? 'Création…' : 'Créer le salon'}</button>
        </div>
      </form>
    </div>
  );
}
