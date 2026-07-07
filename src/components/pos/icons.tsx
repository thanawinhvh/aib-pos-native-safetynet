import { Circle, Path, Rect, Svg } from 'react-native-svg';

export type IconProps = {
  size?: number;
  color?: string;
};

const DEFAULT_SIZE = 20;
const DEFAULT_COLOR = '#FFFFFF';

export function StarIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5L14.9 8.6L21.5 9.6L16.8 14.2L17.9 20.8L12 17.6L6.1 20.8L7.2 14.2L2.5 9.6L9.1 8.6L12 2.5Z"
        fill={color}
      />
    </Svg>
  );
}

export function GridIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill={color} />
      <Rect x="13.5" y="3.5" width="7" height="7" rx="1.5" fill={color} />
      <Rect x="3.5" y="13.5" width="7" height="7" rx="1.5" fill={color} />
      <Rect x="13.5" y="13.5" width="7" height="7" rx="1.5" fill={color} />
    </Svg>
  );
}

export function FlaskIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.5 3H14.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Path
        d="M10 3.5V9.8L4.7 18.2C4.1 19.2 4.8 20.5 6 20.5H18C19.2 20.5 19.9 19.2 19.3 18.2L14 9.8V3.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M7.5 15.5H16.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function DessertIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 10H20C20 15 16.5 19 12 19C7.5 19 4 15 4 10Z"
        fill={color}
      />
      <Path
        d="M8.5 10C8.5 7 10 4.5 12 4.5C14 4.5 15.5 7 15.5 10"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Path d="M9 19L9 21" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M15 19L15 21" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function GearIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  // A real gear silhouette (teeth around the rim), not rays around a dot —
  // the previous version was visually indistinguishable from a sun/brightness glyph.
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={1.8} />
      <Path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SearchIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="10.5" cy="10.5" r="6.5" stroke={color} strokeWidth={1.8} />
      <Path d="M19 19L15.2 15.2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function MinusIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12H19" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function PlusIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5V19M5 12H19" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function CheckIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5L9.5 17L19 6.5"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ReceiptIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 3H18V20.5L16 19L14 20.5L12 19L10 20.5L8 19L6 20.5V3Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path d="M9 8H15" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M9 12H15" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function PencilIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15.2 4.8L19.2 8.8L8.4 19.6L4 20.5L4.9 16.1L15.2 4.8Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path d="M13.5 6.5L17.5 10.5" stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}

export function PeopleIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="9" cy="8" r="3" stroke={color} strokeWidth={1.6} />
      <Path
        d="M3.5 19C3.5 15.7 6 13.5 9 13.5C12 13.5 14.5 15.7 14.5 19"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Path
        d="M14.5 14C17 14.3 18.9 16.2 18.9 19"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Circle cx="15.5" cy="8.3" r="2.3" stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}

export function ChevronDownIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 9L12 15L18 9"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SlidersIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 6H19" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M5 12H19" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M5 18H19" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx="9" cy="6" r="2" fill={color} />
      <Circle cx="16" cy="12" r="2" fill={color} />
      <Circle cx="11" cy="18" r="2" fill={color} />
    </Svg>
  );
}

export function ChartIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5.5 19V11" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M12 19V5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M18.5 19V14" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M3.5 21.5H20.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

// ─── Food-category icons (rail) ─────────────────────────────────────────────

export function ForkKnifeIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M8.5 3V21" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path
        d="M6 3V8C6 9.7 7 10.5 8.5 10.5C10 10.5 11 9.7 11 8V3"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Path
        d="M17 3C15 6.5 15 9.5 17 12V21"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function NoodleBowlIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 12H20C20 16.5 16.5 20 12 20C7.5 20 4 16.5 4 12Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M7 9.5L18.5 3" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M9.5 10.5L20.5 4.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M10 8.5V12" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M13 7V12" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function RicePlateIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.5 12C6.5 9 8.8 7 12 7C15.2 7 17.5 9 17.5 12"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <Path
        d="M4 12H20C20 14.8 17 16.5 12 16.5C7 16.5 4 14.8 4 12Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M10.2 3.2C10.2 4 10.8 4.3 10.8 5" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M13.4 3.2C13.4 4 14 4.3 14 5" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M8 19.5H16" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function FlameIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3C12.5 6 16.5 8 16.5 12.5C16.5 16.2 14.5 19 12 19C9.5 19 7.5 16.2 7.5 12.5C7.5 10.5 8.5 9 9.7 7.8C9.7 9.8 10.5 11 11.2 11C10.7 8.5 11 5.5 12 3Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M6 21.5H18" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function DrinkIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 5H17L15.8 20C15.7 20.6 15.2 21 14.6 21H9.4C8.8 21 8.3 20.6 8.2 20L7 5Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M7.4 9.5H16.6" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M12.7 5L15.2 1.8" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function SaladBowlIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 12.5H20C20 16.5 16.5 20 12 20C7.5 20 4 16.5 4 12.5Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path
        d="M12 12C11 8.5 12.5 5.5 16.5 4.5C17 8.5 15.2 11.2 12 12Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M12 12L9 7.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function TruckIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 7H13V16H3V7Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path
        d="M13 10H17.5L21 13.5V16H13V10Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Circle cx="7" cy="18" r="1.8" stroke={color} strokeWidth={1.8} />
      <Circle cx="17.5" cy="18" r="1.8" stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

export function MusicNoteIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 18V6L20 4V16"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="6" cy="18" r="3" stroke={color} strokeWidth={1.8} />
      <Circle cx="17" cy="16" r="3" stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

export function CustomerNoteIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 5.5H20V15.5H9.5L5.5 19V15.5H4V5.5Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M7.5 9.5H16.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M7.5 12.5H13" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

// ─── Global player controls ─────────────────────────────────────────────────

export function PlayIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M8 5.5L18.5 12L8 18.5V5.5Z" fill={color} />
    </Svg>
  );
}

export function PauseIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="7" y="5" width="3.5" height="14" rx="1" fill={color} />
      <Rect x="13.5" y="5" width="3.5" height="14" rx="1" fill={color} />
    </Svg>
  );
}

export function SkipBackIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M18 6L9.5 12L18 18V6Z" fill={color} />
      <Path d="M6.5 5.5V18.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function SkipForwardIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 6L14.5 12L6 18V6Z" fill={color} />
      <Path d="M17.5 5.5V18.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function XIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 6L18 18" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Path d="M18 6L6 18" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function QrCodeIcon({ size = DEFAULT_SIZE, color = DEFAULT_COLOR }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="3" width="7" height="7" rx="1" stroke={color} strokeWidth={1.8} />
      <Rect x="14" y="3" width="7" height="7" rx="1" stroke={color} strokeWidth={1.8} />
      <Rect x="3" y="14" width="7" height="7" rx="1" stroke={color} strokeWidth={1.8} />
      <Rect x="5.5" y="5.5" width="2" height="2" fill={color} />
      <Rect x="16.5" y="5.5" width="2" height="2" fill={color} />
      <Rect x="5.5" y="16.5" width="2" height="2" fill={color} />
      <Rect x="14" y="14" width="3" height="3" fill={color} />
      <Rect x="18.5" y="14" width="2.5" height="2.5" fill={color} />
      <Rect x="14" y="18.5" width="2.5" height="2.5" fill={color} />
      <Rect x="18" y="18" width="3" height="3" fill={color} />
    </Svg>
  );
}
