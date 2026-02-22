require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const http = require('http');
const { Server } = require('socket.io');
const { Queue, Worker } = require('bullmq');
const cors = require('cors');
const vision = require('@google-cloud/vision');
const multer = require('multer');
const axios = require('axios');
const amqp = require('amqplib');
const { Storage } = require('@google-cloud/storage');
const path = require('path');
const pdf = require('pdf-parse');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Job, Candidate, Interview, Admin } = require('./models');

const JWT_SECRET = process.env.JWT_SECRET || 'nexgen-secret-key-2024';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

app.use(cors());
app.use(express.json());

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nextgen-hr')
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// Redis & RabbitMQ
const redisConnection = { host: process.env.REDIS_HOST || 'localhost', port: 6379 };
const interviewQueue = new Queue('interview', { connection: redisConnection });

let rabbitChannel;
async function connectRabbit() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost');
    rabbitChannel = await conn.createChannel();
    await rabbitChannel.assertQueue('resume-scoring');
    console.log('RabbitMQ Connected');
  } catch (err) { console.error('RabbitMQ Error', err.message); }
}
connectRabbit();

// GCP Storage
let storage, bucket;
try {
  storage = new Storage({ keyFilename: './gcp-key.json' });
  bucket = storage.bucket(process.env.GCP_BUCKET_NAME || 'nextgen-hr-assets');
} catch (e) {
  console.warn('GCP Storage initialization failed (expected if key is missing):', e.message);
}

// Multer Config
const upload = multer({ storage: multer.memoryStorage() });

// --- Auth Middleware ---
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) throw new Error();
    const decoded = jwt.verify(token, JWT_SECRET);
    const admin = await Admin.findById(decoded.id);
    if (!admin) throw new Error();
    req.admin = admin;
    next();
  } catch (e) {
    res.status(401).json({ error: 'Please authenticate.' });
  }
};

// --- Auth Endpoints ---
app.post('/api/admin/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const admin = new Admin({ email, password: hashedPassword, name });
    await admin.save();
    res.status(201).json({ message: 'Admin registered' });
  } catch (e) {
    res.status(400).json({ error: 'Registration failed' });
  }
});

app.post('/api/admin/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email });
    if (!admin || !(await bcrypt.compare(password, admin.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: admin._id }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, admin: { name: admin.name, email: admin.email } });
  } catch (e) {
    res.status(500).json({ error: 'Login failed' });
  }
});

// --- HR Dashboard API (Protected) ---
app.post('/api/hr/jobs', auth, async (req, res) => {
  try {
    console.log('Received Job Posting:', req.body);
    const job = new Job(req.body);
    await job.save();
    console.log('Job Saved Successfully:', job._id);
    res.status(201).json(job);
  } catch (error) {
    console.error('Job Creation Error:', error);
    res.status(500).json({ error: 'Failed to create job', details: error.message });
  }
});

app.get('/api/jobs', async (req, res) => {
  const { skills } = req.query;
  let filter = {};
  if (skills) filter.skillsRequired = { $in: skills.split(',') };
  const jobs = await Job.find(filter);
  res.json(jobs);
});

