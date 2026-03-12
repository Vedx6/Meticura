import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  TrendingUp, 
  Shield, 
  Zap, 
  Users, 
  GitBranch, 
  BarChart3, 
  ArrowRight,
  CheckCircle,
  Star
} from 'lucide-react';

const LandingPage = () => {
<<<<<<< HEAD
  const features = [
    {
      icon: <BarChart3 className="w-6 h-6" />,
      title: "Advanced Analytics",
      description: "Real-time insights into team performance and project metrics with beautiful visualizations."
    },
    {
      icon: <GitBranch className="w-6 h-6" />,
      title: "Git Integration",
      description: "Seamlessly connect with GitLab and GitHub to track commits, PRs, and code reviews."
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: "Team Management",
      description: "Manage workloads, track tasks, and optimize team allocation with AI-powered insights."
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: "Risk Prediction",
      description: "ML-powered risk assessment to identify and mitigate project bottlenecks before they happen."
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: "CI/CD Forecasting",
      description: "Predict build times and deployment success rates to plan sprints effectively."
    },
    {
      icon: <TrendingUp className="w-6 h-6" />,
      title: "PR Prioritization",
      description: "Intelligent PR queue management to focus on what matters most."
    }
  ];

  const stats = [
    { value: "50+", label: "Team Members" },
    { value: "100+", label: "Projects" },
    { value: "99.9%", label: "Uptime" },
    { value: "10x", label: "Faster Planning" }
  ];

  const testimonials = [
    {
      name: "Sarah Chen",
      role: "Engineering Lead at TechCorp",
      content: "Meticura transformed how we manage our engineering teams. The AI insights are game-changing!",
      avatar: "SC"
    },
    {
      name: "Michael Rodriguez",
      role: "CTO at StartupX",
      content: "The risk prediction feature saved us from multiple project delays. Highly recommended!",
      avatar: "MR"
    },
    {
      name: "Emily Watson",
      role: "PM at EnterpriseCo",
      content: "Beautiful interface and powerful analytics. Our team productivity increased by 40%.",
      avatar: "EW"
    }
  ];
=======
  const [prStats, setPrStats] = useState(null);

  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
    fetch(`${apiBase}/api/v1/risk/pr-summary`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setPrStats(data); })
      .catch(() => {});
  }, []);

  const totalPRs = prStats ? prStats.open_prs : null;
  const inReview = prStats
    ? (prStats.details || []).filter((d) => d.risk_level !== 'LOW').length
    : null;
  const riskScore = prStats ? prStats.level : null;
