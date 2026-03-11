# Landing Page Architecture
AI Driven Project Intelligence

Tech Stack

Vite
React
TypeScript
TailwindCSS
Framer Motion
Lucide Icons

---

# Install Dependencies

npm install framer-motion
npm install lucide-react
npm install @tabler/icons-react
npm install react-icons

---

# Folder Structure

src

components
ui
Button.tsx
GlassCard.tsx

sections
Hero.tsx
Innovation.tsx
Complexity.tsx
Impact.tsx
Feasibility.tsx

pages
Landing.tsx

---

# Hero Section

Goal

Explain platform in 5 seconds.

Message

AI That Predicts Project Failures Before They Happen

---

Hero.tsx

```tsx
import { motion } from "framer-motion"

export default function Hero() {

return (

<section className="py-32 px-8">

<div className="max-w-7xl mx-auto text-center">

<motion.h1
initial={{opacity:0,y:20}}
animate={{opacity:1,y:0}}
className="text-6xl font-semibold text-white"
>

AI Driven Project Intelligence

</motion.h1>

<p className="mt-6 text-gray-400 text-xl max-w-3xl mx-auto">

Predict sprint delays, PR risks, CI failures, and team blockers
before they impact delivery.

</p>

<div className="mt-10 flex justify-center gap-4">

<button className="px-6 py-3 bg-indigo-600 rounded-lg">
Explore Platform
</button>

<button className="px-6 py-3 border border-white/10 rounded-lg">
View Architecture
</button>

</div>

</div>

</section>

)
}