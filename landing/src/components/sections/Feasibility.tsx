import { motion } from "framer-motion";
import { CheckCircle } from "lucide-react";
import SectionHeader from "../ui/SectionHeader";
import feasibilityIllustration from "../../assets/undraw_plan-mode_rs7h.svg";

const milestones = [
  {
    phase: "Phase 1 — Foundation",
    items: [
      "FastAPI backend with JWT authentication",
      "WebSocket real-time infrastructure",
      "Supabase database integration",
      "React frontend with auth shell",
    ],
  },
  {
    phase: "Phase 2 — Intelligence",
    items: [
      "GitHub webhook ingestion pipeline",
      "LLM-powered risk scoring engine",
      "PR complexity & hotspot analysis",
      "Developer expertise knowledge graph",
    ],
  },
  {
    phase: "Phase 3 — Prediction",
    items: [
      "Sprint failure prediction models",
      "CI/CD failure forecasting",
      "Cross-project risk detection",
      "AI-driven sprint retrospectives",
    ],
  },
];

export default function Feasibility() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="Feasibility & Roadmap"
          subtitle="Built incrementally with proven technologies and clear milestones."
        />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {milestones.map((milestone, i) => (
            <motion.div
              key={milestone.phase}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.15 }}
              className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-6 shadow-xl"
            >
              <h3 className="text-lg font-semibold text-white mb-4">
                {milestone.phase}
              </h3>
              <ul className="space-y-3">
                {milestone.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-sm text-gray-400"
                  >
                    <CheckCircle
                      size={16}
                      className="shrink-0 mt-0.5 text-indigo-400"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
        <motion.img
          src={feasibilityIllustration}
          alt="Project roadmap illustration"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-12 mx-auto w-full max-w-sm"
        />
      </div>
    </section>
  );
}
