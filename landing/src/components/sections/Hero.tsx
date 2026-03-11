import { motion } from "framer-motion";
import { Sparkles, ArrowRight } from "lucide-react";
import Button from "../ui/Button";
import heroIllustration from "../../assets/undraw_document-warning_2es6.svg";

export default function Hero() {
  return (
    <section className="relative py-32 px-8 overflow-hidden">
      {/* Gradient orb background */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative max-w-7xl mx-auto text-center">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 mb-8 bg-white/5 backdrop-blur-xl border border-white/10 rounded-lg text-sm text-gray-300"
        >
          <Sparkles size={14} className="text-indigo-400" />
          AI-Driven Project Intelligence
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-5xl md:text-6xl lg:text-7xl font-semibold tracking-tight text-white leading-tight"
        >
          AI That Predicts Project
          <br />
          <span className="bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-500 bg-clip-text text-transparent">
            Failures Before They Happen
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-6 text-gray-400 text-xl max-w-3xl mx-auto leading-relaxed"
        >
          Predict sprint delays, PR risks, CI failures, and team blockers before
          they impact delivery. Real-time intelligence powered by AI, developer
          activity, and predictive models.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-10 flex justify-center gap-4 flex-wrap"
        >
          <Button variant="primary" size="lg" icon={<ArrowRight size={18} />}>
            Explore Platform
          </Button>
          <Button variant="outline" size="lg">
            View Architecture
          </Button>
        </motion.div>

        <motion.img
          src={heroIllustration}
          alt="Project risk warning illustration"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-16 mx-auto w-full max-w-lg"
        />
      </div>
    </section>
  );
}
