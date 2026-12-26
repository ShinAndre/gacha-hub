import type { ReactNode } from 'react'
import { isAddedId } from '../../../shared/added-id'
import { GAMES } from '../../../shared/games'
import type { GameId } from '../../../shared/types'
import './chibi.css'

/**
 * Small characters that walk on the bar of the player, one per game, drawn here: no source has them all. The colours are
 * those of the characters, the same in every theme.
 */
interface Look {
  name: string
  skin?: string
  /** main colour of the hair, and the darker one of what is behind the head */
  hair: string
  hairBack: string
  eyes: [left: string, right: string]
  legs: string
  shoes: string
  sleeve: string
  /** drawn behind the body: long hair, a tail, a cape. It sways. */
  behind?: ReactNode
  body: ReactNode
  /** on top of the hair: ears, a band, a hood */
  top?: ReactNode
  /** of the hair, in place of the usual one */
  fringe?: string
  /** in place of face and hair */
  head?: ReactNode
}

const FRINGE =
  'M10.5 21C9 9 16 4.5 24 4.5S39.5 9 38 21c-1.2-3-2.6-5-4.6-6.6-.6 2-1.6 3.4-3 4.4-.2-2-.8-3.6-1.8-4.8-1.6 2.6-3.8 4.4-6.8 5.2.4-1.4.4-2.8 0-4-2.6 1.6-4.6 3.8-5.6 6.6-.8-1-1.2-2-1.4-3.2-2 1-3.4 1.6-4.3 2.400z'
const TORSO = 'M19 31.500h10.500l2 10h-14.500z'
const SKIRT = 'M18 39.500h12.500l3.5 6.500h-19.500z'

/** The burning clock Dante has for a head. */
const ClockHead = (): React.JSX.Element => (
  <>
    <g className="chibi-flame">
      <path
        d="M11 14C6 8 9 2 8-3c4 2 6 4 7 7 0-6 3-10 7-14 0 5 2 7 4 10 1-4 4-6 7-8-1 5 2 7 2 11 2-1 3-3 3-5 3 5 2 11-1 16z"
        fill="#e8622c"
      />
      <path
        d="M14 12c-3-4-2-7-2-10 3 2 4 4 5 6 0-5 2-8 5-11 0 5 2 6 3 9 1-3 3-5 5-6-1 4 2 6 1 9 2 0 3-2 3-3 1 3 0 5-1 7z"
        fill="#f7b23e"
      />
    </g>
    <circle cx="24.3" cy="19" r="13.4" fill="#2a2730" />
    <circle cx="24.3" cy="19" r="11.4" fill="#b98a3a" />
    <circle cx="24.3" cy="19" r="10" fill="#f0e2bf" />
    {Array.from({ length: 12 }, (_, i) => (
      <path
        key={i}
        d={i % 3 ? 'M24.3 10.200v1.300' : 'M24.3 10.200v2.600'}
        stroke="#3a2c1c"
        strokeWidth={i % 3 ? 0.8 : 1.4}
        transform={`rotate(${i * 30} 24.3 19)`}
      />
    ))}
    <path d="M24.3 19l-4.200-3.600" stroke="#2a2730" strokeWidth="2" strokeLinecap="round" />
    <path
      className="chibi-hand"
      d="M24.3 19V12"
      stroke="#a3282c"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <circle cx="24.3" cy="19" r="1.5" fill="#2a2730" />
  </>
)

/** For the added games, whose characters nobody has drawn: a traveller with a cape of the color of the game. */
const traveller = (color: string): Look => ({
  name: 'Traveller',
  hair: '#8a6a52',
  hairBack: '#6b503d',
  eyes: ['#4f7f8f', '#4f7f8f'],
  legs: '#4b4f63',
  shoes: '#5b4032',
  sleeve: color,
  behind: <path d="M16 31C9 35 8 43 5 49l7-1 3 2 4-3h9l3-15z" fill={color} />,
  body: (
    <>
      <path d={TORSO} fill="#f3ead9" />
      <path d="M17.5 39.500h13.500l1.2 5h-16z" fill="#4b4f63" />
      <path d="M17 38.400h15l.3 2.400h-15.600z" fill="#5b4032" />
      <path d="M17 31h15l-2 4.500-5.5 1.500-5.5-1.500z" fill={color} />
      <circle cx="24.5" cy="35" r="1.5" fill="#f2c14e" />
    </>
  )
})

