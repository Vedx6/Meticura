import {
  Brain,
  GitPullRequest,
  Activity,
  Shield,
  Cpu,
  Network,
} from "lucide-react";
import SectionHeader from "../ui/SectionHeader";
import FeatureCard from "../ui/FeatureCard";

const features = [
  {
    title: "Predictive Risk Engine",
    description:
      "AI models analyze sprint velocity, commit patterns, and historical data to forecast project risks before they materialize.",
    icon: <Brain size={20} />,
  },
  {
    title: "PR Risk Prediction",
    description:
      "Automatically score pull requests based on code complexity, file hotspots, reviewer availability, and dependency chains.",
    icon: <GitPullRequest size={20} />,
  },
  {
    title: "Real-time Developer Signals",
    description:
      "Monitor developer activity, commit frequency, and collaboration patterns to surface blockers early.",
    icon: <Activity size={20} />,
  },
  {
    title: "CI/CD Failure Forecasting",
    description:
      "Predict pipeline failures before they happen by analyzing build history, test flakiness, and infrastructure patterns.",
    icon: <Shield size={20} />,
  },
  {
    title: "Developer Expertise Mapping",
    description:
      "Build a knowledge graph of who knows what, enabling smarter code review assignments and cross-team collaboration.",
    icon: <Cpu size={20} />,
  },
  {
    title: "Cross-Project Risk Detection",
    description:
      "Identify hidden dependencies and cascading risks across multiple repositories and microservices.",
    icon: <Network size={20} />,
  },
];

export default function Innovation() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="Innovation That Matters"
          subtitle="Every feature is designed to catch project failures early, reduce developer toil, and keep delivery on track."
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((f, i) => (
            <FeatureCard
              key={f.title}
              title={f.title}
              description={f.description}
              icon={f.icon}
              index={i}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
