import {
  Baby, BookOpen, Briefcase, Bus, Cake, Car, Coffee, Coins, CreditCard, CupSoda, Droplet, Dumbbell, Film, Flower2, Fuel,
  Gamepad2, Gift, GraduationCap, Heart, HeartPulse, Hotel, House, Landmark, Laptop, Lightbulb, Mic, Music, Package,
  PawPrint, Pencil, PiggyBank, Pill, Pizza, Plane, Plug, Receipt, Repeat, Scissors, Shirt, ShoppingBag, ShoppingCart,
  Smartphone, Smile, Sparkles, Star, Stethoscope, Tag, Ticket, Train, TrendingUp, Tv, Umbrella, Users, Utensils, Wallet,
  Banknote, Wifi, Wrench, Bike, type LucideIcon,
} from 'lucide-react'
import { iconKind } from '../lib/catIcon'

/** 内置图标库（lucide，ISC 许可）。名字就是存进去的 'lu:名字'。 */
export const ICON_LIBRARY: Record<string, LucideIcon> = {
  Utensils, Coffee, CupSoda, Pizza, Cake, ShoppingCart, ShoppingBag, Shirt, Sparkles, Scissors,
  Car, Bus, Train, Bike, Fuel, Plane, House, Hotel, Lightbulb, Droplet,
  Wifi, Plug, Smartphone, Laptop, Tv, Gamepad2, Film, Music, Mic, Ticket,
  BookOpen, GraduationCap, Pencil, Briefcase, Pill, Stethoscope, HeartPulse, Dumbbell, PawPrint, Baby,
  Gift, Flower2, Users, Heart, Smile, Star, Umbrella, Wrench, Tag, Package,
  Wallet, Banknote, Coins, PiggyBank, CreditCard, TrendingUp, Landmark, Receipt, Repeat,
}

/** 画出分类图标：字 / emoji / 图标 / 照片。 */
export function CatGlyph({ icon, name, size = 18 }: { icon?: string | null; name: string; size?: number }) {
  const kind = iconKind(icon)
  if (kind === 'lib') {
    const I = ICON_LIBRARY[icon!.slice(3)]
    if (I) return <I size={size} strokeWidth={2.2} aria-hidden />
  }
  if (kind === 'img') return <img className="cat-img" src={icon!.slice(4)} alt="" />
  return <>{(kind === 'emoji' || kind === 'text') && icon ? icon : name[0] ?? '?'}</>
}
