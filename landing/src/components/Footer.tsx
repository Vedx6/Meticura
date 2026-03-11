import { Cpu } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-white/5 py-12 px-8">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-2 text-white font-semibold">
          <Cpu size={18} className="text-indigo-400" />
          Meticura
        </div>
        <p className="text-sm text-gray-500">
          &copy; {new Date().getFullYear()} Meticura. Built for the LOOP
          Hackathon.
        </p>
        <div className="flex gap-6 text-sm text-gray-500">
          <a href="#" className="hover:text-white transition-colors">
            GitHub
          </a>
          <a href="#" className="hover:text-white transition-colors">
            Docs
          </a>
        </div>
      </div>
    </footer>
  );
}
