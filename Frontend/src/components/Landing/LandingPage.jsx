import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  TrendingUp, 
  Brain, 
  Shield, 
  Workflow, 
  GitPullRequest, 
  BarChart3, 
  Users, 
  Sparkles,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  FileText,
  Calendar,
  Kanban,
  Zap,
  Lock,
  Clock,
  Star,
  ChevronRight,
  Play,
  Target,
  Activity,
  GitBranch,
  Ticket,
  FileBarChart,
  BarChart
} from 'lucide-react';

const features = [
  {
    icon: BarChart3,
    title: 'Executive Dashboard',
    description: 'Real-time insights with contribution charts, risk scoring, and developer activity tracking.',
    color: 'from-blue-500 to-cyan-500'
  },
  {
    icon: Kanban,
    title: 'Kanban Board',
    description: 'Visual task management with drag-and-drop functionality for seamless workflow.',
    color: 'from-purple-500 to-pink-500'
  },
  {
    icon: Brain,
    title: 'Knowledge Map',
    description: 'Interactive graph visualization connecting your team\'s knowledge and documents.',
    color: 'from-emerald-500 to-teal-500'
  },
  {
    icon: GitPullRequest,
    title: 'PR Analysis',
    description: 'AI-powered pull request analysis with priority scoring and bottleneck detection.',
    color: 'from-orange-500 to-red-500'
  },
  {
    icon: Workflow,
    title: 'CI/CD Forecasting',
    description: 'Predictive analytics for your deployment pipeline with risk assessment.',
    color: 'from-indigo-500 to-purple-500'
  },
  {
    icon: Shield,
    title: 'Threat Modeling',
    description: 'Automated security threat detection and risk analysis for your projects.',
    color: 'from-red-500 to-pink-500'
  },
  {
    icon: Sparkles,
    title: 'AI Insights',
    description: 'Smart suggestions and proactive recommendations powered by machine learning.',
    color: 'from-amber-500 to-orange-500'
  },
  {
    icon: Users,
    title: 'Team Management',
    description: 'Comprehensive workload tracking and team performance analytics.',
    color: 'from-cyan-500 to-blue-500'
  }
];

const additionalFeatures = [
  { icon: Calendar, title: 'Team Planner', desc: 'Schedule and coordinate team activities' },
  { icon: Activity, title: 'Activity Timeline', desc: 'Track all project activities in real-time' },
  { icon: FileText, title: 'Documents', desc: 'Centralized document management' },
  { icon: GitBranch, title: 'GitHub Integration', desc: 'Seamless GitHub sync and analysis' },
  { icon: Ticket, title: 'Tickets', desc: 'Issue tracking and management' },
  { icon: MessageSquare, title: 'Team Chat', desc: 'Built-in team communication' },
  { icon: FileBarChart, title: 'Reports', desc: 'Comprehensive summary reports' },
  { icon: BarChart, title: 'Analytics', desc: 'Deep dive into team metrics' },
];

const stats = [
  { value: '50+', label: 'Integrations', icon: Zap },
  { value: '99.9%', label: 'Uptime', icon: Clock },
  { value: '10K+', label: 'Active Users', icon: Users },
  { value: '24/7', label: 'Support', icon: Star }
];

const testimonials = [
  {
    name: 'Sarah Chen',
    role: 'Engineering Lead at TechCorp',
    content: 'Traksha transformed how we manage our engineering teams. The AI insights are invaluable.',
    avatar: 'SC'
  },
  {
    name: 'Marcus Johnson',
    role: 'CTO at StartupX',
    content: 'The risk management features alone have saved us countless hours and prevented major issues.',
    avatar: 'MJ'
  },
  {
    name: 'Emily Davis',
    role: 'VP of Engineering at ScaleUp',
    content: 'Best investment we made for our development workflow. Highly recommended!',
    avatar: 'ED'
  }
];

