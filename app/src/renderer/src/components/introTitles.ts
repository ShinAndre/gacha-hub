/** How "Gacha Hub" is written in the animation of the start. */
export interface TitleStyle {
  fontFamily: string
  fontWeight: number
  fontStyle?: 'italic'
  letterSpacing: string
  /** times the size of the title: some letters are wider than others */
  scale: number
  upper?: true
}

/**
 * One for each game of the app. Arknights, Endfield, Browndust 2, Silver Palace and Chaos Zero Nightmare: a free font
 * named in the styles of their official sites (Dec 2026). The site of the HoYoverse games names Kanit, given to Zenless Zone Zero;
 * Honkai Star Rail is written in a DIN according to its players, and Bahnschrift is the DIN of Windows.
 */
export const TITLES: Record<string, TitleStyle> = {
  hsr: {
    fontFamily: 'Bahnschrift, sans-serif',
    fontWeight: 600,
    letterSpacing: '0.02em',
    scale: 1
  },
  zzz: {
    fontFamily: "'Kanit', sans-serif",
    fontWeight: 800,
    fontStyle: 'italic',
    letterSpacing: '-0.01em',
    scale: 1,
    upper: true
  },
  ak: {
    fontFamily: "'Oswald', sans-serif",
    fontWeight: 700,
    letterSpacing: '0.06em',
    scale: 1.05,
    upper: true
  },
  ef: {
    fontFamily: "'Space Grotesk', sans-serif",
    fontWeight: 700,
    letterSpacing: '-0.03em',
    scale: 1
  },
  bd2: { fontFamily: "'Lato', sans-serif", fontWeight: 900, letterSpacing: '-0.01em', scale: 1.03 },
  sp: {
    fontFamily: "'Cinzel Decorative', serif",
    fontWeight: 700,
    letterSpacing: '0',
    scale: 0.94
  },
  czn: {
    fontFamily: "'Pretendard', sans-serif",
    fontWeight: 900,
    letterSpacing: '0.08em',
    scale: 0.92,
    upper: true
  }
}
