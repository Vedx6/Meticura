import { motion } from "framer-motion";
import { GitCommit, GitPullRequest, AlertTriangle, Timer } from "lucide-react";
import SectionHeader from "../ui/SectionHeader";
import signalsIllustration from "../../assets/undraw_remote-meeting_kqj0.svg";

const signals = [
  {
    icon: <GitCommit size={18} />,
    label: "Commit Velocity",
    desc: "Track commit frequency and patterns across teams.",
    color: "text-cyan-400",
    bg: "bg-cyan-500/10",
  },
  {
    icon: <GitPullRequest size={18} />,
    label: "PR Throughput",
    desc: "Monitor pull request lifecycle from open to merge.",
    color: "text-purple-400",
    bg: "bg-purple-500/10",
  },
  {
    icon: <AlertTriangle size={18} />,
    label: "Risk Alerts",
    desc: "Surface high-risk changes before they reach production.",
    color: "text-amber-400",
    bg: "bg-amber-500/10",
  },
  {
    icon: <Timer size={18} />,
    label: "Sprint Tempo",
    desc: "Measure sprint progress against predicted velocity.",
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
  },
];

export default function LiveSignals() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="Live Developer Signals"
          subtitle="Real-time metrics flowing from your development workflow into actionable intelligence."
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <motion.img
            src={signalsIllustration}
            alt="Developer collaboration illustration"
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-md mx-auto"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {signals.map((sig, i) => (
              <motion.div
                key={sig.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
                whileHover={{ y: -4 }}
                className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-5 shadow-xl"
              >
                <div
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-lg ${sig.bg} ${sig.color} mb-3`}
                >
                  {sig.icon}
                </div>
                <h4 className="text-sm font-semibold text-white mb-1">
                  {sig.label}
                </h4>
                <p className="text-xs text-gray-400 leading-relaxed">
                  {sig.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
