import { motion } from "framer-motion";
import { Brain, BarChart3, MessageSquare } from "lucide-react";
import SectionHeader from "../ui/SectionHeader";
import GlassCard from "../ui/GlassCard";
import aiIllustration from "../../assets/undraw_grading-papers_lty0.svg";

const engines = [
  {
    icon: <Brain size={20} />,
    title: "Predictive Intelligence",
    description:
      "LLM-powered models analyze code changes, developer interactions, and sprint data to generate predictive risk scores and actionable recommendations.",
  },
  {
    icon: <MessageSquare size={20} />,
    title: "Smart Communication Analysis",
    description:
      "AI reads PR comments, commit messages, and sprint discussions to detect misalignment, knowledge gaps, and collaboration bottlenecks.",
  },
  {
    icon: <BarChart3 size={20} />,
    title: "AI Sprint Retrospectives",
    description:
      "Automated retrospective insights generated from sprint telemetry — what went wrong, what patterns to watch, and suggested process improvements.",
  },
];

export default function AIEngine() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="AI Intelligence Engine"
          subtitle="Three layers of AI working together to keep your projects on track."
        />
        <motion.img
          src={aiIllustration}
          alt="AI analysis illustration"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-xs mx-auto mb-12"
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {engines.map((engine, i) => (
            <motion.div
              key={engine.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.12 }}
            >
              <GlassCard
                icon={engine.icon}
                title={engine.title}
                description={engine.description}
              >
                {null}
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
