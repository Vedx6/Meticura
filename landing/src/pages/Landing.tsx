import Navbar from "../components/Navbar";
import Hero from "../components/sections/Hero";
import Innovation from "../components/sections/Innovation";
import Complexity from "../components/sections/Complexity";
import Impact from "../components/sections/Impact";
import Feasibility from "../components/sections/Feasibility";
import Architecture from "../components/sections/Architecture";
import LiveSignals from "../components/sections/LiveSignals";
import AIEngine from "../components/sections/AIEngine";
import Footer from "../components/Footer";

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      {/* spacer for fixed navbar */}
      <div className="pt-20" />

      <Hero />

      <div id="innovation">
        <Innovation />
      </div>

      <Complexity />

      <div id="impact">
        <Impact />
      </div>

      <div id="feasibility">
        <Feasibility />
      </div>

      <div id="architecture">
        <Architecture />
      </div>

      <LiveSignals />
      <AIEngine />
      <Footer />
    </div>
  );
}
