import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Send, Loader2, StopCircle, AlertCircle, ArrowLeft, CheckCircle, Award } from 'lucide-react';

const socket = io('http://localhost:5000');

export default function InterviewRoom({ candidateId, jobId, preloadedQuestions, jobTitle, onComplete }) {
    const [questions, setQuestions] = useState(preloadedQuestions || []);
    const [currentQIndex, setCurrentQIndex] = useState(0);
    const [answer, setAnswer] = useState('');
    const [log, setLog] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [interviewComplete, setInterviewComplete] = useState(false);
    const [aiBehavior, setAiBehavior] = useState({ label: 'Analyzing...', confidence: 70 });

    const videoRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const chatEndRef = useRef(null);

    useEffect(() => {
        socket.emit('join-session', candidateId);

        // Show first question
        if (questions.length > 0) {
            const firstQ = questions[0];
            setLog([{ type: 'ai', text: firstQ.text, questionId: firstQ.id }]);
        }

        startCamera();

        return () => {
            stopCamera();
        };
    }, []);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [log]);

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            if (videoRef.current) videoRef.current.srcObject = stream;
        } catch (err) {
            console.warn('Camera access denied or unavailable:', err.message);
        }
    };

    const stopCamera = () => {
        const stream = videoRef.current?.srcObject;
        stream?.getTracks().forEach(track => track.stop());
    };

    const startRecording = () => {
        setIsRecording(true);
        try {
            const stream = videoRef.current.srcObject;
            const recorder = new MediaRecorder(stream);
            recorder.start();
            mediaRecorderRef.current = recorder;
        } catch (err) {
            console.warn('Recording failed:', err.message);
        }
    };

    const stopRecording = () => {
        setIsRecording(false);
        mediaRecorderRef.current?.stop();
    };

    const handleSend = () => {
        if (!answer.trim() || loading) return;

        const currentMsg = log.filter(m => m.type === 'ai').pop();
        const currentQId = currentMsg?.questionId || 'unknown';

        // Add user answer to log
        setLog(prev => [...prev, { type: 'user', text: answer }]);

        // Send to backend for scoring and adaptive selection
        setLoading(true);
        socket.emit('submit-answer', {
            sessionId: candidateId,
            answer,
            questionId: currentQId,
            timestamp: new Date().toISOString()
        });

        setAnswer('');
    };

    useEffect(() => {
        const handleNextStep = (data) => {
            setLoading(false);
            const { nextQuestion, score, behavioral } = data;

            if (behavioral) {
                setAiBehavior({
                    label: behavioral.label,
                    confidence: Math.round(behavioral.confidence_score * 100)
                });
            }

            if (nextQuestion) {
                if (nextQuestion.id === 'end') {
                    setInterviewComplete(true);
                    setLog(prev => [...prev, {
                        type: 'ai',
                        text: '🎉 Interview analysis complete! We have gathered sufficient evidence of your capabilities. Your responses have been recorded and are being evaluated.'
                    }]);
                } else {
                    setLog(prev => [...prev, { type: 'ai', text: nextQuestion.text, questionId: nextQuestion.id }]);
                    setCurrentQIndex(prev => prev + 1);
                    // Add to questions pool if not already there to maintain progress bar
                    setQuestions(prev => {
                        if (prev.find(q => q.id === nextQuestion.id)) return prev;
                        return [...prev, nextQuestion];
                    });
                }
            }
        };

        socket.on('next-step', handleNextStep);
        return () => socket.off('next-step', handleNextStep);
    }, [questions]);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    if (interviewComplete) {
        return (
            <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                    className="bg-white rounded-[2rem] p-16 max-w-lg text-center shadow-2xl border border-slate-200">
                    <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-8">
                        <Award size={48} className="text-green-600" />
                    </div>
                    <h1 className="text-4xl font-black text-slate-900 mb-4">Interview Complete!</h1>
                    <p className="text-slate-500 mb-2">You answered {questions.length} questions for</p>
                    <p className="text-xl font-bold text-indigo-600 mb-8">{jobTitle || 'this position'}</p>
                    <p className="text-slate-400 text-sm mb-10">Our AI is analyzing your responses. Results will be available in your application dashboard.</p>
                    <button onClick={onComplete} className="btn-primary px-10 py-4 text-lg w-full">
                        <ArrowLeft size={20} /> Back to My Applications
                    </button>
                </motion.div>
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-[#0d1117] p-6 gap-6">
            {/* Left Column: Video & Controls */}
            <div className="flex-[2] flex flex-col gap-6">
                {/* Header Bar */}
                <div className="flex items-center justify-between px-2">
                    <div>
                        <h2 className="text-white font-black text-lg">{jobTitle || 'AI Interview'}</h2>
                        <p className="text-gray-400 text-xs">Question {currentQIndex + 1} of {questions.length}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="bg-white/10 px-4 py-2 rounded-full text-xs font-bold text-white">
                            Progress: {Math.round(((currentQIndex) / questions.length) * 100)}%
                        </div>
                    </div>
                </div>

                {/* Video Feed */}
                <div className="relative glass-card p-0 overflow-hidden flex-1 group" style={{ background: '#1a1a2e' }}>
                    <video ref={videoRef} autoPlay muted className="w-full h-full object-cover" />
                    <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/50 px-3 py-1.5 rounded-full backdrop-blur-md">
                        <div className={`w-2.5 h-2.5 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-green-500'}`} />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-white">
                            {isRecording ? 'Recording' : 'Camera On'}
                        </span>
                    </div>

                    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4">
                        {!isRecording ? (
                            <button onClick={startRecording}
                                className="w-14 h-14 bg-red-600 rounded-full flex items-center justify-center hover:bg-red-500 transition-all shadow-xl">
                                <div className="w-5 h-5 bg-white rounded-sm" />
                            </button>
                        ) : (
                            <button onClick={stopRecording}
                                className="w-14 h-14 bg-white rounded-full flex items-center justify-center hover:bg-gray-200 transition-all shadow-xl">
                                <StopCircle className="text-black" size={28} />
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex gap-4">
                    <div className="glass-card flex-1 flex items-center gap-4 bg-indigo-600/10 border-indigo-500/30 py-3 px-5">
                        <AlertCircle className="text-indigo-400" size={18} />
                        <p className="text-sm text-indigo-300 font-medium">Speak clearly. You can type your answer or use voice recording.</p>
                    </div>

                    <div className="glass-card flex items-center gap-3 bg-slate-800/50 border-white/5 py-3 px-5 min-w-[200px]">
                        <div className="flex flex-col">
                            <span className="text-[10px] font-bold uppercase text-gray-500">AI Observation</span>
                            <span className={`text-xs font-bold ${aiBehavior.confidence > 60 ? 'text-green-400' : 'text-amber-400'}`}>
                                {aiBehavior.label}
                            </span>
                        </div>
                        <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <motion.div
                                className={`h-full ${aiBehavior.confidence > 60 ? 'bg-green-500' : 'bg-amber-500'}`}
                                initial={{ width: '50%' }}
                                animate={{ width: `${aiBehavior.confidence}%` }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Right Column: AI Chat & Input */}
            <div className="flex-1 flex flex-col gap-4 max-w-md">
                {/* Progress Dots */}
                <div className="flex gap-1.5 px-2">
                    {questions.map((_, i) => (
                        <div key={i} className={`h-1.5 flex-1 rounded-full transition-all ${i <= currentQIndex ? 'bg-indigo-500' : 'bg-white/10'}`} />
                    ))}
                </div>

                {/* Chat Log */}
                <div className="glass-card flex-1 overflow-y-auto flex flex-col gap-4 custom-scrollbar" style={{ background: 'rgba(255,255,255,0.03)' }}>
                    {log.map((msg, i) => (
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            key={i}
                            className={`p-4 rounded-2xl max-w-[90%] ${msg.type === 'ai'
                                ? 'bg-white/5 self-start rounded-tl-none border border-white/10'
                                : 'bg-indigo-600/20 self-end rounded-tr-none border border-indigo-500/30'
                                }`}
                        >
                            {msg.type === 'ai' && (
                                <span className="text-[10px] font-bold uppercase text-indigo-400 tracking-widest block mb-1">AI Interviewer</span>
                            )}
                            <p className="text-sm leading-relaxed text-white">{msg.text}</p>
                        </motion.div>
                    ))}
                    {loading && (
                        <div className="flex items-center gap-3 text-gray-400 text-xs px-2">
                            <Loader2 size={14} className="animate-spin" /> Analyzing your response...
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </div>

                {/* Input Area */}
                <div className="glass-card p-4 flex gap-3 items-end" style={{ background: 'rgba(255,255,255,0.05)' }}>
                    <textarea
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={loading || interviewComplete}
                        placeholder="Type your answer... (Enter to send, Shift+Enter for new line)"
                        className="flex-1 bg-transparent border-none focus:ring-0 resize-none h-20 text-sm text-white placeholder-gray-500"
                    />
                    <button
                        onClick={handleSend}
                        disabled={loading || !answer.trim() || interviewComplete}
                        className="p-4 bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-all disabled:opacity-30"
                    >
                        <Send size={20} className="text-white" />
                    </button>
                </div>
            </div>
        </div>
    );
}
