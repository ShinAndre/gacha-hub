import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Intro } from './components/Intro'
// after the looks of every component: on a phone it has the last word
import './components/narrow.css'

// Known before the settings arrive, so the window does not change colour when they do.
const first = new URLSearchParams(window.location.search)
const theme = first.get('theme')
if (theme) document.documentElement.dataset.theme = theme
if (first.has('light')) document.documentElement.dataset.light = ''

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {first.get('intro') === 'on' && <Intro voice={first.get('voice') === 'on'} />}
  </StrictMode>
)
