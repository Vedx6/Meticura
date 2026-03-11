import { motion } from "framer-motion";
import { Layers, GitBranch, Server, Workflow } from "lucide-react";
import SectionHeader from "../ui/SectionHeader";
import GlassCard from "../ui/GlassCard";
import complexityIllustration from "../../assets/undraw_progressive-web-app_c4uq.svg";

const layers = [
  {
    title: "Data Ingestion Layer",
    description:
      "GitHub webhooks, CI/CD events, and Jira updates flow through a unified event pipeline for real-time processing.",
    icon: <Workflow size={20} />,
  },
  {
    title: "Intelligence Engine",
    description:
      "LLM-powered analysis combines with statistical models to generate actionable risk scores and predictions.",
    icon: <Layers size={20} />,
  },
  {
    title: "Knowledge Graph",
    description:
      "Developer expertise, code ownership, and dependency relationships form a queryable knowledge graph.",
    icon: <GitBranch size={20} />,
  },
  {
    title: "API & Realtime Layer",
    description:
      "FastAPI backend with WebSocket support delivers predictions and alerts to the dashboard in real time.",
    icon: <Server size={20} />,
  },
];

export default function Complexity() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="System Complexity"
          subtitle="A multi-layered architecture designed for real-time intelligence at scale."
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {layers.map((layer, i) => (
              <motion.div
                key={layer.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
              >
                <GlassCard
                  icon={layer.icon}
                  title={layer.title}
                  description={layer.description}
                >
                  {null}
                </GlassCard>
              </motion.div>
            ))}
          </div>
          <motion.img
            src={complexityIllustration}
            alt="System architecture illustration"
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="w-full max-w-md mx-auto"
          />
        </div>
      </div>
    </section>
  );
}