// --- Application Endpoint ---
app.post('/api/apply', upload.single('resume'), async (req, res) => {
  try {
    console.log('--- New Application Received ---');
    console.log('Body:', req.body);
    console.log('File:', req.file ? req.file.originalname : 'MISSING');

    const { name, email, jobId } = req.body;
    if (!jobId || !name || !email) {
       console.error('Validation Failed: Missing fields', req.body);
       return res.status(400).json({ error: 'Missing required fields' });
    }

    let job;
    try {
      job = await Job.findById(jobId);
    } catch (dbErr) {
      console.error('Database Error finding job:', dbErr.message);
      return res.status(400).json({ error: 'Invalid Job ID format' });
    }

    if (!job) {
      console.error('Job Not Found in DB:', jobId);
      return res.status(404).json({ error: 'Job not found' });
    }

    let resumeUrl = 'local-dummy-path';
    
    // Attempt GCP upload if bucket exists
    try {
      if (process.env.GCP_BUCKET_NAME) {
        console.log('Attempting GCP Upload...');
        const blob = bucket.file(`resumes/${Date.now()}-${req.file.originalname}`);
        const blobStream = blob.createWriteStream();
        blobStream.end(req.file.buffer);
        resumeUrl = blob.name;
      }
    } catch (gcpError) {
      console.error('GCP Upload Failed:', gcpError.message);
    }

    const candidate = new Candidate({
      name, email, jobId,
      resumeUrl: resumeUrl
    });
    
    console.log('Saving Candidate...');
    await candidate.save();
    console.log('Candidate Saved:', candidate._id);

    // Capture the file buffer NOW before the request object is recycled
    const fileBuffer = req.file ? Buffer.from(req.file.buffer) : null;
    const fileName = req.file ? req.file.originalname : 'none';

    // Run resume evaluation immediately (async, does not block response)
    (async () => {
      try {
        let extractedText = "";
        
        if (fileBuffer) {
          try {
            console.log(`Parsing PDF: ${fileName} (${fileBuffer.length} bytes)`);
            const data = await pdf(fileBuffer);
            extractedText = (data.text || "").trim();
            console.log(`PDF Extraction Successful: ${extractedText.length} characters extracted`);
            
            // Log first 200 chars for debugging
            if (extractedText.length > 0) {
              console.log(`Resume preview: "${extractedText.substring(0, 200)}..."`);
            } else {
              console.warn('PDF text extraction returned empty text (may be image-based PDF)');
            }
          } catch (pdfErr) {
            console.error('Local PDF Extraction Failed:', pdfErr.message);
          }
        } else {
          console.warn('No file buffer available for PDF parsing');
        }

        let score = 50; // Default fallback
        let scoreBreakdown = null;
        
        if (extractedText && extractedText.trim().length > 10) {
          try {
             console.log(`Sending extracted text (${extractedText.length} chars) to AI engine...`);
             const aiRes = await axios.post(`${process.env.AI_ENGINE_URL || 'http://localhost:8000'}/score-resume`, {
               resumeText: extractedText, 
               jobSkills: job.skillsRequired,
               jobDescription: job.description || ""
             }, { timeout: 15000 });
             
             score = aiRes.data.score || 50;
             console.log(`AI Engine scored resume: ${score}%`);
          } catch (e) {
             console.warn('AI Engine fail/timeout, using local semantic fallback:', e.message);
             const skills = job.skillsRequired || [];
             const textLower = (extractedText || "").toLowerCase();
             
             let skillMatches = 0;
             for (const skill of skills) {
               const skillLower = skill.toLowerCase().trim();
               if (textLower.includes(skillLower)) skillMatches++;
               else {
                 const partMatch = skillLower.split(/\s+/).some(w => w.length > 3 && textLower.includes(w));
                 if (partMatch) skillMatches += 0.5;
               }
             }
             
             const skillScore = skills.length > 0 ? (skillMatches / skills.length) * 80 : 50;
             score = Math.min(100, skillScore + 10);
          }
        } else {
          console.warn('Extraction yielded insufficient text. Using low default score.');
          score = 30;
        }

        candidate.resumeText = extractedText || "No text could be extracted from resume file.";
        candidate.resumeScore = Math.round(score);
        const passMark = typeof job.benchmarkScore === 'number' ? job.benchmarkScore : 70;
        candidate.status = candidate.resumeScore >= passMark ? 'Qualified' : 'Rejected';
        await candidate.save();
        console.log(`RESUME VERDICT: score=${candidate.resumeScore}, benchmark=${passMark}, status=${candidate.status}`);
        console.log(`Evaluation Complete: ${candidate.status} (${candidate.resumeScore}%) for candidate ${candidate._id}`);
      } catch (err) {
        console.error('Evaluation Failure:', err);
        try {
          candidate.resumeScore = 40;
          candidate.status = 40 >= job.benchmarkScore ? 'Qualified' : 'Rejected';
          await candidate.save();
        } catch(e) { console.error('Could not save fallback score:', e); }
      }
    })();

    res.json({ message: 'Application submitted successfully!', candidateId: candidate._id });
  } catch (err) {
    console.error('CRITICAL APPLICATION ERROR:', err);
    res.status(500).json({ error: 'Application failed', details: err.message });
  }
});