const LOOKS: Record<string, Look> = {
  hsr: {
    name: 'March 7th',
    hair: '#f7a9c4',
    hairBack: '#e07fa6',
    eyes: ['#d65bb0', '#4aa3e8'],
    legs: '#fbe3d8',
    shoes: '#3f4a78',
    sleeve: '#f4f6ff',
    behind: (
      <path d="M11 17c-4 6-4 12-1 17l3-3 1 4 4-4h12l4 4 1-4 3 3c3-5 3-11-1-17z" fill="#e07fa6" />
    ),
    body: (
      <>
        <path d={TORSO} fill="#f4f6ff" />
        <path d={SKIRT} fill="#3f4a78" />
        <path d="M17 38l15-1 1 4-17 1z" fill="#6fb4e8" />
        <path d="M24 32l-3 2 3 1.5 3-1.500z" fill="#3b3358" />
        <rect x="26" y="38" width="6.5" height="5" rx="1.2" fill="#3fb6b0" />
        <circle cx="29.3" cy="40.5" r="1.6" fill="#23304a" />
      </>
    ),
    top: <path d="M33 11l2-2.5 1 3 3 .5-2.5 2 .5 3-2.5-1.500z" fill="#8ed0ff" />
  },
  zzz: {
    name: 'Ellen',
    hair: '#33343f',
    hairBack: '#d8434f',
    eyes: ['#e0484f', '#e0484f'],
    legs: '#3a3b47',
    shoes: '#22232b',
    sleeve: '#fbe3d8',
    behind: (
      <>
        <path d="M18 41C9 43 5 39 3 33l-2.5 1.500L2 28l6 3-2 1.500c2 4 6 6 13 5z" fill="#46536b" />
        <path d="M11 17c-2 5-2 9 0 13h26c2-4 2-8 0-13z" fill="#33343f" />
        <path d="M13 26h22l1 4.500H12z" fill="#d8434f" />
      </>
    ),
    body: (
      <>
        <path d={TORSO} fill="#2b2c36" />
        <path d={SKIRT} fill="#2b2c36" />
        <path d="M20.5 34h8l2 10.500H18.500z" fill="#fff" />
        <path d="M14.5 46l3-1.5 3 1.5 3.5-1.5 3.5 1.5 3-1.5 3.5 1.500v1.200h-19.500z" fill="#fff" />
        <path d="M24.5 32.500l-3-1.500v3zM24.5 32.500l3-1.500v3z" fill="#d8434f" />
      </>
    ),
    top: (
      <path
        d="M12 11c1-2 2-2.5 3-2.5 0-2 2-3.5 3.5-3C19 3.5 21.5 2.5 24 2.500s5 1 5.5 3c1.5-.5 3.5 1 3.5 3 1 0 2 .5 3 2.5-7-4-17-4-24 0z"
        fill="#fff"
      />
    )
  },
  ak: {
    name: 'Amiya',
    hair: '#8a5a44',
    hairBack: '#6d4434',
    eyes: ['#3f9fd8', '#3f9fd8'],
    legs: '#4a3a3a',
    shoes: '#1f2a44',
    sleeve: '#262b3d',
    behind: <path d="M12 18C7 26 6 34 3 41l5-2 1 5 6-9h9l8-3c4-3 5-9 4-14z" fill="#6d4434" />,
    body: (
      <>
        <path d="M18 31.500h12.500l4 13-5.5.5h-9l-5.5-.5z" fill="#262b3d" />
        <path d="M22 32h5.500l1.5 11h-8.500z" fill="#e9e6f2" />
        <path d="M20.3 42h9.500l.7 3h-11z" fill="#4b5fae" />
        <path d="M29 32l2 .2 2 9-1.5.3z" fill="#2fb7d8" />
      </>
    ),
    top: (
      <g className="chibi-ears">
        <path d="M15.5 8C12-1 12.5-7 15-10c3.5 3 5.5 9 5.5 16z" fill="#8a5a44" />
        <path d="M16.5 6c-2-6-2.2-9.5-1.4-12.500C17.3-3.5 18.5 1 18.7 5z" fill="#e8b7a4" />
        <path d="M27.5 6C28-1 31-6.5 35-8.500c1.5 4 0 11-3.5 16.500z" fill="#8a5a44" />
        <path d="M29.2 5.200C30 0 32-4 34-5.800c.5 3-.7 7.5-3 11.600z" fill="#e8b7a4" />
      </g>
    )
  },
  ef: {
    name: 'Endministrator',
    hair: '#3b3d47',
    hairBack: '#24262e',
    eyes: ['#e2b93c', '#e2b93c'],
    legs: '#26282f',
    shoes: '#15161b',
    sleeve: '#2f323b',
    behind: (
      <>
        <path d="M11 18c-2 5-1 10 1 14h24c2-4 3-9 1-14z" fill="#24262e" />
        <path d="M17 32l-7 15 6-1.5 2 2.5 13-1 5 1.5-4-16z" fill="#3a3e49" />
      </>
    ),
    body: (
      <>
        <path d={TORSO} fill="#eceef2" />
        <path d="M17 41h15l1 4H16z" fill="#26282f" />
        <path d="M16.5 32h4l-1.5 13.5-4.5.5zM28.5 32H32l3.5 14-4.5-.5z" fill="#2f323b" />
        <path d="M16 38h3.300l-.3 2h-3.500zM29.8 38h3.500l.5 2h-3.700z" fill="#f2d64b" />
      </>
    ),
    top: (
      <>
        <path d="M34 8l5 2.5-4 3z" fill="#f2d64b" />
        <path d="M31.5 6.500l4 8-1.5.8-4-8z" fill="#eceef2" />
      </>
    )
  },
  lc: {
    name: 'Dante',
    skin: '#26242b',
    hair: '#26242b',
    hairBack: '#26242b',
    eyes: ['#f2b13c', '#f2b13c'],
    legs: '#1d1b22',
    shoes: '#5a2a22',
    sleeve: '#a3282c',
    behind: (
      <path d="M16 31C11 36 9 43 7 50l6-1.500 3 2 4-2.500h8l4 2.500 3-2-2-17z" fill="#7d1d22" />
    ),
    body: (
      <>
        <path d="M18 31.500h12.500l3.5 15-5 .5-4.500-1-5 1-5-.5z" fill="#a3282c" />
        <path d="M21.500 31.500h6l-3 7.500z" fill="#f1ece4" />
        <path d="M23.800 32h1.500l1 6-1.700 2.500-1.700-2.500z" fill="#1d1b22" />
        <path d="M17 40.500h15.300l.4 2H16.600z" fill="#1d1b22" />
        <path d="M18 31.500l3.500 0 3 8-1 7.500h-1.200z" fill="#8c2126" />
        <path d="M31 31.500h-3.500l-3 8 1.500 7.500h1z" fill="#8c2126" />
      </>
    ),
    head: <ClockHead />
  },
  sp: {
    name: 'Gratia',
    hair: '#f6c46f',
    hairBack: '#dea04c',
    eyes: ['#e08a2c', '#e08a2c'],
    legs: '#33333d',
    shoes: '#e9e3da',
    sleeve: '#f6f3ee',
    behind: <path d="M12 18C6 26 6 36 1 43l6-1 1 5 7-8h10l8-6c3-4 4-10 3-15z" fill="#eab160" />,
    body: (
      <>
        <path d={TORSO} fill="#fbf9f5" />
        <path d="M18 39.500h12.500l2.5 5h-17.500z" fill="#efe9df" />
        <path d="M15.5 44.500h17.500l.7 1.800h-19z" fill="#4c8fc4" />
        <path d="M23.5 32h2.300l1 6-2.1 2-2.2-2z" fill="#3a7ab8" />
        <circle cx="18.5" cy="32.5" r="2" fill="#e6a34e" />
        <circle cx="30.8" cy="32.5" r="2" fill="#e6a34e" />
      </>
    ),
    top: (
      <g className="chibi-ears">
        <path d="M16 8C11 0 11-7 13-11c4.5 3 7 10 7 17z" fill="#eab160" />
        <path d="M16.8 6C13.5 0 13.2-5 13.8-8c2.7 3 4.3 8 4.5 13z" fill="#fbdcc4" />
        <path d="M27.5 6c0-7 2-13 6-16 2 5 1 12-2.5 18z" fill="#eab160" />
        <path d="M29 5c.2-5 1.7-9.5 4-12 .8 4-.3 8.7-2.5 13z" fill="#fbdcc4" />
        <circle cx="17.5" cy="7" r="2.3" fill="#fff" />
        <circle cx="30" cy="7" r="2.3" fill="#fff" />
      </g>
    )
  },
  czn: {
    name: 'Haru',
    hair: '#ead2a4',
    hairBack: '#cdb283',
    eyes: ['#8377c9', '#8377c9'],
    legs: '#fbe3d8',
    shoes: '#2a2b35',
    sleeve: '#f7f7fa',
    behind: <path d="M11 16c-2 9-2 18-1 27l5-2 2 2h15l2-2 5 2c1-9 1-18-1-27z" fill="#d9bf90" />,
    body: (
      <>
        <path d={TORSO} fill="#f7f7fa" />
        <path d={SKIRT} fill="#2a2b35" />
        <path d="M18.5 31.500h11.500l1 3-6.5 2.5-6.5-2.500z" fill="#2c3350" />
        <path d="M23 34h3l.8 5-2.3 2-2.3-2z" fill="#cf3b45" />
      </>
    ),
    top: (
      <>
        <path
          d="M11 13.500C13 6 18 4 24.3 4S35.5 6 37.5 13.500l-1.8.5C34 8.5 30 6.5 24.3 6.500S14.5 8.5 12.8 14z"
          fill="#2a2b35"
        />
        <circle cx="35" cy="13" r="2.8" fill="#fff" />
        <circle cx="34" cy="12.8" r=".8" fill="#2a2b35" />
        <circle cx="36.1" cy="12.8" r=".8" fill="#2a2b35" />
      </>
    )
  },
  ww: {
    name: 'Rover',
    hair: '#23262f',
    hairBack: '#14161d',
    eyes: ['#e8b83e', '#e8b83e'],
    legs: '#24262e',
    shoes: '#15161b',
    sleeve: '#2b2e37',
    // the long tail of her hair, and the sword at her back
    behind: (
      <>
        <path d="M6 24l3-1.500 27 20-1.500 2.500z" fill="#6f7685" />
        <path d="M6 24l3-1.500 5 3.700-2 2.500z" fill="#c9a24e" />
        <path d="M12 16C4 20 2 30 5 45l3-3 2 4c1-7 4-12 9-15z" fill="#1b1e26" />
      </>
    ),
    body: (
      <>
        <path d={TORSO} fill="#2b2e37" />
        <path d="M18 39.500h12.500l2.500 5h-17.500z" fill="#1d1f27" />
        <path d="M21 31.500h7l-1 7h-5z" fill="#e9e6df" />
        <path d="M24.500 32v8" stroke="#c9a24e" strokeWidth="1.2" />
        <path d="M17.200 38.300h14.800l.4 2h-15.600z" fill="#c9a24e" />
        <circle cx="30.500" cy="42" r="1.700" fill="#7fe3dc" />
      </>
    ),
    top: (
      <path
        d="M34 11.500l4.500-1.500.4 1.200-4.300 1.500zM34.500 14l4.300-.6.2 1.200-4.300.7z"
        fill="#e0b64c"
      />
    )
  },
  op: {
    name: 'Monad Eva',
    hair: '#f7a3ab',
    hairBack: '#dd7f8f',
    eyes: ['#d3304f', '#d3304f'],
    legs: '#33262f',
    shoes: '#e9f1f8',
    sleeve: '#e9f1f8',
    // long pink hair, and the blue blades of her skirt
    behind: (
      <>
        <path d="M12 15C1 19-3 30 2 44l4-4 1 6c1-8 5-13 11-17z" fill="#ee929d" />
        <path d="M13 20C6 25 4 32 6 40c2-6 6-10 12-13z" fill="#ffc0c3" />
        <path d="M20 38L8 52l13-7z" fill="#2c5fe0" />
        <path d="M20 40l-7 14 11-10z" fill="#4fd2f4" />
      </>
    ),
    body: (
      <>
        <path d={TORSO} fill="#f3f7fb" />
        <path d="M20.500 31.500h8l-1.500 3h-5z" fill="#2b2f3f" />
        <path d="M24.500 34l1.500 2.300-1.500 2.300-1.500-2.300z" fill="#4fd2f4" />
        <path d="M18 39.300h13.600l.4 1.900h-14.500z" fill="#8fa3ba" />
        <path d="M31 41l6 9-9-6.500z" fill="#2c5fe0" />
        <path d="M18 41h13l1 3.500h-15z" fill="#d9e6f1" />
      </>
    ),
    // her silver band, with a blue stone
    top: (
      <>
        <path
          d="M14 11.500C19 7 30 6.800 35.500 11"
          stroke="#eaf1f8"
          strokeWidth="2.400"
          strokeLinecap="round"
        />
        <path d="M13 7.500l3.500 4.500-5-.5zM36.500 7l-3 4.300 5-.3z" fill="#5fb8f5" />
        <path d="M25 5.500l1.600 2.700-1.600 2.700-1.600-2.700z" fill="#4fd2f4" />
      </>
    )
  },
  fgo: {
    name: 'Mash Kyrielight',
    hair: '#d9b3d4',
    hairBack: '#b98cb8',
    eyes: ['#8a62c4', '#8a62c4'],
    legs: '#3a3550',
    shoes: '#5a5476',
    sleeve: '#3a3550',
    // the round table, carried on her back as a shield
    behind: (
      <>
        <path
          d="M-1 24h8l3-9h5l3 9h8v14h-8l-3 14h-5l-3-14h-8z"
          fill="#2f2b47"
          stroke="#8f86b8"
          strokeWidth="1.400"
        />
        <circle cx="12.5" cy="31" r="8.500" fill="#453f66" stroke="#c9c1e6" strokeWidth="1.300" />
        <path d="M12.500 24.500l2 6.500-2 6.500-2-6.500z" fill="#e8dcae" />
        <path d="M6 31l6.500-1.600L19 31l-6.500 1.600z" fill="#e8dcae" />
      </>
    ),
    body: (
      <>
        <path d={TORSO} fill="#2c2840" />
        <path d="M20 32h9l1 3.500-5.500 2.800-5.500-2.800z" fill="#6f6796" />
        <path d="M24.500 34l1.300 2-1.300 2-1.300-2z" fill="#d8b6ff" />
        <path d="M18 41h13l3 5h-18.500z" fill="#6f6796" />
        <path d="M21.500 41l-1 5h7l-1-5z" fill="#2c2840" />
      </>
    ),
    // a lock over one eye, and her glasses
    top: (
      <>
        <path
          d="M33 9c4 3 5.500 9 4.500 15-1.200-2.500-3-4.500-5.500-5.500 1.500-3 1.800-6 1-9.500z"
          fill="#e6c6e1"
        />
        <g stroke="#3a3040" strokeWidth="1" fill="none">
          <rect x="15.500" y="19.500" width="7.500" height="6" rx="2.500" />
          <rect x="26" y="19.500" width="7.500" height="6" rx="2.500" />
          <path d="M23 22h3" />
        </g>
      </>
    )
  }
}

