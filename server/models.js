const mongoose = require('mongoose');

const JobSchema = new mongoose.Schema({
  title: String,
  description: String,
  skillsRequired: [String],
  experienceLevel: String, // Entry, Mid, Senior
  workMode: { type: String, enum: ['Remote', 'Hybrid', 'Onsite'], default: 'Remote' },
  jobType: { type: String, enum: ['Full-time', 'Contract', 'Internship', 'Freelance'], default: 'Full-time' },
  salaryRange: String,
  benchmarkScore: { type: Number, default: 70 }, // Minimum resume score to qualify
  interviewQuestionsCount: { type: Number, default: 5 },
  difficulty: { type: String, default: 'Intermediate' },
  postedAt: { type: Date, default: Date.now }
});

const CandidateSchema = new mongoose.Schema({
  name: String,
  email: String,
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  resumeUrl: String,
  resumeScore: Number,
  resumeText: String,
  status: { type: String, enum: ['Applied', 'Qualified', 'Rejected', 'Interviewing', 'Completed'], default: 'Applied' },
  appliedAt: { type: Date, default: Date.now }
});

const InterviewSchema = new mongoose.Schema({
  candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate' },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  questions: [{
    questionText: String,
    answerText: String,
    score: Number,
    behavioralScore: Number, // 0.0 to 1.0
    behavioralLabel: String, // Confident, Nervous, etc.
    audioUrl: String,
    timestamp: { type: Date, default: Date.now }
  }],
  averageConfidence: Number,
  totalScore: Number,
  aiReport: String,
  isPassed: Boolean,
  completedAt: Date
});

const AdminSchema = new mongoose.Schema({
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  name: String,
  role: { type: String, default: 'admin' }
});

module.exports = {
  Job: mongoose.model('Job', JobSchema),
  Candidate: mongoose.model('Candidate', CandidateSchema),
  Interview: mongoose.model('Interview', InterviewSchema),
  Admin: mongoose.model('Admin', AdminSchema)
};