// --- Candidate Status ---
app.get('/api/candidate-status/:id', async (req, res) => {
  try {
    const candidate = await Candidate.findById(req.params.id).populate('jobId');
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
    res.json(candidate);
  } catch (err) {
    res.status(400).json({ error: 'Invalid candidate ID' });
  }
});

// --- Get Applications by Email ---
app.get('/api/my-applications', async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    
    const candidates = await Candidate.find({ email: email.trim().toLowerCase() })
      .populate('jobId')
      .sort({ appliedAt: -1 });
    
    // Build response with enriched data
    const applications = await Promise.all(candidates.map(async (c) => {
      let interviewResult = null;
      if (c.status === 'Completed') {
        const interview = await Interview.findOne({ candidateId: c._id });
        if (interview) {
          interviewResult = {
            totalScore: interview.totalScore,
            isPassed: interview.isPassed,
            aiReport: interview.aiReport
          };
        }
      }

      return {
        _id: c._id,
        name: c.name,
        email: c.email,
        jobId: c.jobId?._id,
        jobTitle: c.jobId?.title || 'Unknown Job',
        jobDescription: c.jobId?.description || '',
        jobSkills: c.jobId?.skillsRequired || [],
        jobDifficulty: c.jobId?.difficulty || 'Intermediate',
        benchmarkScore: c.jobId?.benchmarkScore || 70,
        resumeScore: c.resumeScore,
        status: c.status,
        appliedAt: c.appliedAt,
        interviewResult,
        isEligibleForInterview: c.status === 'Qualified' && c.resumeScore >= (c.jobId?.benchmarkScore || 70)
      };
    }));
    
    res.json(applications);
  } catch (err) {
    console.error('Error fetching applications:', err);
    res.status(500).json({ error: 'Failed to fetch applications' });
  }
});

// --- Generate Interview Questions ---
app.post('/api/generate-interview-questions', async (req, res) => {
  try {
    const { candidateId } = req.body;
    
    const candidate = await Candidate.findById(candidateId).populate('jobId');
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
    if (candidate.status !== 'Qualified' && candidate.status !== 'Interviewing') {
      return res.status(403).json({ error: 'Candidate is not eligible for interview' });
    }
    
    const job = candidate.jobId;
    
    try {
      // Hit AI engine to generate tailored questions
      const aiRes = await axios.post(`${process.env.AI_ENGINE_URL || 'http://localhost:8000'}/generate-questions`, {
        resumeText: candidate.resumeText || "",
        jobSkills: job.skillsRequired || [],
        jobTitle: job.title || "",
        jobDescription: job.description || "",
        count: job.interviewQuestionsCount || 5,
        difficulty: job.difficulty || "Intermediate"
      }, { timeout: 10000 });

      // INITIALIZE the session in AI engine with the generated questions and resume
      await axios.post(`${process.env.AI_ENGINE_URL || 'http://localhost:8000'}/initialize`, {
        sessionId: candidate._id,
        resumeText: candidate.resumeText || "",
        questions: aiRes.data.questions,
        jobTitle: job.title || "",
        jobSkills: job.skillsRequired || []
      });
      
      // Update candidate status
      candidate.status = 'Interviewing';
      await candidate.save();
      
      res.json({ 
        questions: aiRes.data.questions,
        candidateId: candidate._id,
        jobTitle: job.title
      });
    } catch (aiErr) {
      console.error('AI question generation failed:', aiErr.message);
      // Fallback: generate basic questions
      const fallbackQuestions = [
        { id: 'fb1', text: `Tell me about your experience relevant to the ${job.title} position.`, difficulty: 1, category: 'behavioral' },
        { id: 'fb2', text: `What technical skills do you bring that align with ${(job.skillsRequired || []).join(', ')}?`, difficulty: 2, category: 'technical' },
        { id: 'fb3', text: 'Describe a challenging project you worked on and how you overcame obstacles.', difficulty: 2, category: 'behavioral' },
        { id: 'fb4', text: 'How do you stay current with industry trends and technologies?', difficulty: 1, category: 'behavioral' },
        { id: 'fb5', text: 'Where do you see yourself contributing most in this role?', difficulty: 1, category: 'behavioral' },
      ];
      
      candidate.status = 'Interviewing';
      await candidate.save();
      
      res.json({ questions: fallbackQuestions.slice(0, job.interviewQuestionsCount || 5), candidateId: candidate._id, jobTitle: job.title });
    }
  } catch (err) {
    console.error('Question generation error:', err);
    res.status(500).json({ error: 'Failed to generate questions' });
  }
});