const arm = (x: number, sleeve: string, skin: string): ReactNode => (
  <>
    <path d={`M${x} 32.500v7`} stroke={sleeve} strokeWidth="4" strokeLinecap="round" />
    <circle cx={x} cy="41" r="1.9" fill={skin} />
  </>
)
const leg = (x: number, look: Look): ReactNode => (
  <>
    <path d={`M${x} 44v7`} stroke={look.legs} strokeWidth="4" strokeLinecap="round" />
    <path d={`M${x - 2.2} 50.500h4c1.7 0 2.9 1.2 2.9 3.500h-6.900z`} fill={look.shoes} />
  </>
)

/** Walks while the music plays, stands still (and blinks) while it is paused. Only a decoration. */
export function Chibi({
  game,
  walking
}: {
  game: GameId
  walking: boolean
}): React.JSX.Element | null {
  const added = isAddedId(game) && GAMES.find((g) => g.id === game)
  const look = Object.hasOwn(LOOKS, game) ? LOOKS[game] : added ? traveller(added.color) : null
  if (!look) return null
  const { skin = '#fde3d6', eyes } = look
  return (
    <svg
      className="chibi"
      data-character-name={look.name}
      data-walking={walking}
      viewBox="0 -12 48 66"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <g className="chibi-leg chibi-far">{leg(27.5, look)}</g>
      <g className="chibi-leg chibi-near">{leg(21, look)}</g>
      <g className="chibi-bob">
        <g className="chibi-behind">{look.behind}</g>
        <g className="chibi-arm chibi-far">{arm(31, look.sleeve, skin)}</g>
        {look.body}
        <g className="chibi-arm chibi-near">{arm(18, look.sleeve, skin)}</g>
        <g className="chibi-head">
          {look.head ?? (
            <>
              <circle cx="24.3" cy="18.5" r="13.8" fill={look.hairBack} />
              <ellipse cx="25" cy="21.5" rx="11.3" ry="9.8" fill={skin} />
              <g className="chibi-eyes">
                {[20.8, 30].map((x, i) => (
                  <g key={x}>
                    <ellipse cx={x} cy="22.8" rx="2.1" ry="3" fill="#2a2430" />
                    <ellipse cx={x} cy="23.7" rx="1.6" ry="2" fill={eyes[i]} />
                    <circle cx={x + 0.7} cy="21.5" r=".8" fill="#fff" />
                  </g>
                ))}
              </g>
              <ellipse cx="17.8" cy="26.3" rx="1.7" ry=".9" fill="#f59a9a" opacity=".6" />
              <ellipse cx="32.8" cy="26.3" rx="1.7" ry=".9" fill="#f59a9a" opacity=".6" />
              <path
                d="M24 27.200q1.5 1.4 3 0"
                stroke="#a8504f"
                strokeWidth=".9"
                strokeLinecap="round"
              />
              <path d={look.fringe ?? FRINGE} fill={look.hair} />
              {look.top}
            </>
          )}
        </g>
      </g>
    </svg>
  )
}
