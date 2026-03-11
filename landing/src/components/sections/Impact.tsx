import { motion } from "framer-motion";
import { TrendingUp, Clock, Users, Zap } from "lucide-react";
import SectionHeader from "../ui/SectionHeader";
import impactIllustration from "../../assets/undraw_counting-stars_1fur.svg";

const stats = [
  {
    icon: <TrendingUp size={24} />,
    value: "40%",
    label: "Fewer Sprint Failures",
    description: "Predictive models catch risks before sprint commitment.",
  },
  {
    icon: <Clock size={24} />,
    value: "3x",
    label: "Faster Risk Detection",
    description: "Real-time signals replace end-of-sprint surprises.",
  },
  {
    icon: <Users size={24} />,
    value: "60%",
    label: "Better Review Assignment",
    description: "Expertise mapping routes PRs to the right reviewers.",
  },
  {
    icon: <Zap size={24} />,
    value: "2x",
    label: "CI/CD Reliability",
    description: "Failure forecasting reduces pipeline flakiness.",
  },
];

export default function Impact() {
  return (
    <section className="py-28 px-8">
      <div className="max-w-7xl mx-auto">
        <SectionHeader
          title="Measurable Impact"
          subtitle="Quantifiable improvements across the software delivery lifecycle."
        />
        <motion.img
          src={impactIllustration}
          alt="Measurable impact illustration"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-xs mx-auto mb-12"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-6 text-center shadow-xl"
            >
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-lg bg-indigo-500/10 text-indigo-400 mb-4">
                {stat.icon}
              </div>
              <div className="text-4xl font-semibold text-white mb-1">
                {stat.value}
              </div>
              <div className="text-sm font-medium text-white mb-2">
                {stat.label}
              </div>
              <p className="text-gray-400 text-sm">{stat.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
