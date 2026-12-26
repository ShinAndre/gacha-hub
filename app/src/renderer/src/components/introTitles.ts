/** How "Gacha Hub" is written in the animation of the start. */
export interface TitleStyle {
  fontFamily: string
  fontWeight: number
  fontStyle?: 'italic'
  letterSpacing: string
  /** times the size of the title: some letters are wider than others */
  scale: number
  upper?: true
  /** the mark behind it: times the usual height, and how far down as part of its own */
  emblem: { height: number; down: number }
}

/**
 * One for each game of the app. Arknights, Endfield, Silver Palace and Chaos Zero Nightmare: a free font
 * named in the styles of their official sites (Dec 2026). That of Limbus Company names Bebas Kai, a Bebas Neue with other
 * accents. The logo of OUTERPLANE has the flared capitals of
 * Marcellus. That of Fate/Grand Order has narrow old
 * style letters with fine serifs, as Cormorant Garamond. The logo of Wuthering Waves was drawn by hand: Smythe has the same narrow, flared letters. The site of the HoYoverse games names Kanit, given to Zenless Zone Zero;
 * Honkai Star Rail is written in a DIN according to its players, and Bahnschrift is the DIN of Windows.
 */
export const TITLES: Record<string, TitleStyle> = {
  hsr: {
    fontFamily: "Bahnschrift, 'Saira', sans-serif",
    fontWeight: 600,
    letterSpacing: '0.02em',
    scale: 1,
    emblem: { height: 1.12, down: 0.02 }
  },
  zzz: {
    fontFamily: "'Kanit', sans-serif",
    fontWeight: 800,
    fontStyle: 'italic',
    letterSpacing: '-0.01em',
    scale: 1,
    upper: true,
    emblem: { height: 1, down: 0 }
  },
  ak: {
    fontFamily: "'Oswald', sans-serif",
    fontWeight: 700,
    letterSpacing: '0.06em',
    scale: 1.05,
    upper: true,
    emblem: { height: 0.96, down: -0.12 }
  },
  ef: {
    fontFamily: "'Space Grotesk', sans-serif",
    fontWeight: 700,
    letterSpacing: '-0.03em',
    scale: 1,
    emblem: { height: 1.08, down: 0.04 }
  },
  lc: {
    fontFamily: "'Bebas Neue', sans-serif",
    fontWeight: 400,
    letterSpacing: '0.04em',
    scale: 1.2,
    upper: true,
    emblem: { height: 1.2, down: 0 }
  },
  sp: {
    fontFamily: "'Cinzel Decorative', serif",
    fontWeight: 700,
    letterSpacing: '0',
    scale: 0.94,
    emblem: { height: 1, down: 0 }
  },
  czn: {
    fontFamily: "'Pretendard', sans-serif",
    fontWeight: 900,
    letterSpacing: '0.08em',
    scale: 0.92,
    upper: true,
    emblem: { height: 0.95, down: 0 }
  },
  ww: {
    fontFamily: "'Smythe', serif",
    fontWeight: 400,
    letterSpacing: '0.02em',
    scale: 1.16,
    upper: true,
    emblem: { height: 1.2, down: -0.04 }
  },
  op: {
    fontFamily: "'Marcellus', serif",
    fontWeight: 400,
    letterSpacing: '0.02em',
    scale: 0.98,
    upper: true,
    emblem: { height: 1.15, down: 0 }
  },
  fgo: {
    fontFamily: "'Cormorant Garamond', serif",
    fontWeight: 700,
    letterSpacing: '-0.01em',
    scale: 1.14,
    emblem: { height: 1.3, down: 0 }
  }
}

/** The voices that say "Gacha Hub", by the names their terms ask to be written. */
export const VOICE_CREDITS = [
  '春日部つむぎ',
  '四国めたん',
  '雨晴はう',
  '九州そら',
  '冥鳴ひまり',
  '玄野武宏',
  '中国うさぎ',
  '東北ずん子',
  '春歌ナナ',
  'WhiteCUL'
]
