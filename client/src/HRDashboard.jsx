import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Plus, Users, Briefcase, BarChart3, ChevronRight, ArrowRight,
    Search, Filter, Calendar, Settings, Bell, LogOut,
    Target, Award, Clock, LayoutDashboard, Database, CheckCircle2, Sparkles,
    Trash2, X, Edit
} from 'lucide-react';

export default function HRDashboard({ onHome, onLogout }) {
    const adminUser = JSON.parse(localStorage.getItem('adminUser') || '{"name":"Senior Admin","email":"hr@nexgen.ai"}');

    const [stats, setStats] = useState({ totalCandidates: 0, jobsCount: 0, interviewsCount: 0, avgScore: 0, growth: {} });
    const [notifications, setNotifications] = useState([]);
    const [activeTab, setActiveTab] = useState('stats');
    const [showNotifications, setShowNotifications] = useState(false);
    const [jobs, setJobs] = useState([]);
    const [interviews, setInterviews] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [newJob, setNewJob] = useState({
        title: '', description: '', skillsRequired: '',
        difficulty: 'Intermediate', benchmarkScore: 70,
        interviewQuestionsCount: 5, workMode: 'Remote',
        jobType: 'Full-time', salaryRange: '$80K - $120K'
    });
    const [isEditing, setIsEditing] = useState(false);
    const [editingId, setEditingId] = useState(null);
    useEffect(() => {
        // Set axios defaults for this session (only once)
        const interceptor = axios.interceptors.request.use(config => {
            const token = localStorage.getItem('adminToken');
            if (token) config.headers.Authorization = `Bearer ${token}`;
            return config;
        });

        fetchData();
        fetchStats();
        fetchNotifications();

        return () => axios.interceptors.request.eject(interceptor);
    }, []);

    const fetchStats = async () => {
        try {
            const res = await axios.get('http://127.0.0.1:5000/api/hr/stats');
            setStats(res.data);
        } catch (err) { console.error("Stats fetch failed"); }
    };

    const fetchNotifications = async () => {
        try {
            const res = await axios.get('http://127.0.0.1:5000/api/hr/notifications');
            setNotifications(res.data);
        } catch (err) { console.error("Notifications fetch failed"); }
    };

    const fetchData = async () => {
        try {
            setLoading(true);
            const [jobRes, intRes] = await Promise.all([
                axios.get('http://127.0.0.1:5000/api/jobs'),
                axios.get('http://127.0.0.1:5000/api/hr/interviews').catch(() => ({ data: [] }))
            ]);
            setJobs(jobRes.data);
            setInterviews(intRes.data);
        } catch (err) {
            console.error("Fetch error:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteJob = async (id) => {
        if (!window.confirm("Are you sure you want to delete this job posting?")) return;
        try {
            await axios.delete(`http://127.0.0.1:5000/api/hr/jobs/${id}`);
            fetchData();
        } catch (err) { alert("Failed to delete job."); }
    };

    const handleDeleteInterview = async (id) => {
        if (!window.confirm("Are you sure you want to delete this application?")) return;
        try {
            await axios.delete(`http://127.0.0.1:5000/api/hr/interviews/${id}`);
            fetchData();
        } catch (err) { alert("Failed to delete application."); }
    };

    const handleUpdateBenchmark = async (job) => {
        const newScore = prompt("Enter new benchmark score (1-100):", job.benchmarkScore);
        if (!newScore || isNaN(newScore)) return;
        try {
            await axios.put(`http://127.0.0.1:5000/api/hr/jobs/${job._id}`, { benchmarkScore: Number(newScore) });
            fetchData();
        } catch (err) { alert("Failed to update benchmark."); }
    };

    const handleCreateJob = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...newJob,
                skillsRequired: typeof newJob.skillsRequired === 'string'
                    ? newJob.skillsRequired.split(',').map(s => s.trim()).filter(s => s)
                    : newJob.skillsRequired
            };

            if (isEditing) {
                await axios.put(`http://127.0.0.1:5000/api/hr/jobs/${editingId}`, payload);
            } else {
                await axios.post('http://127.0.0.1:5000/api/hr/jobs', payload);
            }

            setNewJob({
                title: '', description: '', skillsRequired: '',
                difficulty: 'Intermediate', benchmarkScore: 70,
                interviewQuestionsCount: 5, workMode: 'Remote',
                jobType: 'Full-time', salaryRange: '$80K - $120K'
            });
            setIsEditing(false);
            setEditingId(null);
            setActiveTab('jobs');
            fetchData();
        } catch (err) {
            alert(isEditing ? "Failed to update job." : "Failed to post job.");
        }
    };

    const openEditForm = (job) => {
        setNewJob({
            ...job,
            skillsRequired: job.skillsRequired.join(', ')
        });
        setIsEditing(true);
        setEditingId(job._id);
        setActiveTab('create');
    };

    return (
        <div className="flex h-screen bg-[#F8FAFC] text-slate-900 overflow-hidden font-['Plus_Jakarta_Sans',sans-serif]">
            {/* Sidebar */}
            <div className="w-80 bg-white border-r border-slate-200 flex flex-col p-8">
                <div className="flex items-center gap-3 mb-12 cursor-pointer hover:opacity-80 transition-all" onClick={onHome}>
                    <div className="bg-indigo-600 p-2.5 rounded-2xl text-white shadow-lg shadow-indigo-200">
                        <LayoutDashboard size={24} />
                    </div>
                    <h2 className="text-2xl font-black tracking-tight">NexGen<span className="text-indigo-600">Admin</span></h2>
                </div>

                <nav className="flex flex-col gap-2 flex-1">
                    <SidebarLink icon={BarChart3} label="Dashboard" active={activeTab === 'stats'} onClick={() => setActiveTab('stats')} />
                    <SidebarLink icon={Briefcase} label="Postings" active={activeTab === 'jobs'} onClick={() => setActiveTab('jobs')} />
                    <SidebarLink icon={Users} label="Candidates" active={activeTab === 'candidates'} onClick={() => setActiveTab('candidates')} />
                    <SidebarLink icon={Plus} label="Create Job" active={activeTab === 'create'} onClick={() => setActiveTab('create')} />
                    <div className="h-px bg-slate-100 my-6" />
                    <SidebarLink icon={Settings} label="Governance" active={activeTab === 'governance'} onClick={() => setActiveTab('governance')} />
                    <SidebarLink icon={Database} label="AI Models" active={activeTab === 'aimodels'} onClick={() => setActiveTab('aimodels')} />
                </nav>

                <div className="mt-auto p-4 bg-white hover:bg-slate-50 rounded-3xl border border-slate-100 cursor-pointer transition-all" onClick={onLogout}>
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-black">
                            {adminUser.name.charAt(0)}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-black truncate">{adminUser.name}</p>
                            <p className="text-xs text-slate-400 truncate">{adminUser.email}</p>
                        </div>
                        <LogOut size={16} className="text-slate-400" />
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col overflow-hidden">
                <header className="h-20 bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center justify-between px-12 z-10">
                    <div className="relative w-96">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search analytics or candidates..."
                            className="input-field pl-12 border-none bg-slate-100 hover:bg-slate-200 transition-all font-medium py-2.5"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="relative">
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowNotifications(!showNotifications); }}
                                className="relative p-2 text-slate-400 hover:text-indigo-600 transition-all"
                            >
                                <Bell size={20} />
                                <div className="absolute top-2.5 right-2.5 w-2 h-2 bg-rose-500 rounded-full border-2 border-white" />
                            </button>

                            {showNotifications && (
                                <>
                                    {/* Click-outside overlay to close */}
                                    <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
                                    <div className="absolute right-0 mt-4 w-80 bg-white rounded-3xl shadow-2xl border border-slate-100 py-4 z-50 animate-fade-in">
                                        <div className="px-6 py-2 border-b border-slate-50 flex items-center justify-between">
                                            <h4 className="font-black text-xs uppercase tracking-widest text-slate-400">Notifications</h4>
                                            <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">{notifications.length} New</span>
                                        </div>
                                        <div className="max-h-96 overflow-y-auto">
                                            {notifications.map(n => (
                                                <NotificationItem
                                                    key={n.id}
                                                    title={n.title}
                                                    desc={n.desc}
                                                    time={n.time}
                                                    icon={Users}
                                                    color="bg-indigo-50 text-indigo-600"
                                                />
                                            ))}
                                            {notifications.length === 0 && (
                                                <div className="p-8 text-center text-xs text-slate-400 font-bold uppercase tracking-widest">No new updates</div>
                                            )}
                                        </div>
                                        <div className="px-6 pt-4 border-t border-slate-50">
                                            <button
                                                onClick={() => { setActiveTab('candidates'); setShowNotifications(false); }}
                                                className="text-indigo-600 text-xs font-black uppercase tracking-widest hover:text-indigo-700"
                                            >
                                                View All Updates
                                            </button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                        <button onClick={() => setActiveTab('create')} className="btn-primary px-6">
                            <Plus size={18} /> New Posting
                        </button>
                    </div>
                </header>

                <main className="flex-1 overflow-y-auto p-12 custom-scrollbar">
                    <AnimatePresence mode="wait">
                        {activeTab === 'stats' && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key="stats" className="space-y-8">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                    <StatsCard title="Total Applications" value={stats.totalCandidates} change={stats.growth?.candidates || "+0"} icon={Users} color="bg-indigo-50 text-indigo-600" />
                                    <StatsCard title="Avg. Resume Match" value={`${stats.avgResumeScore}%`} change={stats.growth?.resume || "+0%"} icon={Award} color="bg-emerald-50 text-emerald-600" />
                                    <StatsCard title="Avg. Interview" value={`${stats.avgInterviewScore}%`} change="+2.1%" icon={Target} color="bg-amber-50 text-amber-600" />
                                    <StatsCard title="Total Intervied" value={stats.interviewsCount} change={stats.growth?.interviews || "+0"} icon={Clock} color="bg-rose-50 text-rose-600" />
                                </div>

                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                    <div className="lg:col-span-2 bg-white border border-slate-200 rounded-[3rem] p-10 shadow-sm">
                                        <div className="flex items-center justify-between mb-8">
                                            <h3 className="text-xl font-black text-slate-900">Application Velocity</h3>
                                            <select className="bg-slate-50 border-none text-xs font-black uppercase tracking-widest px-4 py-2 rounded-xl">
                                                <option>Last 30 Days</option>
                                                <option>Last 7 Days</option>
                                            </select>
                                        </div>
                                        <div className="h-64 flex items-end gap-3 justify-between px-4 pb-4">
                                            {(stats.velocity?.length > 0 ? stats.velocity : [10, 5, 15, 8, 12, 6, 20]).map((h, i) => (
                                                <div key={i} className="flex-1 bg-indigo-100 rounded-t-lg transition-all hover:bg-indigo-600" style={{ height: `${Math.max(10, (h / (Math.max(...(stats.velocity || [20])) || 1)) * 100)}%` }} />
                                            ))}
                                        </div>
                                    </div>
                                    <div className="bg-white border border-slate-200 rounded-[3rem] p-10 shadow-sm">
                                        <h3 className="text-xl font-black text-slate-900 mb-8">Role Distribution</h3>
                                        <div className="space-y-6">
                                            {Object.entries(stats.distribution || { Engineering: 0, Design: 0, Product: 0 }).map(([role, count]) => {
                                                const total = Object.values(stats.distribution || { Engineering: 0, Design: 0, Product: 0 }).reduce((a, b) => a + b, 0) || 1;
                                                const pct = Math.round((count / total) * 100);
                                                return (
                                                    <div key={role} className="space-y-2">
                                                        <div className="flex justify-between text-sm font-bold">
                                                            <span>{role}</span>
                                                            <span>{pct}%</span>
                                                        </div>
                                                        <div className="h-2 bg-slate-50 rounded-full overflow-hidden">
                                                            <div className={`h-full ${role === 'Engineering' ? 'bg-indigo-600' : role === 'Design' ? 'bg-emerald-600' : 'bg-amber-600'} rounded-full`} style={{ width: `${pct}%` }} />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'jobs' && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key="jobs">
                                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                                    {Array.isArray(jobs) && jobs
                                        .filter(j => (j.title || '').toLowerCase().includes((searchQuery || '').toLowerCase()))
                                        .map(job => (
                                            <div key={job._id} className="bg-white border border-slate-200 rounded-[2.5rem] p-8 hover:border-indigo-600/30 transition-all group flex flex-col h-full">
                                                <div className="flex items-center justify-between mb-6">
                                                    <div className="bg-indigo-50 text-indigo-600 p-3 rounded-2xl group-hover:bg-indigo-600 group-hover:text-white transition-all">
                                                        <Briefcase size={24} />
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <button
                                                            onClick={() => openEditForm(job)}
                                                            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-600 hover:text-white transition-all font-black text-[10px] uppercase tracking-wider"
                                                        >
                                                            <Edit size={14} /> Edit Listing
                                                        </button>
                                                        <button onClick={() => handleDeleteJob(job._id)} className="p-2 text-slate-300 hover:text-rose-500 transition-colors">
                                                            <Trash2 size={16} />
                                                        </button>
                                                        <span className="bg-indigo-50 text-indigo-600 text-[10px] font-black px-3 py-1 rounded-full">{job.difficulty}</span>
                                                    </div>
                                                </div>
                                                <h3 className="text-xl font-black mb-2 text-slate-900 line-clamp-1">{job.title}</h3>
                                                <p className="text-slate-400 text-sm line-clamp-2 mb-6 font-medium flex-1">{job.description}</p>

                                                <div className="flex items-center justify-between pt-6 border-t border-slate-100 mt-auto">
                                                    <div className="flex flex-col gap-1">
                                                        <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Benchmark</span>
                                                        <button onClick={() => handleUpdateBenchmark(job)} className="text-sm font-black text-indigo-600 hover:bg-indigo-50 px-2 py-0.5 rounded-lg transition-all">
                                                            {job.benchmarkScore}%+
                                                        </button>
                                                    </div>
                                                    <div className="flex -space-x-2">
                                                        {[1, 2, 3].map(i => <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-slate-200" />)}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    <button onClick={() => setActiveTab('create')} className="border-2 border-dashed border-slate-200 rounded-[2.5rem] flex flex-col items-center justify-center gap-3 p-8 group hover:border-indigo-600 hover:bg-white text-slate-400 hover:text-indigo-600 transition-all">
                                        <div className="p-4 bg-slate-100 rounded-2xl group-hover:bg-indigo-50 transition-all"><Plus size={32} /></div>
                                        <span className="font-black text-sm uppercase tracking-widest">Add Professional Role</span>
                                    </button>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'candidates' && (
                            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} key="talent" className="bg-white border border-slate-201 rounded-[3rem] p-4 shadow-sm">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="text-slate-400 text-[11px] font-black uppercase tracking-widest border-b border-slate-100">
                                            <th className="p-6">Talent</th>
                                            <th className="p-6">Applied For</th>
                                            <th className="p-6 text-center">Resume Match</th>
                                            <th className="p-6 text-center">Interview Score</th>
                                            <th className="p-6">Status</th>
                                            <th className="p-6">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {interviews
                                            .filter(i => (i.candidateId?.name || '').toLowerCase().includes((searchQuery || '').toLowerCase()) || (i.jobId?.title || '').toLowerCase().includes((searchQuery || '').toLowerCase()))
                                            .map(int => (
                                                <tr key={int._id} className="hover:bg-slate-50 transition-colors">
                                                    <td className="p-6">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center font-black text-indigo-600">{int.candidateId?.name?.[0] || '?'}</div>
                                                            <div>
                                                                <p className="font-black text-slate-900">{int.candidateId?.name || 'Unknown'}</p>
                                                                <p className="text-xs text-slate-400">{int.candidateId?.email}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-6 font-bold text-slate-600">{int.jobId?.title || 'Unknown Role'}</td>
                                                    <td className="p-6">
                                                        <div className="flex flex-col items-center gap-1">
                                                            <span className="text-sm font-black text-green-600">{int.candidateId?.resumeScore || 0}%</span>
                                                            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                                                <div className="h-full bg-green-500" style={{ width: `${int.candidateId?.resumeScore || 0}%` }} />
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-6">
                                                        <div className="flex flex-col items-center gap-1">
                                                            <span className="text-sm font-black text-indigo-600">{Math.max(0, int.totalScore || 0)}%</span>
                                                            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                                                <div className="h-full bg-indigo-600" style={{ width: `${Math.max(0, int.totalScore || 0)}%` }} />
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-6">
                                                        <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${int.isPassed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                            {int.isPassed ? 'Qualified' : 'Requires Review'}
                                                        </span>
                                                    </td>
                                                    <td className="p-6 text-center">
                                                        <button onClick={() => handleDeleteInterview(int._id)} className="text-slate-300 hover:text-rose-500 transition-colors">
                                                            <X size={16} /> {/* I'll add X to the imports */}
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                    </tbody>
                                </table>
                            </motion.div>
                        )}

                        {activeTab === 'create' && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key="create-form" className="max-w-4xl mx-auto">
                                <div className="bg-white border border-slate-200 rounded-[3rem] p-12 shadow-sm space-y-10">
                                    <div className="text-center space-y-2">
                                        <h2 className="text-4xl font-black text-slate-900 leading-tight">
                                            {isEditing ? "Update Job Posting" : "Post Professional Opening"}
                                        </h2>
                                        <p className="text-slate-400 font-medium">
                                            {isEditing ? "Refine the technical and behavioral alignment benchmarks." : "Configure the technical and behavioral alignment benchmarks for our AI evaluators."}
                                        </p>
                                    </div>

                                    <form onSubmit={handleCreateJob} className="space-y-8">
                                        <div className="space-y-6">
                                            <FormGroup label="Target Role Title">
                                                <input type="text" value={newJob.title} onChange={e => setNewJob({ ...newJob, title: e.target.value })} className="input-field h-14" placeholder="e.g. Staff Full Stack Engineer" required />
                                            </FormGroup>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <FormGroup label="Technical Difficulty">
                                                    <select value={newJob.difficulty} onChange={e => setNewJob({ ...newJob, difficulty: e.target.value })} className="input-field h-14 appearance-none font-bold">
                                                        <option>Entry</option>
                                                        <option>Intermediate</option>
                                                        <option>Senior</option>
                                                    </select>
                                                </FormGroup>
                                                <FormGroup label="Work Mode">
                                                    <select value={newJob.workMode} onChange={e => setNewJob({ ...newJob, workMode: e.target.value })} className="input-field h-14 appearance-none font-bold">
                                                        <option>Remote</option>
                                                        <option>Hybrid</option>
                                                        <option>Onsite</option>
                                                    </select>
                                                </FormGroup>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <FormGroup label="Job Type">
                                                    <select value={newJob.jobType} onChange={e => setNewJob({ ...newJob, jobType: e.target.value })} className="input-field h-14 appearance-none font-bold">
                                                        <option>Full-time</option>
                                                        <option>Contract</option>
                                                        <option>Internship</option>
                                                        <option>Freelance</option>
                                                    </select>
                                                </FormGroup>
                                                <FormGroup label="Salary Range">
                                                    <input type="text" value={newJob.salaryRange} onChange={e => setNewJob({ ...newJob, salaryRange: e.target.value })} className="input-field h-14" placeholder="e.g. $80K - $120K" />
                                                </FormGroup>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <FormGroup label="Pass Benchmark (%)">
                                                    <input type="number" value={newJob.benchmarkScore} onChange={e => setNewJob({ ...newJob, benchmarkScore: e.target.value })} className="input-field h-14" min="0" max="100" />
                                                </FormGroup>
                                                <FormGroup label="Interview Questions">
                                                    <input type="number" value={newJob.interviewQuestionsCount} onChange={e => setNewJob({ ...newJob, interviewQuestionsCount: e.target.value })} className="input-field h-14" min="1" max="15" />
                                                </FormGroup>
                                            </div>

                                            <FormGroup label="Key Skills (Separated by comma)">
                                                <input type="text" placeholder="React, Node.js, AWS, etc." value={newJob.skillsRequired} onChange={e => setNewJob({ ...newJob, skillsRequired: e.target.value })} className="input-field h-14" />
                                            </FormGroup>

                                            <FormGroup label="Role Mission & Responsibilities">
                                                <textarea value={newJob.description} onChange={e => setNewJob({ ...newJob, description: e.target.value })} className="input-field h-36 font-medium" placeholder="Describe the mission of this role..." />
                                            </FormGroup>
                                        </div>

                                        <div className="flex gap-4">
                                            {isEditing && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsEditing(false);
                                                        setEditingId(null);
                                                        setNewJob({
                                                            title: '', description: '', skillsRequired: '',
                                                            difficulty: 'Intermediate', benchmarkScore: 70,
                                                            interviewQuestionsCount: 5, workMode: 'Remote',
                                                            jobType: 'Full-time', salaryRange: '$80K - $120K'
                                                        });
                                                        setActiveTab('jobs');
                                                    }}
                                                    className="w-1/3 h-16 border-2 border-slate-200 rounded-2xl font-bold hover:bg-slate-50 transition-all text-lg"
                                                >
                                                    CANCEL
                                                </button>
                                            )}
                                            <button type="submit" className={`btn-primary h-16 text-lg tracking-tight ${isEditing ? 'w-2/3' : 'w-full'}`}>
                                                {isEditing ? "UPDATE PIPELINE CONFIG" : "PUBLISH ADAPTIVE PIPELINE"} <ArrowRight size={20} />
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'governance' && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key="governance" className="max-w-4xl mx-auto space-y-8">
                                <div className="bg-white border border-slate-200 rounded-[3rem] p-12 shadow-sm text-center">
                                    <Settings className="mx-auto text-slate-300 mb-6" size={48} />
                                    <h2 className="text-3xl font-black text-slate-900 mb-4">Governance & Compliance</h2>
                                    <p className="text-slate-400 mb-8 max-w-xl mx-auto">Configure hiring ethics, AI bias protection, and data privacy settings for your organization.</p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                                        <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 flex items-center justify-between font-bold">
                                            <span>Bias Monitoring</span>
                                            <span className="text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full text-xs uppercase">Active</span>
                                        </div>
                                        <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 flex items-center justify-between font-bold">
                                            <span>GDPR Compliance</span>
                                            <span className="text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full text-xs uppercase">Enabled</span>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'aimodels' && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key="aimodels" className="max-w-4xl mx-auto space-y-8">
                                <div className="bg-white border border-slate-200 rounded-[3rem] p-12 shadow-sm">
                                    <div className="flex items-center justify-between mb-8">
                                        <h2 className="text-3xl font-black text-slate-900">AI Model Registry</h2>
                                        <span className="text-indigo-600 bg-indigo-50 px-4 py-2 rounded-2xl text-xs font-black uppercase">v2.4.1 Active</span>
                                    </div>
                                    <div className="space-y-4">
                                        <div className="p-6 border border-slate-100 rounded-3xl flex items-center justify-between group hover:border-indigo-600 transition-all">
                                            <div className="flex items-center gap-4">
                                                <div className="bg-purple-100 text-purple-600 p-3 rounded-2xl"><Sparkles size={20} /></div>
                                                <div>
                                                    <p className="font-black">MiniLM Semantic Scoring</p>
                                                    <p className="text-xs text-slate-400">Local Transformer Model • Latency: 120ms</p>
                                                </div>
                                            </div>
                                            <ChevronRight className="text-slate-300 group-hover:text-indigo-600" />
                                        </div>
                                        <div className="p-6 border border-slate-100 rounded-3xl flex items-center justify-between group hover:border-indigo-600 transition-all opacity-50">
                                            <div className="flex items-center gap-4">
                                                <div className="bg-amber-100 text-amber-600 p-3 rounded-2xl"><Target size={20} /></div>
                                                <div>
                                                    <p className="font-black">Behavioral Sentiment (Beta)</p>
                                                    <p className="text-xs text-slate-400">GPT-4o Integration • Coming Soon</p>
                                                </div>
                                            </div>
                                            <ChevronRight className="text-slate-300" />
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'admin' && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key="admin" className="max-w-2xl mx-auto">
                                <div className="bg-white border border-slate-200 rounded-[3rem] p-12 shadow-sm text-center">
                                    <div className="w-24 h-24 bg-indigo-600 rounded-full mx-auto mb-6 flex items-center justify-center text-white text-3xl font-black">AD</div>
                                    <h2 className="text-3xl font-black text-slate-900 mb-2">Senior Admin Profile</h2>
                                    <p className="text-slate-400 mb-8">System Owner • hr@nexgen.ai</p>
                                    <div className="h-px bg-slate-100 mb-8" />
                                    <div className="space-y-4">
                                        <button className="w-full p-6 text-left border border-slate-100 rounded-3xl font-bold flex items-center justify-between hover:bg-slate-50">
                                            <span>Security & MFA</span>
                                            <ChevronRight size={18} className="text-slate-300" />
                                        </button>
                                        <button className="w-full p-6 text-left border border-slate-100 rounded-3xl font-bold flex items-center justify-between hover:bg-slate-50 text-rose-600">
                                            <span>Logout from Session</span>
                                            <LogOut size={18} />
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </main>
            </div>
        </div>
    );
}

function SidebarLink({ icon: Icon, label, active, onClick }) {
    return (
        <button onClick={onClick} className={`flex items-center gap-3 px-6 py-4 rounded-2xl transition-all font-black text-sm tracking-tight ${active ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-100' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-900 group'}`}>
            <Icon size={18} className={active ? 'text-white' : 'text-slate-300 group-hover:text-indigo-600'} /> {label}
        </button>
    );
}

function FormGroup({ label, children }) {
    return (
        <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest pl-2">{label}</label>
            {children}
        </div>
    );
}

function NotificationItem({ title, desc, time, icon: Icon, color }) {
    return (
        <div className="px-6 py-4 hover:bg-slate-50 transition-colors cursor-pointer flex gap-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                <Icon size={18} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-black text-slate-900 truncate">{title}</p>
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">{time}</span>
                </div>
                <p className="text-xs text-slate-500 truncate leading-relaxed">{desc}</p>
            </div>
        </div>
    );
}

function StatsCard({ title, value, change, icon: Icon, color }) {
    return (
        <div className="bg-white border border-slate-200 rounded-[2.5rem] p-8 shadow-sm hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-6">
                <div className={`p-3 rounded-2xl ${color}`}>
                    <Icon size={24} />
                </div>
                <span className={`text-xs font-black ${change.startsWith('+') ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {change}
                </span>
            </div>
            <p className="text-slate-400 text-xs font-black uppercase tracking-widest mb-1">{title}</p>
            <h4 className="text-3xl font-black text-slate-900">{value}</h4>
        </div>
    );
}
