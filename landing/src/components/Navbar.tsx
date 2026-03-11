import { motion } from "framer-motion";
import { Cpu } from "lucide-react";
import Button from "./ui/Button";

export default function Navbar() {
  return (
    <motion.nav
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="fixed top-0 inset-x-0 z-50 bg-[#0B0B0C]/80 backdrop-blur-xl border-b border-white/5"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between px-8 py-4">
        <a href="/" className="flex items-center gap-2 text-white font-semibold text-lg">
          <Cpu size={22} className="text-indigo-400" />
          Meticura
        </a>

        <div className="hidden md:flex items-center gap-8 text-sm text-gray-400">
          <a href="#innovation" className="hover:text-white transition-colors">
            Innovation
          </a>
          <a href="#architecture" className="hover:text-white transition-colors">
            Architecture
          </a>
          <a href="#impact" className="hover:text-white transition-colors">
            Impact
          </a>
          <a href="#feasibility" className="hover:text-white transition-colors">
            Roadmap
          </a>
        </div>

        <Button variant="ghost" size="sm">
          Get Started
        </Button>
      </div>
    </motion.nav>
  );
}
