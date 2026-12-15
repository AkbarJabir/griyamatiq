import {
  Briefcase,
  Clapperboard,
  Cpu,
  Headset,
  Palette,
  Target,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import type { LogEntry } from "@/lib/office/types";

export type ActorKey = LogEntry["actor"];

export const actorMeta: Record<
  ActorKey,
  {
    label: string;
    Icon: LucideIcon;
    iconBox: string;
    text: string;
  }
> = {
  desainer: {
    label: "Desainer",
    Icon: Palette,
    iconBox: "bg-brand-700 text-white dark:bg-brand-600 dark:text-white",
    text: "text-brand-600 dark:text-brand-400",
  },
  video: {
    label: "Editor Video",
    Icon: Clapperboard,
    iconBox: "bg-brand-700 text-white dark:bg-brand-600 dark:text-white",
    text: "text-brand-600 dark:text-brand-400",
  },
  cs: {
    label: "Agen CS",
    Icon: Headset,
    iconBox: "bg-brand-700 text-white dark:bg-brand-600 dark:text-white",
    text: "text-brand-600 dark:text-brand-400",
  },
  kualifikasi: {
    label: "Kualifikasi",
    Icon: Target,
    iconBox: "bg-brand-700 text-white dark:bg-brand-600 dark:text-white",
    text: "text-brand-600 dark:text-brand-400",
  },
  manajer: {
    label: "Manajer",
    Icon: Briefcase,
    iconBox: "bg-brand-700 text-white dark:bg-brand-600 dark:text-white",
    text: "text-brand-600 dark:text-brand-400",
  },
  bos: {
    label: "Bos",
    Icon: UserCheck,
    iconBox: "bg-accent text-white",
    text: "text-accent",
  },
  sistem: {
    label: "Sistem",
    Icon: Cpu,
    iconBox: "bg-slate-600 text-white dark:bg-slate-700 dark:text-white",
    text: "text-slate-500 dark:text-slate-400",
  },
};
