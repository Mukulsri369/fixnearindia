import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface FeatureCardProps {
  title: string;
  description: string;
  Icon: LucideIcon;
  index?: number;
}

export function FeatureCard({ title, description, Icon, index = 0 }: FeatureCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.35, delay: Math.min(index, 5) * 0.06 }}
      whileHover={{ y: -3 }}
      className="glass-card card-interactive group flex flex-col items-start gap-4 rounded-2xl p-6"
    >
      <div className="brand-badge flex h-12 w-12 items-center justify-center rounded-xl text-primary-foreground transition-transform duration-200 group-hover:scale-105">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </motion.div>
  );
}
