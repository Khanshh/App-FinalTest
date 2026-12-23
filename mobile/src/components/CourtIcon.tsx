import {
  ArrowLeft, ArrowRight, BadgeCheck, Bell, Calendar, CalendarCheck, CalendarX, Camera, Car,
  Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, CircleAlert, CircleCheck, CircleHelp,
  CirclePlay, Clock, ClockAlert, CloudAlert, Copy, Download, Eye, EyeOff, Feather, FileText, Flag, GlassWater,
  House, Image, ImagePlus, Images, Info, KeyRound, Languages, LockKeyhole, Mail, MapPin, MapPinned, MessageCircle,
  MessageSquare, MessagesSquare, Minus, Moon, Navigation, Paperclip, Pencil, Phone, Plus, QrCode, RefreshCw,
  Search, SearchX, Send, Settings, Share2, ShieldCheck, ShowerHead, SlidersHorizontal, Snowflake, SquarePen,
  Star, Store, Sun, Tag, TicketPercent, Timer, TimerOff, Trash2, UserRound, Utensils, Wifi, X, type LucideIcon,
} from 'lucide-react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const glyphs: Record<string, LucideIcon> = {
  'white-balance-sunny': Sun, 'weather-night': Moon,
  house: House, search: Search, 'calendar-check': CalendarCheck, 'message-circle': MessageCircle,
  'user-round': UserRound, 'clock-alert': ClockAlert, send: Send, 'arrow-left': ArrowLeft,
  plus: Plus, 'square-pen': SquarePen, x: X, close: X, account: UserRound, 'arrow-right': ArrowRight,
  'alert-circle': CircleAlert, 'calendar-month': Calendar, 'calendar-remove': CalendarX, calendar: Calendar,
  'calendar-blank': Calendar, bell: Bell, badminton: Feather, camera: Camera, 'camera-plus': Camera,
  chat: MessageCircle, check: Check, circle: Circle, 'check-circle': CircleCheck, 'check-decagram': BadgeCheck,
  'chevron-down': ChevronDown, 'chevron-up': ChevronUp, 'chevron-left': ChevronLeft, 'chevron-right': ChevronRight,
  clock: Clock, cog: Settings, 'content-copy': Copy, delete: Trash2, directions: Navigation, download: Download,
  'file-document': FileText, 'file-pdf-box': FileText, flag: Flag, forum: MessagesSquare, 'help-circle': CircleHelp,
  image: Image, 'image-multiple': Images, 'image-plus': ImagePlus, information: Info, key: KeyRound, magnify: Search,
  'magnify-close': SearchX, 'map-marker': MapPin, 'map-search': MapPinned, 'message-text': MessageSquare,
  minus: Minus, paperclip: Paperclip, pencil: Pencil, phone: Phone, 'play-circle': CirclePlay, qrcode: QrCode,
  refresh: RefreshCw, 'share-variant': Share2, 'shield-check': ShieldCheck, star: Star, storefront: Store,
  'store-plus': Store, tag: Tag, 'theme-light-dark': Moon, 'ticket-percent': TicketPercent, timer: Timer,
  'timer-off': TimerOff, translate: Languages, 'trash-can': Trash2, 'tune-variant': SlidersHorizontal,
  email: Mail, lock: LockKeyhole, eye: Eye, 'eye-off': EyeOff, 'cloud-alert': CloudAlert, car: Car,
  shower: ShowerHead, 'cup-water': GlassWater, 'air-conditioner': Snowflake, food: Utensils, wifi: Wifi,
};

export function CourtIcon({ name, color, size }: { name: string; color?: string; size: number }) {
  const Glyph = glyphs[name.replace(/-outline$/, '')];
  return Glyph ? <Glyph accessible={false} size={size} color={color} strokeWidth={1.85} fill={name === 'star' ? color : 'none'} />
    : <MaterialCommunityIcons accessible={false} name={name as keyof typeof MaterialCommunityIcons.glyphMap} size={size} color={color} />;
}
