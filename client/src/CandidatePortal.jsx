import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
    Search, MapPin, Briefcase, ArrowRight, Clock, ChevronDown, Check,
    FileText, Upload, CheckCircle, Loader2, AlertCircle, X,
    Award, Play, RefreshCw, ArrowLeft, Target
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function CandidatePortal({ onHome, onStartInterview }) {
    const [activeTab, setActiveTab] = useState('jobs');
    const [jobs, setJobs] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [locationFilter, setLocationFilter] = useState('All');
    const [sortBy, setSortBy] = useState('newest');
    const [salaryRange, setSalaryRange] = useState(200);
    const [showLocationDropdown, setShowLocationDropdown] = useState(false);
    const [showSortDropdown, setShowSortDropdown] = useState(false);

    // Apply Modal State
    const [showApplyModal, setShowApplyModal] = useState(false);
    const [selectedJob, setSelectedJob] = useState(null);
    const [applyForm, setApplyForm] = useState({ name: '', email: '' });
    const [resumeFile, setResumeFile] = useState(null);
    const [applyLoading, setApplyLoading] = useState(false);
    const [applyErrors, setApplyErrors] = useState({});
    const [applySuccess, setApplySuccess] = useState(false);

    // My Applications State
    const [applicationEmail, setApplicationEmail] = useState('');
    const [applications, setApplications] = useState([]);
    const [appLoading, setAppLoading] = useState(false);
    const [interviewLoading, setInterviewLoading] = useState(null);

    useEffect(() => {
        fetchJobs();
    }, []);

    const fetchJobs = async () => {
        try {
            const res = await axios.get('http://127.0.0.1:5000/api/jobs');
            setJobs(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error("Job fetch failed");
            setJobs([]);
        }
    };

    // ---- Job Filtering & Sorting ----
    const filteredJobs = jobs.filter(job => {
        const titleMatch = job.title?.toLowerCase().includes(searchQuery.toLowerCase());
        const skillsMatch = Array.isArray(job.skillsRequired) &&
            job.skillsRequired.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()));

        // Match Work Mode (Remote, Hybrid, Onsite)
        const locationMatch = locationFilter === 'All' ||
            (job.workMode && (
                job.workMode.toLowerCase() === locationFilter.toLowerCase() ||
                (locationFilter === 'On-site' && job.workMode.toLowerCase() === 'onsite')
            ));

        // Match Job Type (Full-time, Contract, etc.)
        const typeMatch = !typeFilter ||
            (job.jobType && job.jobType.toLowerCase() === typeFilter.toLowerCase());

        return (titleMatch || skillsMatch) && locationMatch && typeMatch;
    });

    const sortedJobs = [...filteredJobs].sort((a, b) => {
        if (sortBy === 'newest') return new Date(b.postedAt) - new Date(a.postedAt);
        if (sortBy === 'oldest') return new Date(a.postedAt) - new Date(b.postedAt);
        if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
        return 0;
    });

    const locationOptions = ['All', 'Remote', 'Hybrid', 'On-site'];
    const sortOptions = [
        { value: 'newest', label: 'Newest First' },
        { value: 'oldest', label: 'Oldest First' },
        { value: 'title', label: 'Title A-Z' },
    ];
    const formatSalary = (val) => val >= 200 ? '$200K+' : `$${val}K`;

    // ---- Apply Logic ----
    const openApplyModal = (job) => {
        setSelectedJob(job);
        setShowApplyModal(true);
        setApplySuccess(false);
        setApplyErrors({});
        setResumeFile(null);
    };

    const validateEmail = (email) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);

    const handleApplySubmit = async (e) => {
        e.preventDefault();
        const errors = {};

        // Full Name Validation: At least two words
        const nameTrimmed = applyForm.name.trim();
        const nameWords = nameTrimmed.split(/\s+/);
        if (!nameTrimmed) {
            errors.name = 'Full name is required';
        } else if (nameWords.length < 2) {
            errors.name = 'Please enter your full name (at least first and last name)';
        }

        if (!validateEmail(applyForm.email.trim())) errors.email = 'Enter a valid email address';
        if (!resumeFile) errors.file = 'Please upload your resume';
        if (Object.keys(errors).length) { setApplyErrors(errors); return; }

        setApplyLoading(true);
        const data = new FormData();
        data.append('name', applyForm.name.trim());
        data.append('email', applyForm.email.trim().toLowerCase());
        data.append('jobId', selectedJob._id);
        data.append('resume', resumeFile);

        try {
            await axios.post('http://127.0.0.1:5000/api/apply', data);
            setApplySuccess(true);
            setApplicationEmail(applyForm.email.trim().toLowerCase()); // Save for later lookup
        } catch (err) {
            alert('Failed to apply. Please try again.');
        } finally {
            setApplyLoading(false);
        }
    };

    // ---- My Applications Logic ----
    const fetchApplications = async (email) => {
        if (!email || !validateEmail(email)) return;
        setAppLoading(true);
        try {
            const res = await axios.get(`http://127.0.0.1:5000/api/my-applications?email=${encodeURIComponent(email.trim().toLowerCase())}`);
            setApplications(res.data || []);
        } catch (err) {
            console.error("Failed to fetch applications:", err);
            setApplications([]);
        } finally {
            setAppLoading(false);
        }
    };

    const handleStartInterview = async (app) => {
        setInterviewLoading(app._id);
        try {
            const res = await axios.post('http://127.0.0.1:5000/api/generate-interview-questions', {
                candidateId: app._id
            });
            onStartInterview({
                candidateId: app._id,
                jobId: app.jobId,
                questions: res.data.questions,
                jobTitle: res.data.jobTitle
            });
        } catch (err) {
            console.error("Failed to generate interview questions:", err);
            alert("Failed to start interview. Please try again.");
        } finally {
            setInterviewLoading(null);
        }
    };

    const getStatusBadge = (app) => {
        if (app.status === 'Applied') return { text: 'Processing', color: 'bg-amber-100 text-amber-700', icon: Loader2 };
        if (app.status === 'Qualified') return { text: 'Eligible for Interview', color: 'bg-green-100 text-green-700', icon: CheckCircle };
        if (app.status === 'Rejected') return { text: 'Not Qualified', color: 'bg-rose-100 text-rose-700', icon: X };
        if (app.status === 'Interviewing') return { text: 'Interview In Progress', color: 'bg-indigo-100 text-indigo-700', icon: Play };
        if (app.status === 'Completed') return { text: 'Completed', color: 'bg-slate-100 text-slate-700', icon: CheckCircle };
        return { text: app.status, color: 'bg-slate-100 text-slate-600', icon: FileText };
    };

    return (
        <div className="min-h-screen bg-[#F8FAFC]" onClick={() => { setShowLocationDropdown(false); setShowSortDropdown(false); }}>
            {/* Navigation */}
            <nav className="h-20 flex items-center justify-between px-12 bg-white/80 backdrop-blur-md sticky top-0 z-50 border-b border-gray-100">
                <div className="flex items-center gap-2 cursor-pointer" onClick={onHome}>
                    <div className="bg-indigo-600 p-2 rounded-xl text-white">
                        <Briefcase size={24} />
                    </div>
                    <span className="text-xl font-extrabold tracking-tight">NextGen-HR</span>
                    <span className="text-slate-400 text-xs ml-4">← Home</span>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => setActiveTab('jobs')}
                        className={`px-6 py-2.5 rounded-xl font-bold transition-all ${activeTab === 'jobs' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                    >
                        Browse Jobs
                    </button>
                    <button
                        onClick={() => setActiveTab('applications')}
                        className={`px-6 py-2.5 rounded-xl font-bold transition-all ${activeTab === 'applications' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                    >
                        My Applications
                    </button>
                </div>
            </nav>

            <AnimatePresence mode="wait">
                {/* ========== BROWSE JOBS TAB ========== */}
                {activeTab === 'jobs' && (
                    <motion.div key="jobs-tab" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        {/* Header Banner */}
                        <div className="bg-indigo-600 text-white py-20 px-6">
                            <div className="max-w-7xl mx-auto flex flex-col items-center text-center">
                                <h1 className="text-5xl font-black mb-6 tracking-tight">Discover your dream technical role</h1>
                                <p className="text-indigo-100 text-lg max-w-2xl mb-12">Search through high-tech positions empowered by our adaptive AI screening process.</p>

                                <div className="w-full max-w-4xl bg-white rounded-3xl p-2 shadow-2xl flex flex-col md:flex-row gap-2">
                                    <div className="flex-1 flex items-center px-6 gap-3">
                                        <Search className="text-slate-400" size={20} />
                                        <input
                                            type="text"
                                            placeholder="Job title, skills, or company..."
                                            className="w-full py-4 text-slate-900 font-medium focus:outline-none"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                    </div>
                                    <div className="flex-[0.5] relative" onClick={(e) => e.stopPropagation()}>
                                        <button
                                            onClick={() => { setShowLocationDropdown(!showLocationDropdown); setShowSortDropdown(false); }}
                                            className="w-full flex items-center px-6 gap-3 border-l border-slate-100 py-4 hover:bg-slate-50 rounded-xl transition-all"
                                        >
                                            <MapPin className="text-slate-400" size={20} />
                                            <span className="text-slate-900 font-medium flex-1 text-left">{locationFilter === 'All' ? 'All Locations' : locationFilter}</span>
                                            <ChevronDown className={`text-slate-400 transition-transform ${showLocationDropdown ? 'rotate-180' : ''}`} size={16} />
                                        </button>
                                        {showLocationDropdown && (
                                            <div className="absolute top-full left-0 mt-2 w-full bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-50">
                                                {locationOptions.map(option => (
                                                    <button key={option} onClick={() => { setLocationFilter(option); setShowLocationDropdown(false); }}
                                                        className={`w-full text-left px-6 py-3 flex items-center justify-between hover:bg-slate-50 transition-all ${locationFilter === option ? 'text-indigo-600 font-bold' : 'text-slate-700'}`}>
                                                        <span>{option === 'All' ? 'All Locations' : option}</span>
                                                        {locationFilter === option && <Check size={16} className="text-indigo-600" />}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <button onClick={() => fetchJobs()} className="bg-indigo-600 px-10 py-4 rounded-2xl font-black hover:bg-indigo-700 transition-all text-white">
                                        Search Jobs
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Main Content */}
                        <div className="max-w-7xl mx-auto px-6 py-20 flex gap-12">
                            {/* Sidebar Filters */}
                            <div className="w-72 hidden lg:flex flex-col gap-8">
                                <div className="space-y-4">
                                    <h3 className="font-black text-slate-900 text-lg uppercase tracking-wider">Job Type</h3>
                                    {['Full-time', 'Contract', 'Internship', 'Freelance'].map(type => (
                                        <label key={type} className="flex items-center gap-3 cursor-pointer group">
                                            <input type="checkbox" className="hidden" checked={typeFilter === type} onChange={() => setTypeFilter(typeFilter === type ? '' : type)} />
                                            <div className={`w-5 h-5 border-2 rounded-md transition-all flex items-center justify-center ${typeFilter === type ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 group-hover:border-indigo-600'}`}>
                                                {typeFilter === type && <Check size={14} className="text-white" />}
                                            </div>
                                            <span className={`font-bold transition-all ${typeFilter === type ? 'text-slate-900' : 'text-slate-500 group-hover:text-slate-900'}`}>{type}</span>
                                        </label>
                                    ))}
                                </div>
                                <div className="h-px bg-slate-200" />
                                <div className="space-y-4">
                                    <h3 className="font-black text-slate-900 text-lg uppercase tracking-wider">Salary Range</h3>
                                    <input type="range" min="50" max="200" step="10" value={salaryRange} onChange={(e) => setSalaryRange(Number(e.target.value))} className="w-full accent-indigo-600 cursor-pointer" />
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-black text-slate-400">$50K</span>
                                        <span className="text-sm font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">Up to {formatSalary(salaryRange)}</span>
                                        <span className="text-xs font-black text-slate-400">$200K+</span>
                                    </div>
                                </div>
                            </div>

                            {/* Job Listings */}
                            <div className="flex-1 space-y-6">
                                <div className="flex items-center justify-between mb-8">
                                    <h2 className="text-2xl font-black text-slate-900">Showing {sortedJobs.length} Jobs</h2>
                                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                                        <button onClick={() => { setShowSortDropdown(!showSortDropdown); setShowLocationDropdown(false); }}
                                            className="flex items-center gap-2 text-slate-500 font-bold hover:text-slate-700 transition-all px-4 py-2 rounded-xl hover:bg-slate-100">
                                            Sort by: <span className="text-indigo-600">{sortOptions.find(o => o.value === sortBy)?.label}</span>
                                            <ChevronDown className={`text-slate-400 transition-transform ${showSortDropdown ? 'rotate-180' : ''}`} size={14} />
                                        </button>
                                        {showSortDropdown && (
                                            <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 z-50">
                                                {sortOptions.map(option => (
                                                    <button key={option.value} onClick={() => { setSortBy(option.value); setShowSortDropdown(false); }}
                                                        className={`w-full text-left px-5 py-3 flex items-center justify-between hover:bg-slate-50 transition-all text-sm ${sortBy === option.value ? 'text-indigo-600 font-bold' : 'text-slate-600'}`}>
                                                        <span>{option.label}</span>
                                                        {sortBy === option.value && <Check size={14} className="text-indigo-600" />}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-6">
                                    {sortedJobs.map(job => (
                                        <motion.div whileHover={{ scale: 1.01 }} key={job._id}
                                            className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-xl transition-all cursor-pointer flex flex-col md:flex-row gap-8 items-center">
                                            <div className="w-20 h-20 bg-slate-100 rounded-[1.5rem] flex items-center justify-center text-indigo-600 font-black text-2xl">
                                                {job.title?.charAt(0)}
                                            </div>
                                            <div className="flex-1 space-y-2">
                                                <div className="flex items-center gap-3">
                                                    <h3 className="text-2xl font-black text-slate-900">{job.title}</h3>
                                                    <span className="bg-green-100 text-green-700 text-[10px] font-black px-3 py-1 rounded-full uppercase">Active</span>
                                                </div>
                                                <div className="flex items-center gap-6 text-sm text-slate-400 font-bold">
                                                    <span className="flex items-center gap-1"><Briefcase size={16} /> {job.difficulty} Level</span>
                                                    <span className="flex items-center gap-1"><MapPin size={16} /> {job.workMode || 'Remote'}</span>
                                                    <span className="flex items-center gap-1"><Clock size={16} /> {job.jobType || 'Full Time'}</span>
                                                </div>
                                                {job.skillsRequired?.length > 0 && (
                                                    <div className="flex flex-wrap gap-2 pt-2">
                                                        {job.skillsRequired.slice(0, 5).map((s, i) => (
                                                            <span key={i} className="text-xs bg-indigo-50 text-indigo-600 font-bold px-3 py-1 rounded-full">{s}</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="w-full md:w-auto flex flex-col items-end gap-4">
                                                <span className="text-2xl font-black text-slate-900">{job.salaryRange || '$80K - $120K'}</span>
                                                <button onClick={() => openApplyModal(job)} className="btn-primary w-full md:w-auto px-8">
                                                    Apply Now
                                                </button>
                                            </div>
                                        </motion.div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* ========== MY APPLICATIONS TAB ========== */}
                {activeTab === 'applications' && (
                    <motion.div key="apps-tab" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="max-w-5xl mx-auto px-6 py-12">
                        <div className="mb-10">
                            <h1 className="text-4xl font-black text-slate-900 mb-2">My Applications</h1>
                            <p className="text-slate-500">Track your application status and start interviews when eligible.</p>
                        </div>

                        {/* Email Lookup */}
                        <div className="bg-white rounded-3xl border border-slate-200 p-8 mb-8 shadow-sm">
                            <label className="text-xs font-black uppercase text-slate-400 tracking-widest mb-3 block">Enter your email to view applications</label>
                            <div className="flex gap-3">
                                <input
                                    type="email"
                                    placeholder="your-email@example.com"
                                    value={applicationEmail}
                                    onChange={(e) => setApplicationEmail(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && fetchApplications(applicationEmail)}
                                    className="input-field flex-1 h-14"
                                />
                                <button
                                    onClick={() => fetchApplications(applicationEmail)}
                                    disabled={appLoading || !validateEmail(applicationEmail)}
                                    className="btn-primary px-8 h-14 disabled:opacity-50"
                                >
                                    {appLoading ? <Loader2 className="animate-spin" size={20} /> : <><Search size={18} /> Lookup</>}
                                </button>
                            </div>
                        </div>

                        {/* Applications List */}
                        {applications.length > 0 && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-xl font-black text-slate-900">{applications.length} Application{applications.length !== 1 ? 's' : ''} Found</h2>
                                    <button onClick={() => fetchApplications(applicationEmail)} className="text-sm text-indigo-600 font-bold flex items-center gap-1 hover:text-indigo-700">
                                        <RefreshCw size={14} /> Refresh
                                    </button>
                                </div>

                                {applications.map(app => {
                                    const badge = getStatusBadge(app);
                                    const BadgeIcon = badge.icon;
                                    return (
                                        <motion.div key={app._id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                                            className="bg-white rounded-[2rem] border border-slate-200 p-8 shadow-sm hover:shadow-md transition-all">
                                            <div className="flex flex-col lg:flex-row gap-6">
                                                {/* Job Info */}
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-3 mb-3">
                                                        <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 font-black text-lg">
                                                            {app.jobTitle?.charAt(0)}
                                                        </div>
                                                        <div>
                                                            <h3 className="text-xl font-black text-slate-900">{app.jobTitle}</h3>
                                                            <p className="text-xs text-slate-400 font-medium">Applied {new Date(app.appliedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                                                        </div>
                                                    </div>

                                                    {app.jobSkills?.length > 0 && (
                                                        <div className="flex flex-wrap gap-2 mb-4">
                                                            {app.jobSkills.slice(0, 4).map((s, i) => (
                                                                <span key={i} className="text-xs bg-slate-100 text-slate-600 font-bold px-3 py-1 rounded-full">{s}</span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Score & Status */}
                                                <div className="flex flex-col items-end gap-3 min-w-[200px]">
                                                    {/* Status Badge */}
                                                    <div className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest flex items-center gap-2 ${badge.color}`}>
                                                        <BadgeIcon size={14} className={app.status === 'Applied' ? 'animate-spin' : ''} />
                                                        {badge.text}
                                                    </div>

                                                    {/* Score */}
                                                    {app.resumeScore != null && (
                                                        <div className="flex items-center gap-3">
                                                            <div className="text-right">
                                                                <p className="text-xs text-slate-400 font-bold uppercase">Resume Score</p>
                                                                <p className={`text-3xl font-black ${app.resumeScore >= app.benchmarkScore ? 'text-green-600' : 'text-rose-600'}`}>
                                                                    {app.resumeScore}%
                                                                </p>
                                                            </div>
                                                            <div className="w-16 h-16">
                                                                <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                                                                    <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                                                        fill="none" stroke="#e2e8f0" strokeWidth="3" />
                                                                    <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                                                        fill="none"
                                                                        stroke={app.resumeScore >= app.benchmarkScore ? '#16a34a' : '#e11d48'}
                                                                        strokeWidth="3"
                                                                        strokeDasharray={`${app.resumeScore}, 100`} />
                                                                </svg>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {app.resumeScore == null && app.status === 'Applied' && (
                                                        <p className="text-sm text-amber-600 font-medium">⏳ Score being calculated...</p>
                                                    )}

                                                    {/* Benchmark Info */}
                                                    {app.resumeScore != null && (
                                                        <p className="text-xs text-slate-400 font-medium">
                                                            Benchmark: {app.benchmarkScore}% • {app.resumeScore >= app.benchmarkScore ? '✅ Passed' : '❌ Below threshold'}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Action Button */}
                                            {app.isEligibleForInterview && app.status === 'Qualified' && (
                                                <div className="mt-6 pt-6 border-t border-slate-100 flex items-center justify-between">
                                                    <div className="flex items-center gap-2 text-green-600">
                                                        <Award size={20} />
                                                        <span className="font-bold text-sm">You are eligible for the AI-powered interview!</span>
                                                    </div>
                                                    <button
                                                        onClick={() => handleStartInterview(app)}
                                                        disabled={interviewLoading === app._id}
                                                        className="btn-primary px-8 py-3 disabled:opacity-50"
                                                    >
                                                        {interviewLoading === app._id ? (
                                                            <><Loader2 className="animate-spin" size={18} /> Generating Questions...</>
                                                        ) : (
                                                            <><Play size={18} /> Take Interview</>
                                                        )}
                                                    </button>
                                                </div>
                                            )}

                                            {app.status === 'Interviewing' && (
                                                <div className="mt-6 pt-6 border-t border-slate-100 flex items-center justify-between">
                                                    <div className="flex items-center gap-2 text-indigo-600">
                                                        <Loader2 size={18} className="animate-spin" />
                                                        <span className="font-bold text-sm">Interview is ready for you!</span>
                                                    </div>
                                                    <button
                                                        onClick={() => handleStartInterview(app)}
                                                        disabled={interviewLoading === app._id}
                                                        className="btn-primary bg-indigo-50 border-indigo-200 text-indigo-600 px-8 py-3 hover:bg-indigo-600 hover:text-white transition-all"
                                                    >
                                                        {interviewLoading === app._id ? (
                                                            <><Loader2 className="animate-spin" size={18} /> Resuming...</>
                                                        ) : (
                                                            <><Play size={18} /> Join Interview Room</>
                                                        )}
                                                    </button>
                                                </div>
                                            )}
                                            {app.status === 'Completed' && app.interviewResult && (
                                                <div className="mt-8 pt-6 border-t border-slate-100">
                                                    <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                                                        <div className="flex-1 space-y-2">
                                                            <div className="flex items-center gap-2">
                                                                <Target size={20} className="text-indigo-600" />
                                                                <h4 className="font-black text-slate-900">AI Interview Feedback</h4>
                                                            </div>
                                                            <p className="text-slate-500 text-sm leading-relaxed italic">"{app.interviewResult.aiReport}"</p>
                                                        </div>
                                                        <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-3xl border border-slate-100 min-w-[240px]">
                                                            <div className="text-center flex-1">
                                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Interview Score</p>
                                                                <p className={`text-2xl font-black ${app.interviewResult.isPassed ? 'text-green-600' : 'text-slate-600'}`}>
                                                                    {app.interviewResult.totalScore}%
                                                                </p>
                                                            </div>
                                                            <div className="w-px h-10 bg-slate-200" />
                                                            <div className="text-center flex-1">
                                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Verdict</p>
                                                                <span className={`inline-block mt-1 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter ${app.interviewResult.isPassed ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                                                    {app.interviewResult.isPassed ? 'SELECTED' : 'NOT SELECTED'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </motion.div>
                                    );
                                })}
                            </div>
                        )}

                        {applications.length === 0 && applicationEmail && !appLoading && (
                            <div className="bg-white rounded-3xl border border-slate-200 p-16 text-center shadow-sm">
                                <FileText size={48} className="text-slate-300 mx-auto mb-4" />
                                <h3 className="text-xl font-black text-slate-900 mb-2">No applications found</h3>
                                <p className="text-slate-400 mb-6">We couldn't find any applications for this email address.</p>
                                <button onClick={() => setActiveTab('jobs')} className="btn-primary px-8 mx-auto">
                                    <Search size={18} /> Browse Jobs
                                </button>
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ========== APPLY MODAL ========== */}
            {showApplyModal && selectedJob && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                        className="bg-white rounded-[2rem] max-w-lg w-full relative shadow-2xl border border-slate-200">
                        <button onClick={() => { setShowApplyModal(false); setApplySuccess(false); }}
                            className="absolute right-6 top-6 text-slate-400 hover:text-slate-900 transition-colors z-10">
                            <X size={24} />
                        </button>

                        <div className="p-10">
                            {!applySuccess ? (
                                <>
                                    <h2 className="text-2xl font-black mb-2 text-slate-900">Apply for {selectedJob.title}</h2>
                                    <p className="text-slate-500 text-sm mb-8">Upload your resume for AI evaluation.</p>

                                    <form onSubmit={handleApplySubmit} className="space-y-6" noValidate>
                                        <div>
                                            <label className="text-xs uppercase text-slate-500 font-bold mb-2 block">Full Name</label>
                                            <input type="text" className={`input-field h-14 ${applyErrors.name ? 'border-rose-400' : ''}`}
                                                value={applyForm.name} onChange={e => { setApplyForm({ ...applyForm, name: e.target.value }); setApplyErrors({ ...applyErrors, name: undefined }); }}
                                                placeholder="Enter your full name" />
                                            {applyErrors.name && <p className="text-rose-500 text-xs mt-1.5 flex items-center gap-1"><AlertCircle size={12} /> {applyErrors.name}</p>}
                                        </div>

                                        <div>
                                            <label className="text-xs uppercase text-slate-500 font-bold mb-2 block">Email Address</label>
                                            <input type="email" className={`input-field h-14 ${applyErrors.email ? 'border-rose-400' : ''}`}
                                                value={applyForm.email} onChange={e => { setApplyForm({ ...applyForm, email: e.target.value }); setApplyErrors({ ...applyErrors, email: undefined }); }}
                                                placeholder="your-email@example.com" />
                                            {applyErrors.email && <p className="text-rose-500 text-xs mt-1.5 flex items-center gap-1"><AlertCircle size={12} /> {applyErrors.email}</p>}
                                        </div>

                                        <div>
                                            <label className="text-xs uppercase text-slate-500 font-bold mb-2 block">Resume (PDF)</label>
                                            <div className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${applyErrors.file ? 'border-rose-400' : resumeFile ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300'}`}>
                                                <input type="file" className="hidden" id="resume-upload" accept=".pdf"
                                                    onChange={e => { setResumeFile(e.target.files[0]); setApplyErrors({ ...applyErrors, file: undefined }); }} />
                                                <label htmlFor="resume-upload" className="cursor-pointer">
                                                    {resumeFile ? (
                                                        <div className="flex flex-col items-center gap-2">
                                                            <CheckCircle className="text-indigo-600" size={32} />
                                                            <span className="text-sm font-semibold text-indigo-600">{resumeFile.name}</span>
                                                            <span className="text-xs text-slate-400">{(resumeFile.size / 1024).toFixed(1)} KB</span>
                                                        </div>
                                                    ) : (
                                                        <div className="flex flex-col items-center gap-2">
                                                            <Upload className="text-slate-400" size={32} />
                                                            <span className="text-sm text-slate-500">Click to upload your resume</span>
                                                            <span className="text-xs text-slate-400">PDF files only</span>
                                                        </div>
                                                    )}
                                                </label>
                                            </div>
                                            {applyErrors.file && <p className="text-rose-500 text-xs mt-1.5 flex items-center gap-1"><AlertCircle size={12} /> {applyErrors.file}</p>}
                                        </div>

                                        <button type="submit" disabled={applyLoading} className="btn-primary w-full h-14 disabled:opacity-50">
                                            {applyLoading ? <Loader2 className="animate-spin" size={20} /> : 'Submit Application'}
                                        </button>
                                    </form>
                                </>
                            ) : (
                                /* SUCCESS VIEW */
                                <div className="text-center py-8">
                                    <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                                        <CheckCircle size={40} className="text-green-600" />
                                    </div>
                                    <h2 className="text-3xl font-black text-slate-900 mb-3">Application Submitted!</h2>
                                    <p className="text-slate-500 mb-2">Your resume is being analyzed by our AI engine.</p>
                                    <p className="text-slate-400 text-sm mb-8">Check your status in the <strong>My Applications</strong> tab using your email.</p>

                                    <div className="flex flex-col gap-3">
                                        <button onClick={() => {
                                            setShowApplyModal(false);
                                            setApplySuccess(false);
                                            setActiveTab('applications');
                                            setTimeout(() => fetchApplications(applicationEmail), 500);
                                        }} className="btn-primary w-full h-14">
                                            <FileText size={18} /> View My Applications
                                        </button>
                                        <button onClick={() => { setShowApplyModal(false); setApplySuccess(false); }}
                                            className="w-full h-14 border-2 border-slate-200 rounded-2xl font-bold hover:bg-slate-50 transition-all">
                                            Continue Browsing
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </div>
    );
}