// Socket.io for Real-time Interview
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('join-session', (sessionId) => {
    socket.join(sessionId);
    console.log(`User joined session: ${sessionId}`);
  });

  socket.on('submit-answer', async (data) => {
    const { sessionId, answer, questionId, timestamp } = data;
    
    // Add to BullMQ for processing
    await interviewQueue.add('evaluate-answer', {
      sessionId,
      answer,
      questionId,
      timestamp,
      socketId: socket.id
    }, {
      removeOnComplete: true,
      attempts: 3
    });

    console.log(`Answer submitted for session ${sessionId}`);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected');
  });
});

// Worker to process analysis asynchronously
const worker = new Worker('interview', async (job) => {
  if (job.name === 'evaluate-answer') {
    const { sessionId, answer, questionId, socketId } = job.data;
    
    try {
      // 1. Call Python AI Engine for scoring and next question
      const response = await axios.post(`${process.env.AI_ENGINE_URL || 'http://localhost:8000'}/evaluate`, {
        sessionId,
        answer,
        questionId
      });

      const { score, nextQuestion, behavioral_analysis } = response.data;

      // 2. Persist to MongoDB
      let interview = await Interview.findOne({ candidateId: sessionId });
      if (!interview) {
        const candidate = await Candidate.findById(sessionId);
        interview = new Interview({
          candidateId: sessionId,
          jobId: candidate?.jobId,
          questions: [],
          totalScore: 0,
          averageConfidence: 0
        });
      }

      if (questionId !== 'init') {
        interview.questions.push({
          questionText: "Dynamic Question", 
          answerText: answer,
          score: score,
          behavioralScore: behavioral_analysis?.confidence_score || 0.5,
          behavioralLabel: behavioral_analysis?.label || 'Neutral',
          timestamp: new Date()
        });
        
        // Update Running Total and Confidence Average
        const total = interview.questions.reduce((acc, q) => acc + q.score, 0);
        const totalConf = interview.questions.reduce((acc, q) => acc + (q.behavioralScore || 0), 0);
        
        interview.totalScore = Math.round(total / interview.questions.length);
        interview.averageConfidence = Math.round((totalConf / interview.questions.length) * 100);
      }

      if (nextQuestion.id === 'end') {
        const jobDoc = await Job.findById(interview.jobId);
        interview.isPassed = interview.totalScore >= (jobDoc?.benchmarkScore || 70);
        interview.completedAt = new Date();
        interview.aiReport = `AI Evaluation: Candidate demonstrated ${interview.totalScore}% technical proficiency with ${interview.averageConfidence}% average confidence. ${interview.isPassed ? 'Strongly Recommended.' : 'Further review needed.'}`;
        
        // Update Candidate Status
        const candidateDoc = await Candidate.findById(sessionId);
        if (candidateDoc) {
          candidateDoc.status = 'Completed';
          await candidateDoc.save();
        }
      }

      await interview.save();

      // 3. Emit result back to user via Socket.io
      io.to(socketId).emit('next-step', {
        score,
        nextQuestion,
        prevQuestionId: questionId,
        behavioral: behavioral_analysis
      });

      console.log(`Processed session ${sessionId}: score ${score}`);
    } catch (error) {
      console.error('Error calling AI engine:', error.message);
      io.to(socketId).emit('error', 'Failed to process answer');
    }
  }
}, { connection: redisConnection });

