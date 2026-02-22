import React, { useState } from 'react';
import axios from 'axios';
import { X, Upload, CheckCircle, Loader2, AlertCircle } from 'lucide-react';

export default function ApplyModal({ job, onClose, onApplied }) {
    const [formData, setFormData] = useState({ name: '', email: '' });
    const [file, setFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});

    const validateEmail = (email) => {
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        return emailRegex.test(email);
    };

    const validateForm = () => {
        const newErrors = {};

        if (!formData.name.trim()) {
            newErrors.name = 'Full name is required';
        } else if (formData.name.trim().length < 2) {
            newErrors.name = 'Name must be at least 2 characters';
        }

        if (!formData.email.trim()) {
            newErrors.email = 'Email address is required';
        } else if (!validateEmail(formData.email.trim())) {
            newErrors.email = 'Please enter a valid email address (e.g. john@example.com)';
        }

        if (!file) {
            newErrors.file = 'Please upload your resume';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleEmailChange = (e) => {
        const email = e.target.value;
        setFormData({ ...formData, email });
        // Clear email error on change if it becomes valid
        if (errors.email && validateEmail(email.trim())) {
            setErrors(prev => ({ ...prev, email: undefined }));
        }
    };

    const handleNameChange = (e) => {
        const name = e.target.value;
        setFormData({ ...formData, name });
        if (errors.name && name.trim().length >= 2) {
            setErrors(prev => ({ ...prev, name: undefined }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateForm()) return;

        setLoading(true);
        const data = new FormData();
        data.append('name', formData.name.trim());
        data.append('email', formData.email.trim());
        data.append('jobId', job._id);
        data.append('resume', file);

        try {
            const res = await axios.post('http://127.0.0.1:5000/api/apply', data);
            onApplied(res.data.candidateId);
        } catch (err) {
            alert('Failed to apply. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="glass-card max-w-lg w-full relative">
                <button onClick={onClose} className="absolute right-4 top-4 text-gray-400 hover:text-slate-900 transition-colors">
                    <X size={24} />
                </button>

                <h2 className="text-2xl font-bold mb-2 text-slate-900">Apply for {job.title}</h2>
                <p className="text-slate-500 text-sm mb-8">Upload your resume to qualify for the AI interview.</p>

                <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                    <div>
                        <label className="text-xs uppercase text-slate-500 font-bold mb-2 block">Full Name</label>
                        <input
                            type="text"
                            className={`input-field ${errors.name ? 'border-rose-400 focus:border-rose-500 focus:shadow-rose-100' : ''}`}
                            required
                            value={formData.name}
                            onChange={handleNameChange}
                            placeholder="Enter your full name"
                        />
                        {errors.name && (
                            <div className="flex items-center gap-1.5 mt-2 text-rose-500 text-xs font-medium">
                                <AlertCircle size={14} />
                                <span>{errors.name}</span>
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="text-xs uppercase text-slate-500 font-bold mb-2 block">Email Address</label>
                        <input
                            type="email"
                            className={`input-field ${errors.email ? 'border-rose-400 focus:border-rose-500 focus:shadow-rose-100' : ''}`}
                            required
                            value={formData.email}
                            onChange={handleEmailChange}
                            placeholder="e.g. john@example.com"
                        />
                        {errors.email && (
                            <div className="flex items-center gap-1.5 mt-2 text-rose-500 text-xs font-medium">
                                <AlertCircle size={14} />
                                <span>{errors.email}</span>
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="text-xs uppercase text-slate-500 font-bold mb-2 block">Resume (PDF)</label>
                        <div className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${errors.file ? 'border-rose-400' : file ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300'}`}>
                            <input
                                type="file"
                                className="hidden"
                                id="resume-upload"
                                accept=".pdf"
                                onChange={e => { setFile(e.target.files[0]); setErrors(prev => ({ ...prev, file: undefined })); }}
                            />
                            <label htmlFor="resume-upload" className="cursor-pointer">
                                {file ? (
                                    <div className="flex flex-col items-center gap-2">
                                        <CheckCircle className="text-indigo-600" size={32} />
                                        <span className="text-sm font-semibold text-indigo-600">{file.name}</span>
                                        <span className="text-xs text-slate-400">{(file.size / 1024).toFixed(1)} KB</span>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center gap-2">
                                        <Upload className="text-slate-400" size={32} />
                                        <span className="text-sm text-slate-500">Click to upload or drag and drop</span>
                                        <span className="text-xs text-slate-400">PDF files only</span>
                                    </div>
                                )}
                            </label>
                        </div>
                        {errors.file && (
                            <div className="flex items-center gap-1.5 mt-2 text-rose-500 text-xs font-medium">
                                <AlertCircle size={14} />
                                <span>{errors.file}</span>
                            </div>
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="btn-primary w-full h-14 disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="animate-spin mx-auto" /> : 'Proceed to Skill Evaluation'}
                    </button>
                </form>
            </div>
        </div>
    );
}
