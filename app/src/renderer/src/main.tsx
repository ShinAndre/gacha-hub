import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CARD_GAMES } from '../../shared/over-game'
import App from './App'
import { CardOverlay } from './components/CardOverlay'
import { Intro } from './components/Intro'
import { Overlay } from './components/Overlay'
import { StageVideos } from './components/StageVideos'
// after the looks of every component: on a phone it has the last word
import './components/narrow.css'

// Known before the settings arrive, so the window does not change colour when they do.
const first = new URLSearchParams(window.location.search)
const cards = CARD_GAMES.find((g) => g === first.get('cards'))
const theme = first.get('theme')
if (theme) document.documentElement.dataset.theme = theme
if (first.has('light')) document.documentElement.dataset.light = ''

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {first.has('guide') ? (
      <main className="guide-window">
        <StageVideos stageId={first.get('guide') ?? ''} auto />
      </main>
    ) : cards ? (
      <CardOverlay game={cards} />
    ) : first.has('overlay') ? (
      <Overlay stageId={first.get('stage') || null} squadId={Number(first.get('squad')) || null} />
    ) : (
      <>
        <App />
        {first.get('intro') === 'on' && <Intro voice={first.get('voice') === 'on'} />}
      </>
    )}
  </StrictMode>
)
