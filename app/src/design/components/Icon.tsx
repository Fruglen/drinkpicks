import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../tokens';

// Line icons copied from the prototype SVGs (24x24, round caps).
const paths = {
  back: [<Path key="a" d="M15 6l-6 6 6 6" />],
  chevronRight: [<Path key="a" d="M9 6l6 6-6 6" />],
  sparkle: [<Path key="a" d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />],
  sparkles: [
    <Path key="a" d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />,
    <Path key="b" d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z" />,
  ],
  bottle: [<Path key="a" d="M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z" />],
  glass: [<Path key="a" d="M5 4h14l-7 8z" />, <Path key="b" d="M12 12v7" />, <Path key="c" d="M8 20h8" />],
  friends: [
    <Circle key="a" cx="9" cy="8" r="3.5" />,
    <Path key="b" d="M2.5 20a6.5 6.5 0 0 1 13 0" />,
    <Path key="c" d="M16 4.5a3.5 3.5 0 0 1 0 7" />,
    <Path key="d" d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />,
  ],
  person: [<Circle key="a" cx="9" cy="8" r="3.5" />, <Path key="b" d="M2.5 20a6.5 6.5 0 0 1 13 0" />],
  truck: [
    <Path key="a" d="M3 6h11v10H3z" />,
    <Path key="b" d="M14 10h4l3 3v3h-7" />,
    <Circle key="c" cx="7" cy="18" r="2" />,
    <Circle key="d" cx="17" cy="18" r="2" />,
  ],
  bag: [
    <Path key="a" d="M5 8h14l-1.2 12a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9z" />,
    <Path key="b" d="M9 8V6a3 3 0 0 1 6 0v2" />,
  ],
  barcode: [
    <Path key="a" d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />,
    <Path key="b" d="M4 12h16" />,
  ],
  frame: [
    <Path key="a" d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />,
    <Circle key="b" cx="12" cy="12" r="3" />,
  ],
  bell: [<Path key="a" d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />, <Path key="b" d="M10 20a2 2 0 0 0 4 0" />],
  plus: [<Path key="a" d="M12 5v14M5 12h14" />],
  minus: [<Path key="a" d="M5 12h14" />],
  check: [<Path key="a" d="M5 12.5l4.5 4.5L19 7" />],
  arrowUp: [<Path key="a" d="M12 19V5M5 12l7-7 7 7" />],
  heart: [<Path key="a" d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />],
  close: [<Path key="a" d="M6 6l12 12M18 6L6 18" />],
  search: [<Circle key="a" cx="11" cy="11" r="6.5" />, <Path key="b" d="M16 16l4.5 4.5" />],
  star: [<Path key="a" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />],
  share: [<Path key="a" d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />, <Path key="b" d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />],
  gear: [
    <Circle key="a" cx="12" cy="12" r="3" />,
    <Path key="b" d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />,
  ],
  trash: [<Path key="a" d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />],
  calendar: [<Path key="a" d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />],
  pin: [<Path key="a" d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />, <Circle key="b" cx="12" cy="9.5" r="2.5" />],
  lock: [<Path key="a" d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />],
  globe: [<Circle key="a" cx="12" cy="12" r="8.5" />, <Path key="b" d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" />],
  camera: [<Path key="a" d="M4 8h3l2-3h6l2 3h3v11H4z" />, <Circle key="b" cx="12" cy="13" r="3.5" />],
  image: [<Path key="a" d="M4 5h16v14H4z" />, <Path key="b" d="M4 16l5-5 4 4 3-3 4 4" />, <Circle key="c" cx="15.5" cy="9" r="1.5" />],
  clock: [<Circle key="a" cx="12" cy="12" r="8.5" />, <Path key="b" d="M12 7.5V12l3 2" />],
  edit: [<Path key="a" d="M4 20h4L19 9l-4-4L4 16z" />],
  copy: [<Path key="a" d="M8 8h11v12H8z" />, <Path key="b" d="M5 16V4h11" />],
  gift: [<Path key="a" d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13" />, <Path key="b" d="M12 7S10.5 3 8 3.8 9.5 7 12 7zM12 7s1.5-4 4-3.2S14.5 7 12 7z" />],
  water: [<Path key="a" d="M12 3.5S6 10 6 14a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z" />],
  car: [<Path key="a" d="M5 16V12l2-5h10l2 5v4M3 16h18v3H3z" />, <Circle key="b" cx="7.5" cy="16" r="1.2" />, <Circle key="c" cx="16.5" cy="16" r="1.2" />],
  mic: [<Path key="a" d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z" />, <Path key="b" d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />],
  download: [<Path key="a" d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />, <Path key="b" d="M5 19h14" />],
  info: [<Circle key="a" cx="12" cy="12" r="8.5" />, <Path key="b" d="M12 11v5M12 7.8v.2" />],
  chart: [<Path key="a" d="M4 20h16" />, <Path key="b" d="M7 16v-5M12 16V6M17 16v-8" />],
  refresh: [<Path key="a" d="M19 12a7 7 0 1 1-2.05-4.95" />, <Path key="b" d="M19 4.5V9h-4.5" />],
  flashlight: [<Path key="a" d="M7 3h10v4l-3 4v10h-4V11L7 7z" />, <Path key="b" d="M7 7h10M12 14v2" />],
} as const;

export type IconName = keyof typeof paths;

type Props = { name: IconName; size?: number; color?: string; strokeWidth?: number; filled?: boolean };

export function Icon({ name, size = 22, color = colors.brass, strokeWidth = 1.9, filled = false }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}>
      {paths[name]}
    </Svg>
  );
}
