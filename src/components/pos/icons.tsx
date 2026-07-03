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
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3.2" stroke={color} strokeWidth={1.8} />
      <Path
        d="M12 3.5V5.5M12 18.5V20.5M20.5 12H18.5M5.5 12H3.5M17.7 6.3L16.3 7.7M7.7 16.3L6.3 17.7M17.7 17.7L16.3 16.3M7.7 7.7L6.3 6.3"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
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