>>>>>>> 06b68c171b63654ec483fabd986c6a6ca55f11d0

  return (
    <div className="min-h-screen bg-[#F8FAFC] overflow-hidden">
      {/* Animated Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-indigo-200 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-200 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob animation-delay-2000"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-pink-200 rounded-full mix-blend-multiply filter blur-3xl opacity-70 animate-blob animation-delay-4000"></div>
      </div>

      {/* Navigation */}
      <nav className="relative z-10 glass-nav sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-2">
              <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2 rounded-xl shadow-lg">
                <TrendingUp className="text-white w-6 h-6" />
              </div>
              <span className="text-xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                Meticura
              </span>
            </div>
            <div className="hidden md:flex items-center gap-8">
              <a href="#features" className="text-slate-600 hover:text-indigo-600 transition-colors font-medium">Features</a>
              <a href="#testimonials" className="text-slate-600 hover:text-indigo-600 transition-colors font-medium">Testimonials</a>
              <a href="#pricing" className="text-slate-600 hover:text-indigo-600 transition-colors font-medium">Pricing</a>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/login" className="text-slate-600 hover:text-indigo-600 font-medium transition-colors">
                Sign In
              </Link>
              <Link to="/register" className="btn-primary">
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative z-10 pt-20 pb-32 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 text-sm font-medium mb-8">
              <Star className="w-4 h-4 fill-indigo-600" />
              Trusted by 500+ engineering teams worldwide
            </div>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold text-[#0F172A] leading-tight mb-6">
              Ship Faster with
              <span className="block bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
                Intelligent Insights
              </span>
            </h1>
            <p className="text-xl text-slate-600 mb-10 max-w-2xl mx-auto leading-relaxed">
              Meticura uses AI to predict risks, optimize team workloads, and streamline your development workflow. 
              Stop guessing and start planning with data.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/register" className="btn-primary text-lg px-8 py-4 flex items-center gap-2 group">
                Start Free Trial
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a href="#demo" className="btn-secondary text-lg px-8 py-4">
                Watch Demo
              </a>
            </div>
          </div>

          {/* Hero Image / Dashboard Preview */}
          <div className="mt-20 relative">
            <div className="glass-card p-2 rounded-3xl shadow-2xl">
              <div className="bg-white rounded-2xl overflow-hidden">
                <div className="bg-slate-100 px-4 py-3 flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-400"></div>
                  <div className="w-3 h-3 rounded-full bg-yellow-400"></div>
                  <div className="w-3 h-3 rounded-full bg-green-400"></div>
                </div>
                <div className="p-6 grid grid-cols-3 gap-4">
                  <div className="col-span-2 glass-card-hover p-4 rounded-xl">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-semibold text-slate-700">Team Performance</h3>
                      <span className="text-green-600 text-sm font-medium">+12.5%</span>
                    </div>
<<<<<<< HEAD
                    <div className="h-32 bg-gradient-to-r from-indigo-100 to-purple-100 rounded-lg flex items-end justify-around p-4">
                      {[65, 80, 45, 90, 70, 85, 60].map((height, i) => (
                        <div key={i} className="w-8 bg-gradient-to-t from-indigo-500 to-purple-500 rounded-t" style={{ height: `${height}%` }}></div>
                      ))}
                    </div>
                  </div>
                  <div className="glass-card-hover p-4 rounded-xl">
                    <h3 className="font-semibold text-slate-700 mb-4">Active Tasks</h3>
                    <div className="text-3xl font-bold text-indigo-600">24</div>
                    <p className="text-sm text-slate-500">Across 3 projects</p>
                  </div>
                  <div className="glass-card-hover p-4 rounded-xl">
                    <h3 className="font-semibold text-slate-700 mb-4">Risk Score</h3>
                    <div className="text-3xl font-bold text-green-600">Low</div>
                    <p className="text-sm text-slate-500">All systems healthy</p>
                  </div>
                  <div className="col-span-2 glass-card-hover p-4 rounded-xl">
                    <h3 className="font-semibold text-slate-700 mb-4">Recent Activity</h3>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                        <span className="text-sm text-slate-600">PR #234 merged</span>
=======
                    {/* Main content */}
                    <div className="col-span-12 lg:col-span-10 space-y-4">
                      {/* Stats row */}
                      <div className="grid grid-cols-4 gap-4">
                        {[
                          { label: 'Total PRs', value: totalPRs !== null ? String(totalPRs) : '—', color: 'from-blue-500 to-cyan-500' },
                          { label: 'In Review', value: inReview !== null ? String(inReview) : '—', color: 'from-purple-500 to-pink-500' },
                          { label: 'Merged', value: '—', color: 'from-emerald-500 to-teal-500' },
                          { label: 'Risk Score', value: riskScore || '—', color: riskScore === 'HIGH' ? 'from-red-500 to-rose-500' : riskScore === 'MEDIUM' ? 'from-amber-500 to-orange-500' : 'from-green-500 to-emerald-500' }
                        ].map((stat, i) => (
                          <div key={i} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                            <div className={`text-2xl font-bold bg-gradient-to-r ${stat.color} bg-clip-text text-transparent`}>
                              {stat.value}
                            </div>
                            <div className="text-xs text-gray-500 mt-1">{stat.label}</div>
                          </div>
                        ))}
>>>>>>> 06b68c171b63654ec483fabd986c6a6ca55f11d0
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                        <span className="text-sm text-slate-600">New commit pushed</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                        <span className="text-sm text-slate-600">Task assigned</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="relative z-10 py-16 bg-white/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((stat, index) => (
              <div key={index} className="text-center">
                <div className="text-4xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                  {stat.value}
                </div>
                <div className="text-slate-600 font-medium mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="relative z-10 py-32 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-20">
            <h2 className="text-4xl font-bold text-[#0F172A] mb-4">
              Everything you need to ship faster
            </h2>
            <p className="text-xl text-slate-600 max-w-2xl mx-auto">
              Powerful features designed to help your team collaborate better and deliver more.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <div key={index} className="glass-card-hover p-8 rounded-2xl group">
                <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white mb-6 group-hover:scale-110 transition-transform">
                  {feature.icon}
                </div>
                <h3 className="text-xl font-bold text-[#0F172A] mb-3">{feature.title}</h3>
                <p className="text-slate-600 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section id="testimonials" className="relative z-10 py-32 px-4 sm:px-6 lg:px-8 bg-white/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-20">
            <h2 className="text-4xl font-bold text-[#0F172A] mb-4">
              Loved by engineering teams
            </h2>
            <p className="text-xl text-slate-600 max-w-2xl mx-auto">
              See what our customers have to say about Meticura.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {testimonials.map((testimonial, index) => (
              <div key={index} className="glass-card p-8 rounded-2xl">
                <div className="flex items-center gap-1 mb-4">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                  ))}
                </div>
                <p className="text-slate-600 mb-6 leading-relaxed">"{testimonial.content}"</p>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold">
                    {testimonial.avatar}
                  </div>
                  <div>
                    <div className="font-semibold text-[#0F172A]">{testimonial.name}</div>
                    <div className="text-sm text-slate-500">{testimonial.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="relative z-10 py-32 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="glass-card p-12 rounded-3xl text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 to-purple-500/10"></div>
            <div className="relative z-10">
              <h2 className="text-4xl font-bold text-[#0F172A] mb-4">
                Ready to transform your workflow?
              </h2>
              <p className="text-xl text-slate-600 mb-8 max-w-xl mx-auto">
                Join thousands of teams already using Meticura to ship faster and smarter.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link to="/register" className="btn-primary text-lg px-8 py-4 flex items-center gap-2 group">
                  Start Free Trial
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <button className="btn-secondary text-lg px-8 py-4">
                  Contact Sales
                </button>
              </div>
              <div className="flex items-center justify-center gap-6 mt-8 text-sm text-slate-500">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500" />
                  No credit card required
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500" />
                  14-day free trial
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500" />
                  Cancel anytime
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 py-16 px-4 sm:px-6 lg:px-8 bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-12">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2 rounded-xl">
                  <TrendingUp className="text-white w-5 h-5" />
                </div>
                <span className="text-xl font-bold">Meticura</span>
              </div>
              <p className="text-slate-400 text-sm">
                Intelligent project management for modern engineering teams.
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Product</h4>
              <ul className="space-y-2 text-slate-400 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Pricing</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Integrations</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Changelog</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-slate-400 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">About</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Blog</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Careers</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Contact</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Legal</h4>
              <ul className="space-y-2 text-slate-400 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Privacy</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Terms</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Security</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-800 mt-12 pt-8 text-center text-slate-400 text-sm">
            © 2024 Meticura. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

