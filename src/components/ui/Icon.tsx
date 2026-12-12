import type { CSSProperties } from 'react';
import {
  ArrowsClockwise,
  CalendarBlank,
  CaretDown,
  Door,
  FileText,
  Tray,
  LockOpen,
  MagnifyingGlass,
  MinusCircle,
  Plus,
  Receipt,
  Storefront,
  Trash,
  Camera,
  ChartBar,
  ChatCircle,
  CheckCircle,
  ClipboardText,
  FunnelSimple,
  Key,
  MagnifyingGlassMinus,
  Money,
  NotePencil,
  Phone,
  Printer,
  SquaresFour,
  UploadSimple,
  UserPlus,
  type Icon as PhosphorIcon,
  ArrowLeft,
  ArrowRight,
  Barbell,
  CloudSlash,
  Devices,
  Gear,
  Info,
  Medal,
  SignOut,
  Snowflake,
  Translate,
  UsersThree,
  TrendUp,
  TrendDown,
  Wallet,
  ArrowUp,
  ArrowDown,
  Scales,
  Cake,
  Certificate,
  CreditCard,
  Envelope,
  FirstAid,
  GenderNeuter,
  Palette,
  CalendarPlus,
  CaretLeft,
  DownloadSimple,
  FloppyDisk,
  Globe,
  Image,
  Package,
  SignIn,
  User,
  Warning,
  Bell,
  CalendarCheck,
  ClockCounterClockwise,
  CloudArrowUp,
  DotsThreeVertical,
  FilePdf,
  Lightning,
  Megaphone,
  Monitor,
  PushPin,
  Ticket,
  UserMinus,
  WarningCircle
} from '@phosphor-icons/react';

/**
 * Phosphor-backed icon set.
 *
 * The app used to draw icons with the Material Symbols web font from the
 * Google CDN. When that font fails to load the browser paints the icon's
 * NAME as text — a button reads "save", a page header reads "buildings" — and
 * no amount of CSS hides it reliably. Phosphor ships the glyphs as inline
 * SVGs in the bundle, so there is nothing to fail.
 *
 * Add a name here, then swap the `<span className="material-symbols-outlined">`
 * for `<Icon name="..." />`. Names are the Material ones so existing markup
 * reads the same.
 */
const ICONS: Record<string, PhosphorIcon> = {
  bar_chart: ChartBar,
  call: Phone,
  chat: ChatCircle,
  check_circle: CheckCircle,
  fact_check: ClipboardText,
  filter_list: FunnelSimple,
  payments: Money,
  photo_camera: Camera,
  print: Printer,
  refresh: ArrowsClockwise,
  sticky_note_2: NotePencil,
  grid_on: SquaresFour,
  group_add: UserPlus,
  key: Key,
  search_off: MagnifyingGlassMinus,
  upload_file: UploadSimple,
  add: Plus,
  remove: MinusCircle,
  delete: Trash,
  calendar_month: CalendarBlank,
  schedule: CaretDown,
  description: FileText,
  inbox: Tray,
  store: Storefront,
  lock_open: LockOpen,
  door_open: Door,
  close: Plus,
  search: MagnifyingGlass,
  inventory: Receipt,
  progress_activity: ArrowsClockwise,
  receipt_long: Receipt,
  block: Devices,
  devices: Devices,
  language: Translate,
  logout: SignOut,
  chevron_left: ArrowLeft,
  chevron_right: ArrowRight,
  cloud_off: CloudSlash,
  fitness_center: Barbell,
  group: UsersThree,
  info: Info,
  military_tech: Medal,
  remove_circle: MinusCircle,
  ac_unit: Snowflake,
  settings: Gear,
  trending_up: TrendUp,
  trending_down: TrendDown,
  account_balance_wallet: Wallet,
  arrow_upward: ArrowUp,
  arrow_downward: ArrowDown,
  scale: Scales,
  sync: ArrowsClockwise,
  phone: Phone,
  email: Envelope,
  gender: GenderNeuter,
  birth: Cake,
  medical: FirstAid,
  pay: CreditCard,
  plan: Certificate,
  theme: Palette,
  download: DownloadSimple,
  upload: UploadSimple,
  warning: Warning,
  calendar_add_on: CalendarPlus,
  login: SignIn,
  image: Image,
  web: Globe,
  autorenew: ArrowsClockwise,
  point_of_sale: Storefront,
  receipt: Receipt,
  arrow_forward_ios: CaretLeft,
  person: User,
  package_2: Package,
  save: FloppyDisk,
  add_a_photo: Camera,
  arrow_forward: ArrowRight,
  backup: CloudArrowUp,
  bolt: Lightning,
  campaign: Megaphone,
  confirmation_number: Ticket,
  error: WarningCircle,
  event_available: CalendarCheck,
  filter_alt: FunnelSimple,
  history: ClockCounterClockwise,
  keep: PushPin,
  more_vert: DotsThreeVertical,
  person_add: UserPlus,
  person_off: UserMinus,
  picture_as_pdf: FilePdf,
  translate: Translate,
  notifications: Bell,
  desktop_windows: Monitor,
};

export interface IconProps {
  /** Material Symbols name, mapped to a Phosphor glyph above. */
  name: string;
  /** Rendered size in px. Defaults to 20. */
  size?: number;
  className?: string;
  /** Inline style, e.g. a colour from a theme token. */
  style?: CSSProperties;
  /** Phosphor weight. Bold matches the old font's optical weight at UI sizes. */
  weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';
  'aria-hidden'?: boolean;
}

export default function Icon({
  name,
  size = 20,
  className = '',
  weight = 'bold',
  style,
  'aria-hidden': ariaHidden = true,
}: IconProps) {
  const Glyph = ICONS[name];
  if (!Glyph) {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.warn(`[Icon] no Phosphor mapping for "${name}"`);
    }
    return null;
  }
  return (
    <Glyph
      size={size}
      weight={weight}
      className={`shrink-0 ${className}`.trim()}
      style={style}
      aria-hidden={ariaHidden}
    />
  );
}

/**
 * Text-size class → px, for the codemod that converts
 * `<span className="material-symbols-outlined text-lg">` call sites.
 */
export const SIZE_BY_CLASS: Record<string, number> = {
  'text-xs': 12,
  'text-sm': 14,
  'text-base': 16,
  'text-lg': 18,
  'text-xl': 20,
  'text-2xl': 24,
  'text-3xl': 30,
  'text-4xl': 36,
  'text-5xl': 48,
};