const LandingPage = () => {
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

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 glass-nav">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2 rounded-xl shadow-lg shadow-indigo-500/30">
                <TrendingUp className="text-white w-6 h-6" />
              </div>
              <span className="text-xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">Traksha</span>
            </div>
            <div className="hidden md:flex items-center gap-8">
              <a href="#features" className="text-[#475569] hover:text-[#0F172A] font-medium transition-colors">Features</a>
              <a href="#how-it-works" className="text-[#475569] hover:text-[#0F172A] font-medium transition-colors">How it Works</a>
              <a href="#testimonials" className="text-[#475569] hover:text-[#0F172A] font-medium transition-colors">Testimonials</a>
            </div>
            <div className="flex items-center gap-4">
              <Link 
                to="/login" 
                className="text-[#475569] hover:text-[#0F172A] font-medium transition-colors hidden sm:block"
              >
                Sign In
              </Link>
              <Link 
                to="/register" 
                className="btn-primary flex items-center gap-2"
              >
                Get Started <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-40 pb-32 overflow-hidden">
        {/* Animated Background */}
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 -left-4 w-96 h-96 bg-purple-300 rounded-full mix-blend-multiply filter blur-3xl opacity-40 animate-blob"></div>
          <div className="absolute top-0 -right-4 w-96 h-96 bg-indigo-300 rounded-full mix-blend-multiply filter blur-3xl opacity-40 animate-blob animation-delay-2000"></div>
          <div className="absolute -bottom-20 left-1/3 w-96 h-96 bg-blue-300 rounded-full mix-blend-multiply filter blur-3xl opacity-40 animate-blob animation-delay-4000"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-gradient-to-r from-indigo-50 via-purple-50 to-blue-50 rounded-full filter blur-3xl opacity-70"></div>
          
          {/* Grid pattern */}
          <div className="absolute inset-0 bg-[linear-gradient(rgba(99,102,241,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(99,102,241,0.03)_1px,transparent_1px)] bg-[size:50px_50px]"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/80 backdrop-blur-sm border border-white/40 text-sm font-semibold text-indigo-600 mb-8 shadow-lg shadow-indigo-500/10">
              <Sparkles className="w-4 h-4" />
              AI-Powered Project Intelligence
              <span className="ml-1 text-indigo-400">✨</span>
            </div>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold text-[#0F172A] tracking-tight leading-tight mb-8">
              Transform Your
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 animate-pulse">
                Development Workflow
              </span>
            </h1>
            <p className="text-xl text-[#475569] mb-12 max-w-2xl mx-auto leading-relaxed">
              Traksha combines AI insights, risk management, and team analytics to help engineering teams deliver faster and more securely.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
              <Link 
                to="/register" 
                className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-2xl font-bold text-lg transition-all duration-200 shadow-lg shadow-indigo-500/30 hover:shadow-indigo-500/40 active:scale-[0.97] flex items-center justify-center gap-2"
              >
                Start Free Trial <ArrowRight className="w-5 h-5" />
              </Link>
              <Link 
                to="/login" 
                className="w-full sm:w-auto px-8 py-4 bg-white/80 backdrop-blur-sm border border-white/40 text-[#0F172A] rounded-2xl font-bold text-lg hover:bg-white/90 transition-all duration-200 active:scale-[0.97] flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" /> View Demo
              </Link>
            </div>
            
            {/* Trust badges */}
            <div className="flex flex-wrap items-center justify-center gap-8 opacity-60">
              <div className="flex items-center gap-2 text-sm text-[#475569]">
                <Lock className="w-4 h-4" /> Enterprise-grade security
              </div>
              <div className="flex items-center gap-2 text-sm text-[#475569]">
                <Clock className="w-4 h-4" /> 5-minute setup
              </div>
              <div className="flex items-center gap-2 text-sm text-[#475569]">
                <Star className="w-4 h-4" /> No credit card required
              </div>
            </div>
          </div>

          {/* Dashboard Preview */}
          <div className="mt-20 relative">
            <div className="absolute -inset-4 bg-gradient-to-r from-indigo-500/20 via-purple-500/20 to-blue-500/20 rounded-3xl blur-2xl"></div>
            <div className="relative glass-card p-3 shadow-2xl shadow-indigo-500/10 rounded-2xl">
              <div className="bg-white/90 backdrop-blur-sm rounded-xl overflow-hidden border border-white/40">
                {/* Browser header */}
                <div className="bg-gradient-to-r from-gray-100 to-gray-50 border-b border-gray-200 px-4 py-3 flex items-center gap-3">
                  <div className="flex gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-400"></div>
                    <div className="w-3 h-3 rounded-full bg-amber-400"></div>
                    <div className="w-3 h-3 rounded-full bg-green-400"></div>
                  </div>
                  <div className="flex-1 mx-4">
                    <div className="bg-white/60 rounded-lg px-4 py-1.5 text-sm text-gray-400 text-center max-w-md mx-auto border border-gray-200/50">
                      app.traksha.com/dashboard
                    </div>
                  </div>
                </div>
                
                {/* Dashboard content */}
                <div className="p-6 bg-gradient-to-br from-slate-50 to-white">
                  <div className="grid grid-cols-12 gap-4">
                    {/* Sidebar preview */}
                    <div className="col-span-2 hidden lg:block">
                      <div className="space-y-2">
                        {[1,2,3,4,5].map(i => (
                          <div key={i} className={`h-8 rounded-lg ${i === 1 ? 'bg-indigo-500/20' : 'bg-gray-100'}`}></div>
                        ))}
                      </div>
                    </div>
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
                      </div>
                      {/* Charts area */}
                      <div className="grid grid-cols-3 gap-4">
                        <div className="col-span-2 h-40 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-xl border border-indigo-100/50 flex items-center justify-center">
                          <div className="text-center">
                            <BarChart3 className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
                            <span className="text-sm text-indigo-400">Activity Chart</span>
                          </div>
                        </div>
                        <div className="h-40 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl border border-emerald-100/50 flex items-center justify-center">
                          <div className="text-center">
                            <Target className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                            <span className="text-sm text-emerald-400">Goals</span>
                          </div>
                        </div>
                      </div>
                      {/* Bottom row */}
                      <div className="grid grid-cols-3 gap-4">
                        <div className="h-24 bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl border border-amber-100/50"></div>
                        <div className="h-24 bg-gradient-to-br from-blue-50 to-cyan-50 rounded-xl border border-blue-100/50"></div>
                        <div className="h-24 bg-gradient-to-br from-rose-50 to-pink-50 rounded-xl border border-rose-100/50"></div>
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
      <section className="py-20 bg-gradient-to-r from-indigo-600 to-purple-600 relative overflow-hidden">
        <div className="absolute inset-0 bg-black/10"></div>
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:30px_30px]"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <div key={index} className="text-center">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/20 backdrop-blur-sm mb-4">
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-4xl font-bold text-white mb-2">{stat.value}</div>
                  <div className="text-white/80 font-medium">{stat.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-100 text-indigo-600 text-sm font-semibold mb-4">
              Features
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-[#0F172A] mb-4">
              Everything You Need to Ship Faster
            </h2>
            <p className="text-xl text-[#475569] max-w-2xl mx-auto">
              A comprehensive suite of tools designed for modern engineering teams
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <div 
                  key={index}
                  className="glass-card-hover p-6 group cursor-pointer relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-white/40 to-transparent rounded-bl-full"></div>
                  <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${feature.color} flex items-center justify-center mb-5 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                    <Icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-[#0F172A] mb-3">{feature.title}</h3>
                  <p className="text-[#475569] leading-relaxed">{feature.description}</p>
                  <div className="mt-4 flex items-center text-indigo-600 font-medium text-sm opacity-0 group-hover:opacity-100 transition-opacity">
                    Learn more <ChevronRight className="w-4 h-4 ml-1" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Additional Features Grid */}
      <section className="py-20 bg-white/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-[#0F172A] mb-4">And Much More...</h2>
            <p className="text-[#475569]">Powerful your entire development features to support lifecycle</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {additionalFeatures.map((feat, i) => {
              const Icon = feat.icon;
              return (
                <div key={i} className="flex items-center gap-3 p-4 rounded-xl hover:bg-white/60 transition-colors">
                  <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <div className="font-semibold text-[#0F172A] text-sm">{feat.title}</div>
                    <div className="text-xs text-[#475569]">{feat.desc}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-100 text-purple-600 text-sm font-semibold mb-4">
              How It Works
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-[#0F172A] mb-4">
              Get Started in Minutes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { step: '01', title: 'Sign Up', desc: 'Create your free account in seconds. No credit card required.' },
              { step: '02', title: 'Connect', desc: 'Integrate with GitHub, GitLab, or use our API.' },
              { step: '03', title: 'Analyze', desc: 'Let AI analyze your projects and provide insights.' }
            ].map((item, i) => (
              <div key={i} className="relative">
                <div className="text-8xl font-black text-[#0F172A]/5 absolute -top-4 -left-2">{item.step}</div>
                <div className="relative pt-8">
                  <h3 className="text-2xl font-bold text-[#0F172A] mb-3">{item.title}</h3>
                  <p className="text-[#475569]">{item.desc}</p>
                </div>
                {i < 2 && (
                  <ArrowRight className="hidden md:block absolute top-1/2 -right-4 transform -translate-y-1/2 text-indigo-300 w-8 h-8" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Detail Section */}
      <section className="py-24 bg-white/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-100 text-emerald-600 text-sm font-semibold mb-6">
                <Shield className="w-4 h-4" /> Risk Management
              </div>
              <h2 className="text-4xl font-bold text-[#0F172A] mb-6">
                Intelligent Risk Management
              </h2>
              <p className="text-lg text-[#475569] mb-8 leading-relaxed">
                Stay ahead of potential issues with our AI-powered risk assessment engine. 
                Get real-time alerts, bottleneck detection, and proactive recommendations.
              </p>
              <div className="space-y-4 mb-8">
                {[
                  'Real-time risk scoring and monitoring',
                  'Automated threat detection',
                  'Predictive analytics for bottlenecks',
                  'Custom risk thresholds and alerts'
                ].map((item, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0" />
                    <span className="text-[#0F172A] font-medium">{item}</span>
                  </div>
                ))}
              </div>
              <Link to="/register" className="inline-flex items-center gap-2 text-indigo-600 font-semibold hover:gap-3 transition-all">
                Start risk-free trial <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="relative">
              <div className="absolute -inset-6 bg-gradient-to-r from-emerald-500/20 to-blue-500/20 rounded-3xl blur-2xl"></div>
              <div className="relative glass-card p-8 shadow-xl bg-white">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <div className="font-bold text-[#0F172A] text-lg">Project Risk Score</div>
                    <div className="text-sm text-[#475569]">Updated live</div>
                  </div>
                  <span className="px-4 py-2 rounded-full bg-emerald-100 text-emerald-600 font-bold">LOW RISK</span>
                </div>
                <div className="space-y-4">
                  {[
                    { label: 'Code Quality', value: 85, color: 'from-emerald-500 to-teal-500' },
                    { label: 'Test Coverage', value: 72, color: 'from-blue-500 to-cyan-500' },
                    { label: 'Security', value: 90, color: 'from-purple-500 to-pink-500' },
                    { label: 'Performance', value: 78, color: 'from-amber-500 to-orange-500' },
                    { label: 'Documentation', value: 65, color: 'from-indigo-500 to-purple-500' }
                  ].map((metric, i) => (
                    <div key={i}>
                      <div className="flex justify-between mb-2">
                        <span className="text-sm font-medium text-[#0F172A]">{metric.label}</span>
                        <span className="text-sm font-bold text-[#475569]">{metric.value}%</span>
                      </div>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div 
                          className={`h-full bg-gradient-to-r ${metric.color} rounded-full transition-all duration-1000`}
                          style={{ width: `${metric.value}%` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Second Feature Detail */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="order-2 lg:order-1 relative">
              <div className="absolute -inset-6 bg-gradient-to-r from-orange-500/20 to-purple-500/20 rounded-3xl blur-2xl"></div>
              <div className="relative glass-card p-8 shadow-xl bg-white">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <div className="font-bold text-[#0F172A] text-lg">Pull Request Analytics</div>
                    <div className="text-sm text-[#475569]">This week</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 mb-6">
                  {[
                    { label: 'Open', value: '24', color: 'from-blue-500 to-cyan-500', bg: 'bg-blue-50' },
                    { label: 'In Review', value: '12', color: 'from-purple-500 to-pink-500', bg: 'bg-purple-50' },
                    { label: 'Merged', value: '156', color: 'from-emerald-500 to-teal-500', bg: 'bg-emerald-50' }
                  ].map((stat, i) => (
                    <div key={i} className={`${stat.bg} p-4 rounded-xl text-center`}>
                      <div className={`text-3xl font-bold bg-gradient-to-r ${stat.color} bg-clip-text text-transparent`}>
                        {stat.value}
                      </div>
                      <div className="text-sm text-[#475569] mt-1">{stat.label}</div>
                    </div>
                  ))}
                </div>
                {/* Mini chart */}
                <div className="h-24 flex items-end justify-between gap-1 px-2">
                  {[65, 45, 78, 52, 89, 72, 95].map((h, i) => (
                    <div key={i} className="flex-1 bg-gradient-to-t from-indigo-500 to-purple-500 rounded-t-md" style={{ height: `${h}%` }}></div>
                  ))}
                </div>
                <div className="flex justify-between mt-2 text-xs text-gray-400">
                  <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
                </div>
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-orange-100 text-orange-600 text-sm font-semibold mb-6">
                <GitPullRequest className="w-4 h-4" /> PR Analysis
              </div>
              <h2 className="text-4xl font-bold text-[#0F172A] mb-6">
                PR Analysis & Prioritization
              </h2>
              <p className="text-lg text-[#475569] mb-8 leading-relaxed">
                Cut through the noise with AI-driven pull request analysis. Prioritize reviews, 
                identify dependencies, and keep your deployment pipeline flowing smoothly.
              </p>
              <div className="space-y-4 mb-8">
                {[
                  'Automated PR priority scoring',
                  'Bottleneck detection',
                  'Reallocation suggestions',
                  'Trend analysis and forecasting'
                ].map((item, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-orange-500 flex-shrink-0" />
                    <span className="text-[#0F172A] font-medium">{item}</span>
                  </div>
                ))}
              </div>
              <Link to="/register" className="inline-flex items-center gap-2 text-orange-600 font-semibold hover:gap-3 transition-all">
                Try PR analysis free <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-24 bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100 text-amber-600 text-sm font-semibold mb-4">
              Testimonials
            </div>
            <h2 className="text-4xl font-bold text-[#0F172A] mb-4">
              Loved by Engineering Teams
            </h2>
            <p className="text-xl text-[#475569]">
              See what our customers have to say
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {testimonials.map((testimonial, index) => (
              <div key={index} className="glass-card-hover p-8">
                <div className="flex gap-1 mb-4">
                  {[1,2,3,4,5].map(i => (
                    <Star key={i} className="w-5 h-5 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <p className="text-[#475569] mb-6 leading-relaxed">"{testimonial.content}"</p>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold">
                    {testimonial.avatar}
                  </div>
                  <div>
                    <div className="font-bold text-[#0F172A]">{testimonial.name}</div>
                    <div className="text-sm text-[#475569]">{testimonial.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="glass-card p-12 text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/5 via-purple-500/5 to-blue-500/5"></div>
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-indigo-300/20 to-purple-300/20 rounded-full blur-3xl"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-gradient-to-br from-blue-300/20 to-cyan-300/20 rounded-full blur-3xl"></div>
            <div className="relative">
              <h2 className="text-4xl font-bold text-[#0F172A] mb-4">
                Ready to Transform Your Workflow?
              </h2>
              <p className="text-xl text-[#475569] mb-8 max-w-xl mx-auto">
                Join thousands of engineering teams using Traksha to ship faster and more securely.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link 
                  to="/register" 
                  className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-2xl font-bold text-lg transition-all duration-200 shadow-lg shadow-indigo-500/30 active:scale-[0.97]"
                >
                  Get Started Free
                </Link>
                <Link 
                  to="/login" 
                  className="w-full sm:w-auto px-8 py-4 bg-white border border-gray-200 text-[#0F172A] rounded-2xl font-bold text-lg hover:bg-gray-50 transition-all duration-200 active:scale-[0.97]"
                >
                  Sign In
                </Link>
              </div>
              <p className="mt-6 text-sm text-[#475569]">
                No credit card required • 14-day free trial • Cancel anytime
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white/80 backdrop-blur-sm border-t border-white/40 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2 rounded-xl">
                <TrendingUp className="text-white w-5 h-5" />
              </div>
              <span className="text-lg font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">Traksha</span>
            </div>
            <div className="flex items-center gap-6 text-[#475569] text-sm">
              <a href="#" className="hover:text-[#0F172A] transition-colors">Privacy</a>
              <a href="#" className="hover:text-[#0F172A] transition-colors">Terms</a>
              <a href="#" className="hover:text-[#0F172A] transition-colors">Contact</a>
              <span>© 2026 Traksha. All rights reserved.</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

