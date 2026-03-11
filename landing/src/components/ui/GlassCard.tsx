import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface GlassCardProps {
  children: ReactNode;
  icon?: ReactNode;
  title?: string;
  description?: string;
  className?: string;
}

export default function GlassCard({
  children,
  icon,
  title,
  description,
  className = "",
}: GlassCardProps) {
  return (
    <motion.div
      whileHover={{ y: -4, boxShadow: "0 8px 32px rgba(99,102,241,0.15)" }}
      transition={{ duration: 0.25 }}
      className={`bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-6 shadow-xl ${className}`}
    >
      {icon && (
        <div className="mb-4 inline-flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-400">
          {icon}
        </div>
      )}
      {title && (
        <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      )}
      {description && (
        <p className="text-gray-400 text-sm leading-relaxed">{description}</p>
      )}
      {children}
    </motion.div>
  );
}
