require('dotenv').config();
const amqp = require('amqplib');
const mongoose = require('mongoose');
const { Job, Candidate } = require('./models');
const vision = require('@google-cloud/vision');
const { Storage } = require('@google-cloud/storage');
const axios = require('axios');
const pdf = require('pdf-parse');

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nextgen-hr');

const visionClient = new vision.ImageAnnotatorClient({ keyFilename: './gcp-key.json' });
const storage = new Storage({ keyFilename: './gcp-key.json' });
const bucket = storage.bucket(process.env.GCP_BUCKET_NAME || 'nextgen-hr-assets');

async function processResumes() {
  const conn = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost');
  const channel = await conn.createChannel();
  await channel.assertQueue('resume-scoring');

  console.log('Resume Processor Waiting for messages...');

  channel.consume('resume-scoring', async (msg) => {
    const { candidateId, jobId } = JSON.parse(msg.content.toString());
    console.log(`Processing Resume for Candidate: ${candidateId}`);

    try {
      const candidate = await Candidate.findById(candidateId);
      const job = await Job.findById(jobId);

      // 1. Download from GCP to local buffer
      const [buffer] = await bucket.file(candidate.resumeUrl).download();

      // 2. Text Extraction (Vision with Local PDF Fallback)
      let resumeText = "";
      try {
        const [result] = await visionClient.textDetection(buffer);
        resumeText = result.textAnnotations[0]?.description || "";
        console.log('Vision OCR Successful');
      } catch (visionErr) {
        console.warn('Vision OCR Failed, falling back to local PDF parse:', visionErr.message);
        try {
          const localData = await pdf(buffer);
          resumeText = localData.text;
          console.log('Local PDF Parse Successful');
        } catch (pdfErr) {
          console.error('All extraction methods failed');
        }
      }

      // 3. Score Resume against Job via AI Engine
      const scoreResponse = await axios.post(`${process.env.AI_ENGINE_URL}/score-resume`, {
        resumeText,
        jobSkills: job.skillsRequired,
        jobDescription: job.description
      });

      const { score } = scoreResponse.data;

      // 4. Update Candidate Status
      candidate.resumeText = resumeText;
      candidate.resumeScore = score;
      candidate.status = score >= job.benchmarkScore ? 'Qualified' : 'Rejected';
      await candidate.save();

      console.log(`Candidate ${candidateId} scored ${score}. Status: ${candidate.status}`);
      channel.ack(msg);
    } catch (err) {
      console.error('Error processing resume:', err);
      channel.nack(msg);
    }
  });
}

processResumes();