app.get('/api/hr/stats', auth, async (req, res) => {
  try {
    const [totalCandidates, jobsCount, interviewsCount, resScoreResult, intScoreResult] = await Promise.all([
      Candidate.countDocuments(),
      Job.countDocuments(),
      Interview.countDocuments(),
      Candidate.aggregate([{ $group: { _id: null, avg: { $avg: "$resumeScore" } } }]),
      Interview.aggregate([
        { 
          $project: { 
            totalScore: { 
              $cond: { 
                if: { $gt: ["$totalScore", 100] }, 
                then: { $divide: ["$totalScore", 100] }, 
                else: "$totalScore" 
              } 
            } 
          } 
        },
        { $group: { _id: null, avg: { $avg: "$totalScore" } } }
      ])
    ]);

    const avgResumeScore = resScoreResult.length > 0 ? Math.round(resScoreResult[0].avg) : 0;
    const avgInterviewScore = intScoreResult.length > 0 ? Math.round(intScoreResult[0].avg) : 0;
    
    // Ensure 7-day velocity has no gaps
    const velocity = new Array(7).fill(0);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0,0,0,0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    
    const candidates = await Candidate.find({ appliedAt: { $gte: sevenDaysAgo } });
    candidates.forEach(c => {
      const diff = Math.floor((c.appliedAt - sevenDaysAgo) / (1000 * 60 * 60 * 24));
      if (diff >= 0 && diff < 7) velocity[diff]++;
    });

    const jobs = await Job.find({}, 'title');
    const distribution = {
      Engineering: jobs.filter(j => /eng|dev|stack|backend|frontend/i.test(j.title)).length,
      Design: jobs.filter(j => /design|ui|ux/i.test(j.title)).length,
      Product: jobs.filter(j => /product|pm|manager/i.test(j.title)).length
    };
    
    res.json({
      totalCandidates,
      jobsCount,
      interviewsCount,
      avgResumeScore,
      avgInterviewScore,
      velocity,
      distribution,
      growth: {
        candidates: `+${totalCandidates}`,
        jobs: `+${jobsCount}`,
        resume: `+${avgResumeScore}%`,
        interviews: `+${interviewsCount}`
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/hr/notifications', auth, async (req, res) => {
  try {
    // Return last 5 candidates as notifications
    const candidates = await Candidate.find().sort({ appliedAt: -1 }).limit(5).populate('jobId');
    const notifications = candidates.map(c => ({
      id: c._id,
      title: 'New Applicant',
      desc: `${c.name} applied for ${c.jobId?.title || 'a role'}`,
      time: 'Just now',
      type: 'user'
    }));
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/hr/interviews', auth, async (req, res) => {
  try {
    const interviews = await Interview.find()
      .populate('candidateId')
      .populate('jobId')
      .sort({ completedAt: -1 });
    res.json(interviews);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update Job (Benchmark, etc.)
app.put('/api/hr/jobs/:id', auth, async (req, res) => {
  try {
    const job = await Job.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Delete Job
app.delete('/api/hr/jobs/:id', auth, async (req, res) => {
  try {
    const job = await Job.findByIdAndDelete(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json({ message: 'Job deleted successfully' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Delete Application/Interview
app.delete('/api/hr/interviews/:id', auth, async (req, res) => {
  try {
    const interview = await Interview.findByIdAndDelete(req.params.id);
    if (!interview) return res.status(404).json({ error: 'Application not found' });
    res.json({ message: 'Application deleted successfully' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Start Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
