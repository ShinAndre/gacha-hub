import { useState } from 'react'
import { setSettingsState } from '../store'

const FAILED = {
  save: 'The file could not be saved.',
  open: 'This file has no data of Gacha Hub. Nothing has been changed.'
}

/** Owned characters and settings as a file: the way between a computer and a phone. */
export function ShareSettings(): React.JSX.Element {
  const [said, setSaid] = useState<{ text: string; failed?: boolean } | null>(null)
  const save = async (): Promise<void> => {
    setSaid(null)
    try {
      if (await window.hub.exportData()) setSaid({ text: 'Saved.' })
    } catch {
      setSaid({ text: FAILED.save, failed: true })
    }
  }
  const open = async (): Promise<void> => {
    setSaid(null)
    try {
      const settings = await window.hub.importData()
      if (!settings) return
      setSettingsState(settings)
      setSaid({ text: 'Done: owned characters and settings are those of the file.' })
    } catch {
      setSaid({ text: FAILED.open, failed: true })
    }
  }
  return (
    <>
      <h3>Another device</h3>
      <p>
        Owned characters, accounts, added games, playlists and settings go from one device to
        another as a file. Opening one replaces those of this device.
      </p>
      <div className="settings-actions">
        <button type="button" className="shell-button" onClick={() => void save()}>
          Save to a file
        </button>
        <button type="button" className="shell-button" onClick={() => void open()}>
          Open a file
        </button>
      </div>
      {said && (
        <p
          className={said.failed ? 'form-error' : undefined}
          role={said.failed ? 'alert' : 'status'}
        >
          {said.text}
        </p>
      )}
    </>
  )
}
