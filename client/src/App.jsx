import React, { useState } from 'react';
import HRDashboard from './HRDashboard';
import CandidatePortal from './CandidatePortal';
import InterviewRoom from './InterviewRoom';
import { Briefcase, Sparkles, ArrowRight, Zap, Target, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Login from './Login';

function App() {
  const [mode, setMode] = useState('landing');
  const [interviewData, setInterviewData] = useState(null);  // { candidateId, jobId, questions, jobTitle }
  const [isAuthenticated, setIsAuthenticated] = useState(!!localStorage.getItem('adminToken'));

  const handleStartInterview = (data) => {
    setInterviewData(data);
    setMode('interview');
  };

  const handleHRClick = () => {
    if (isAuthenticated) {
      setMode('hr');
    } else {
      setMode('login');
    }
  };

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    setMode('hr');
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen text-[#0F172A]">
      <AnimatePresence mode="wait">
        {mode === 'landing' && (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col min-h-screen"
          >
            {/* Navbar */}
            <nav className="h-20 flex items-center justify-between px-12 bg-white/80 backdrop-blur-md sticky top-0 z-50 border-b border-gray-100">
              <div className="flex items-center gap-2 cursor-pointer" onClick={() => setMode('landing')}>
                <div className="bg-indigo-600 p-2 rounded-xl text-white">
                  <Briefcase size={24} />
                </div>
                <span className="text-xl font-extrabold tracking-tight">NextGen-HR</span>
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => setMode('candidate')}
                  className="px-6 py-2.5 font-bold hover:text-indigo-600 transition-all"
                >
                  For Candidates
                </button>
                <button
                  onClick={handleHRClick}
                  className="btn-primary"
                >
                  Recruiter Portal
                </button>
              </div>
            </nav>

            {/* Hero Section */}
            <main className="flex-1 max-w-7xl mx-auto px-6 py-20 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="space-y-8 animate-fade-in">
                <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-full font-bold text-sm">
                  <Sparkles size={16} /> AI-Powered Sequential Decisions
                </div>
                <h1 className="text-6xl lg:text-7xl font-black leading-[1.1] tracking-tight text-slate-900">
                  Find your best <span className="text-indigo-600">career</span> move here.
                </h1>
                <p className="text-xl text-slate-500 leading-relaxed max-w-lg">
                  Experience the future of hiring. Our adaptive AI probes your true potential through real-time, sequential evaluation models.
                </p>
                <div className="flex gap-4">
                  <button
                    onClick={() => setMode('candidate')}
                    className="btn-primary px-8 py-4 text-lg"
                  >
                    Start Looking <ArrowRight size={20} />
                  </button>
                  <button
                    onClick={handleHRClick}
                    className="px-8 py-4 border-2 border-slate-200 rounded-2xl font-bold hover:bg-slate-50 transition-all text-lg"
                  >
                    Deploy HR AI
                  </button>
                </div>
                <div className="flex items-center gap-6 pt-8 grayscale opacity-50">
                  <span className="font-bold text-slate-400">TRUSTED BY TEAMS AT</span>
                  <div className="flex gap-4 font-black">GOOGLE • META • NVIDIA</div>
                </div>
              </div>

              <div className="relative">
                <div className="absolute -inset-4 bg-indigo-500/10 rounded-[4rem] blur-3xl" />
                <div className="relative bg-white p-8 rounded-[3rem] shadow-2xl border border-slate-100">
                  <div className="space-y-4">
                    <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl">
                      <Zap className="text-yellow-500" />
                      <div>
                        <p className="font-bold">Real-time Adaptation</p>
                        <p className="text-sm text-slate-400">AI adjusts difficulty based on answers</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl">
                      <Target className="text-red-500" />
                      <div>
                        <p className="font-bold">Resume Benchmarking</p>
                        <p className="text-sm text-slate-400">Project-based qualifying scores</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl">
                      <ShieldCheck className="text-green-500" />
                      <div>
                        <p className="font-bold">Bias-Free Sourcing</p>
                        <p className="text-sm text-slate-400">Objective competency mapping</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </main>
          </motion.div>
        )}

        {mode === 'login' && <Login key="login" onLoginSuccess={handleLoginSuccess} />}

        {mode === 'hr' && (
          <HRDashboard
            key="hr"
            onHome={() => setMode('landing')}
            onLogout={() => {
              localStorage.removeItem('adminToken');
              localStorage.removeItem('adminUser');
              setIsAuthenticated(false);
              setMode('landing');
            }}
          />
        )}

        {mode === 'candidate' && (
          <CandidatePortal
            key="candidate"
            onHome={() => setMode('landing')}
            onStartInterview={handleStartInterview}
          />
        )}

        {mode === 'interview' && interviewData && (
          <InterviewRoom
            key="interview"
            candidateId={interviewData.candidateId}
            jobId={interviewData.jobId}
            preloadedQuestions={interviewData.questions}
            jobTitle={interviewData.jobTitle}
            onComplete={() => setMode('candidate')}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
