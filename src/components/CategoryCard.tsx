import { motion } from "framer-motion";
import {
  Activity,
  Battery,
  Cpu,
  Droplet,
  Factory,
  HeartPulse,
  Laptop,
  Monitor,
  Printer,
  Settings,
  Snowflake,
  Sun,
  Video,
  Wind,
  Wrench,
  Zap,
} from "lucide-react";

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  laptop: Laptop,
  desktop: Monitor,
  battery: Battery,
  zap: Zap,
  activity: Activity,
  droplet: Droplet,
  snowflake: Snowflake,
  wind: Wind,
  printer: Printer,
  video: Video,
  sun: Sun,
  factory: Factory,
  cpu: Cpu,
  "heart-pulse": HeartPulse,
  wrench: Wrench,
  settings: Settings,
};

interface CategoryCardProps {
  name: string;
  icon: string;
  description?: string;
  index?: number;
}

export function CategoryCard({ name, icon, description, index = 0 }: CategoryCardProps) {
  const Icon = iconMap[icon] ?? Wrench;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.04 }}
      whileHover={{ y: -4 }}
      className="glass-card card-interactive group relative flex flex-col items-start gap-3 rounded-2xl p-5"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border/50 bg-secondary/80 text-secondary-foreground backdrop-blur-sm transition-all duration-200 group-hover:scale-105 group-hover:border-white/25 group-hover:bg-primary group-hover:text-primary-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <h3 className="font-semibold text-foreground">{name}</h3>
        {description ? <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{description}</p> : null}
      </div>
    </motion.div>
  );
}
