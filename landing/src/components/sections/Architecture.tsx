import { motion } from "framer-motion";
import {
  Database,
  Server,
  MonitorDot,
  Bot,
  Globe,
  Lock,
} from "lucide-react";
import SectionHeader from "../ui/SectionHeader";

const stack = [
  { icon: <Server size={20} />, name: "FastAPI", role: "Backend API" },
  { icon: <Database size={20} />, name: "Supabase", role: "Database & Auth" },
  { icon: <MonitorDot size={20} />, name: "React + Vite", role: "Frontend" },
  { icon: <Bot size={20} />, name: "Gemini AI", role: "LLM Engine" },
  { icon: <Globe size={20} />, name: "WebSockets", role: "Real-time" },
  { icon: <Lock size={20} />, name: "JWT", role: "Authentication" },
];

export default function Architecture() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="Architecture"
          subtitle="Modular, event-driven architecture built for speed and extensibility."
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
          {stack.map((tech, i) => (
            <motion.div
              key={tech.name}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3, delay: i * 0.08 }}
              whileHover={{ y: -4 }}
              className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-5 text-center shadow-xl"
            >
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-400 mb-3">
                {tech.icon}
              </div>
              <div className="text-sm font-semibold text-white">
                {tech.name}
              </div>
              <div className="text-xs text-gray-500 mt-1">{tech.role}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
