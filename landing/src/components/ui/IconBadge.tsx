import type { ReactNode } from "react";

interface IconBadgeProps {
  children: ReactNode;
  className?: string;
}

export default function IconBadge({ children, className = "" }: IconBadgeProps) {
  return (
    <div
      className={`inline-flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-400 ${className}`}
    >
      {children}
    </div>
  );
}
