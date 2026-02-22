# NextGen-HR: Adaptive AI Interview System

NextGen-HR is an advanced interview evaluation platform that uses **Online Sequential Decision Models** (Multi-Armed Bandits) to dynamically adapt the interview process based on candidate performance.

## 🚀 Key Features
- **Adaptive Intelligence**: Question selection evolves in real-time based on your previous answers.
- **Multimodal Evaluation**: Analyzes text responses and (placeholder) speech patterns.
- **Low Latency**: Engineered for < 5s response time using BullMQ and Socket.io.
- **Resume Analysis**: GCP Vision integration for initial context extraction.

## 🛠 Tech Stack
- **Frontend**: React, Framer Motion, Tailwind CSS, Lucide Icons.
- **Backend**: Node.js, Express, BullMQ, Socket.io, MongoDB.
- **AI Engine**: Python, FastAPI, Redis, Scikit-learn.
- **Cloud**: Google Cloud Vision API.

## 🏃 Running the Project

### 1. Prerequisites
- Node.js & npm
- Python 3.9+
- Redis (required for BullMQ & AI State)
- MongoDB

### 2. Startup Sequence
1. **Redis**: Ensure your Redis server is running (`redis-server`).
2. **AI Engine**:
   ```bash
   cd ai-engine
   pip install -r requirements.txt
   python main.py
   ```
3. **Backend**:
   ```bash
   cd server
   npm install
   node index.js
   ```
4. **Frontend**:
   ```bash
   cd client
   npm install
   npm run dev
   ```

## 🧠 Adaptive Logic
The system uses a **Contextual Bandit** framework:
- **Reward**: Semantic relevance and technical depth of the answer.
- **Exploration**: Probing secondary competencies to find hidden strengths.
- **Exploitation**: Deep-diving into primary expertise when high confidence is established.

---
Created by Bhavik, Shiv, Dhritiben, Dhruv, and Romit.
