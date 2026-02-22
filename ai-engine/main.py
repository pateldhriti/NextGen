import os
import json
import redis
import time
import re
import collections
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional
import numpy as np
from sentence_transformers import SentenceTransformer, util
import torch

app = FastAPI()

# Load a lightweight, high-accuracy local transformer model
# This runs locally and does NOT use external LLM APIs like Gemini/ChatGPT
print("Loading Local NLP Model (all-MiniLM-L6-v2)...")
model = SentenceTransformer('all-MiniLM-L6-v2')

# Redis Configuration
r = redis.Redis(host=os.getenv('REDIS_HOST', 'localhost'), port=int(os.getenv('REDIS_PORT', 6379)), db=0)

# Expanded Role-Aware Question Pool
QUESTION_POOL = {
    "technical": {
        "t1": {"text": "Explain the difference between a process and a thread.", "difficulty": 1, "ref": "Processes have private memory; threads share process memory."},
        "t2": {"text": "How does garbage collection work in high-level languages?", "difficulty": 2, "ref": "Automatic memory reclamation of unreachable objects."},
        "t3": {"text": "Describe the CAP theorem and its implications.", "difficulty": 3, "ref": "Consistency, Availability, Partition tolerance tradeoff."},
        "t4": {"text": "What is the difference between SQL and NoSQL?", "difficulty": 1, "ref": "Relational/Structured vs Non-relational/Flexible schemas."},
    },
    "administrative": {
        "a1": {"text": "How do you ensure 100% accuracy when performing repetitive data entry tasks?", "difficulty": 1, "ref": "Double-checking, verification tools, and focus."},
        "a2": {"text": "Describe your experience with managing sensitive or confidential information.", "difficulty": 2, "ref": "Data privacy, secure handling, and compliance."},
        "a3": {"text": "How do you handle a situation where you find a significant error in a previously submitted report?", "difficulty": 1, "ref": "Internal reporting, correction, and prevention."},
        "a4": {"text": "What techniques do you use to organize large amounts of information efficiently?", "difficulty": 2, "ref": "Spreadsheets, databases, and logical folder structures."},
        "a5": {"text": "Explain your proficiency with office tools like Excel, Google Sheets, or CRM systems.", "difficulty": 1, "ref": "Software proficiency, formulas, and data management."},
        "a6": {"text": "How do you prioritize multiple administrative tasks with competing deadlines?", "difficulty": 2, "ref": "Time management and organization skills."},
    },
    "behavioral": {
        "b1": {"text": "Tell me about a time you faced a conflict in a team.", "difficulty": 1, "ref": "Conflict resolution, active listening, and compromise."},
        "b2": {"text": "Describe a project where you had to meet a very tight deadline.", "difficulty": 2, "ref": "Time management, prioritization, and focus."},
        "b3": {"text": "How do you handle receiving critical feedback about your work?", "difficulty": 1, "ref": "Growth mindset, professional reception, and improvement."},
    }
}

# Mapping for legacy support in select_next_question_advanced
QUESTION_DATA = {**QUESTION_POOL["technical"], **QUESTION_POOL["administrative"], **QUESTION_POOL["behavioral"]}

class CandidateState(BaseModel):
    session_id: str
    scores: dict = {}
    behavioral_scores: List[float] = [] 
    questions_asked: List[str] = []
    resume_context: str = ""
    assigned_questions: List[dict] = [] 
    # MAB Model Parameters: [DeepDive, Breadth, Behavioral, LevelUp]
    arm_rewards: List[float] = [0.5, 0.5, 0.5, 0.5]
    arm_counts: List[int] = [1, 1, 1, 1]
    last_keywords: List[str] = []
    job_context: dict = {}

# --- DYNAMIC QUESTION GENERATOR ---
def generate_followup_question(prev_answer: str, prev_question_id: str, context: dict):
    """
    Generates a follow-up question based on keywords in the previous answer.
    """
    tech_keywords = ['react', 'node', 'python', 'aws', 'docker', 'sql', 'excel', 'crm', 'sap', 'scaling', 'security', 'database']
    found = [k for k in tech_keywords if k in prev_answer.lower()]
    
    if not found:
        return None
        
    keyword = found[0]
    templates = [
        f"You mentioned {keyword}. Can you explain a specific challenge you faced while implementing it?",
        f"Regarding your experience with {keyword}, how do you handle performance optimization or scalability in that context?",
        f"If you had to teach {keyword} to a junior colleague, what top 3 core concepts would you emphasize first?",
        f"In your previous role with {keyword}, how did you ensure data integrity or security?"
    ]
    return {
        "id": f"dyn_{int(time.time())}",
        "text": np.random.choice(templates),
        "ref": f"Deep dive into {keyword} based on candidate response."
    }

# --- MULTI-ARMED BANDIT LOGIC ---
def select_arm_thompson_sampling(state):
    """
    Selects an interview strategy (Arm) using a simplified Thompson Sampling.
    """
    # Simple strategy: Choose arm with highest (Reward / Count) + Random Exploration
    calculated_rewards = [
        (r/c) + (0.3 * (1.0 / np.sqrt(c))) 
        for r, c in zip(state["arm_rewards"], state["arm_counts"])
    ]
    return np.argmax(calculated_rewards)

# --- BEHAVIORAL ANALYSIS MODULE ---
def analyze_behavior(text: str):
    """
    Analyzes text for signs of nervousness, confidence, and linguistic complexity.
    Returns a score from 0.0 (Extremely Nervous) to 1.0 (Very Confident).
    """
    if not text:
        return 0.5
    
    text_lower = text.lower()
    
    # 1. Filler Word Detection (Speech Disfluencies)
    # Common words used when nervous or stalling
    fillers = ['um', 'uh', 'ah', 'er', 'actually', 'basically', 'sort of', 'kind of', 'like', 'just', 'i mean']
    filler_count = sum(1 for word in fillers if f" {word} " in f" {text_lower} ")
    
    # 2. Hesitation Indicators
    hesitations = ['unknown', 'i dont know', 'not sure', 'maybe', 'perhaps', 'honestly']
    hesitation_count = sum(1 for word in hesitations if word in text_lower)
    
    # 3. Confidence Indicators
    confident_words = ['definitely', 'certainly', 'robust', 'optimized', 'scalable', 'efficient', 'implemented', 'designed']
    confidence_count = sum(1 for word in confident_words if word in text_lower)
    
    # 4. Sentence Structure / Length
    # Very short or fragmented answers might indicate high nervousness
    words = text_lower.split()
    length_penalty = 1.0
    if len(words) < 5:
        length_penalty = 0.3
    elif len(words) < 15:
        length_penalty = 0.6
        
    # Calculate Behavioral Score
    # Base is 0.7
    score = 0.7 - (filler_count * 0.1) - (hesitation_count * 0.15) + (confidence_count * 0.05)
    score = score * length_penalty
    
    final_score = max(0.1, min(1.0, score))
    
    behavior_label = "Confident"
    if final_score < 0.4: behavior_label = "Very Nervous"
    elif final_score < 0.6: behavior_label = "Slightly Hesitant"
    
    return final_score, behavior_label

# --- RESUME ANALYSIS MODULE ---
def extract_specific_resume_details(resume_text: str):
    """
    Performs deep extraction of specific skills, roles, and project names from resume.
    """
    details = {
        "projects": [],
        "tech_stack": [],
        "roles": []
    }
    
    if not resume_text:
        return details
        
    # 1. Extract Project names (more lenient)
    # Look for bullet points or lines starting with dynamic keywords
    project_matches = re.findall(r'(?:Project|Experience|Developed|Built):\s*([A-Z][\w\s]{2,40})', resume_text, re.IGNORECASE)
    details["projects"].extend(list(set(project_matches))[:5])
    
    # 2. Extract Tech/Skills
    # Common tools/tech to look for specifically (Technical + Admin)
    common_tech = [
        'React', 'Node.js', 'Python', 'AWS', 'Docker', 'Kubernetes', 'SQL', 'NoSQL', 
        'Excel', 'Spreadsheets', 'CRM', 'Salesforce', 'SAP', 'QuickBooks', 'Data Entry',
        'Word', 'PowerPoint', 'Google Sheets'
    ]
    found_tech = [tech for tech in common_tech if tech.lower() in resume_text.lower()]
    details["tech_stack"].extend(found_tech[:10])
        
    # 3. Extract Roles/Titles
    role_pattern = r'(?:Senior|Junior|Lead|Principal|Associate|Staff)?\s*(?:Software|Data|Frontend|Backend|Full\s*stack|Cloud|System|AI|ML|Data\s*Entry|Administrative|Office|Billing)\s*(?:Engineer|Developer|Analyst|Architect|Specialist|Manager|Clerk|Assistant|Representative)'
    role_matches = re.findall(role_pattern, resume_text, re.IGNORECASE)
    details["roles"].extend(list(set(role_matches))[:3])
    
    return details

def generate_dynamic_template_question(job_title, skills, resume_details, index):
    """Generates a highly dynamic question based on a mix of job and resume context."""
    if index == 0 and resume_details["projects"]:
        proj = resume_details["projects"][0]
        return {
            "id": f"dyn_root_proj",
            "text": f"Looking at your experience with '{proj}', what was the most complex problem you solved, and how did it impact the final outcome?",
            "difficulty": 2
        }
    
    if index == 1 and resume_details["tech_stack"]:
        tech = resume_details["tech_stack"][0]
        return {
            "id": f"dyn_root_tech",
            "text": f"You've highlighted {tech} in your background. In your opinion, what is one major limitation of {tech} that you've had to work around?",
            "difficulty": 3
        }
        
    keyword = skills[index % len(skills)] if skills else "professional growth"
    role = job_title.capitalize()
    
    templates = [
        f"As a prospective {role}, how would you approach a situation where {keyword} requirements are constantly changing?",
        f"Can you walk me through a workflow you've designed that heavily utilized your skills in {keyword}?",
        f"If you were leading a team for this {role} position, how would you evaluate the success of a {keyword} implementation?",
        f"Describe a time you had to explain a complex {keyword} concept to someone without a background in this field."
    ]
    
    return {
        "id": f"dyn_gen_{int(time.time())}_{index}",
        "text": np.random.choice(templates),
        "difficulty": 2
    }

# --- MAIN ENDPOINTS ---

@app.post("/initialize")
async def initialize_session(data: dict):
    session_id = str(data.get("sessionId"))
    resume_text = data.get("resumeText", "")
    questions = data.get("questions", [])
    job_context = {
        "title": data.get("jobTitle", ""),
        "skills": data.get("jobSkills", [])
    }
    
    state = {
        "session_id": session_id,
        "scores": {},
        "behavioral_scores": [],
        "questions_asked": [],
        "resume_context": resume_text,
        "assigned_questions": questions,
        "arm_rewards": [0.5, 0.5, 0.5, 0.5],
        "arm_counts": [1, 1, 1, 1],
        "last_keywords": [],
        "job_context": job_context
    }
    r.set(f"candidate_state:{session_id}", json.dumps(state))
    print(f"Session {session_id} initialized with dynamic MAB routing.")
    return {"status": "initialized"}

@app.post("/evaluate")
async def evaluate_answer(data: dict):
    session_id = str(data.get("sessionId"))
    answer = data.get("answer", "")
    question_id = data.get("questionId", "init")
    
    # 1. Fetch State
    state_raw = r.get(f"candidate_state:{session_id}")
    if not state_raw:
        # Emergency initialization if state is lost
        state = {"session_id": session_id, "scores": {}, "behavioral_scores": [], "questions_asked": [], "assigned_questions": []}
    else:
        state = json.loads(state_raw)
    
    # 2. Score Technical Answer
    if question_id == 'init':
        score = 0.5 # Neutral start
    else:
        # Better fallback scoring for dynamic questions
        if str(question_id).startswith('res_'):
            # Check for technical density in dynamic answers
            tech_keywords = ['implemented', 'optimized', 'scaled', 'architected', 'managed', 'developed', 'integrated', 'designed']
            found_tech = sum(1 for word in tech_keywords if word in answer.lower())
            
            words = answer.split()
            base_score = 0.4
            if len(words) > 40: base_score += 0.3
            if len(words) > 15: base_score += 0.2
            
            # Bonus for technical richness
            score = min(0.95, base_score + (found_tech * 0.05))
        else:
            score = score_answer_locally(answer, question_id)
            
        state["scores"][question_id] = score
        if question_id not in state["questions_asked"]:
            state["questions_asked"].append(question_id)
    
    # 3. Analyze Behavior
    behavior_score, label = analyze_behavior(answer)
    state["behavioral_scores"].append(behavior_score)
    
    # 4. Adaptive Question Selection (MAB style)
    arm = select_arm_thompson_sampling(state)
    state["arm_counts"][arm] += 1
    
    # --- EARLY TERMINATION CHECK ---
    # If we have asked at least 3 questions and variance is low, we can finish early
    asked_count = len(state["questions_asked"])
    if asked_count >= 3:
        avg_score = sum(state["scores"].values()) / asked_count
        # If candidate is failing miserably or passing with flying colors, we stop early to save time
        if (avg_score > 0.9 and asked_count >= 3) or (avg_score < 0.3 and asked_count >= 3):
             return {
                "score": round(score * 100),
                "nextQuestion": {"id": "end", "text": "Interview complete. We have gathered sufficient evidence of your capabilities."},
                "behavioral_analysis": {"confidence_score": round(behavior_score, 2), "label": label}
            }

    next_q = None
    
    # Arm 0: Deep Dive (Follow-up)
    if arm == 0 and asked_count > 0:
        next_q = generate_followup_question(answer, question_id, state.get("job_context", {}))
        if next_q:
            state["arm_rewards"][0] += score
    
    # If no follow-up generated or different arm chosen, use previous selection logic
    if not next_q:
        next_q = select_next_question_advanced(state)
        # Dynamic reward updates
        state["arm_rewards"][arm] += score

    # 5. Save State
    r.set(f"candidate_state:{session_id}", json.dumps(state))
    
    return {
        "score": round(score * 100),
        "nextQuestion": next_q,
        "behavioral_analysis": {
            "confidence_score": round(behavior_score, 2),
            "label": label
        }
    }

@app.post("/score-resume")
async def score_resume(data: dict):
    resume_text = data.get("resumeText", "")
    job_skills = data.get("jobSkills", [])
    job_description = data.get("jobDescription", "")
    
    if not resume_text or len(resume_text.strip()) < 10:
        return {"score": 0, "details": "No resume text provided"}
    
    resume_lower = resume_text.lower()
    
    # Strategy 1: Skill keyword matching
    skill_matches = 0
    matched_skills = []
    for skill in job_skills:
        skill_lower = skill.lower().strip()
        if skill_lower and skill_lower in resume_lower:
            skill_matches += 1
            matched_skills.append(skill)
    
    skill_score = (skill_matches / max(len(job_skills), 1)) * 100
    
    # Strategy 2: Semantic similarity
    embeddings = model.encode([resume_text[:2000], job_description or " ".join(job_skills)], convert_to_tensor=True)
    cosine = util.cos_sim(embeddings[0], embeddings[1])
    semantic_score = float(cosine[0][0]) * 100
    
    final_score = (skill_score * 0.5) + (semantic_score * 0.5)
    return {"score": round(final_score, 2), "matchedSkills": matched_skills}

@app.post("/generate-questions")
async def generate_questions(data: dict):
    resume_text = data.get("resumeText", "")
    job_skills = data.get("jobSkills", [])
    job_title = str(data.get("jobTitle", "")).lower()
    count = data.get("count", 5)
    
    # 1. Determine Role Category
    role_cat = "technical"
    admin_keywords = ["entry", "admin", "clerk", "hr", "support", "office", "manager", "representative", "assistant", "billing", "receptionist"]
    if any(k in job_title for k in admin_keywords):
        role_cat = "administrative"
    
    # 2. Deep Analyze Resume
    details = extract_specific_resume_details(resume_text)
    questions = []
    
    # --- DYNAMIC OVERHAUL ---
    # We now generate ALL initial questions dynamically based on resume and job context
    for i in range(count):
        q = generate_dynamic_template_question(job_title, job_skills, details, i)
        questions.append(q)
        
    return {"questions": questions}

def score_answer_locally(user_answer: str, question_id: str):
    if not user_answer or len(user_answer) < 5: return 0.2
    
    # If it's a dynamic question, score based on complexity and depth
    if str(question_id).startswith('res_'):
        words = user_answer.split()
        if len(words) > 50: return 0.9
        if len(words) > 20: return 0.7
        return 0.4
        
    if question_id not in QUESTION_DATA:
        return 0.5
    
    ref = QUESTION_DATA[question_id]["ref"]
    embeddings = model.encode([user_answer, ref], convert_to_tensor=True)
    cosine = util.cos_sim(embeddings[0], embeddings[1])
    return round(float(cosine[0][0]), 2)

def select_next_question_advanced(state):
    asked = state.get("questions_asked", [])
    scores = state.get("scores", {}).values()
    behavior_scores = state.get("behavioral_scores", [])
    assigned = state.get("assigned_questions", [])
    
    # 1. Calculate Performance
    avg_score = sum(scores) / len(scores) if scores else 0.5
    confidence = behavior_scores[-1] if behavior_scores else 0.7
    composite_performance = (avg_score * 0.7) + (confidence * 0.3)
    
    target_difficulty = 1
    if composite_performance > 0.8: target_difficulty = 3
    elif composite_performance > 0.6: target_difficulty = 2

    # 2. SELECT FROM DYNAMIC POOL FIRST
    # If we have tailored questions for this candidate, use them!
    dynamic_pool = [q for q in assigned if q["id"] not in asked]
    
    if dynamic_pool:
        # Try to find one that matches target difficulty
        matches = [q for q in dynamic_pool if q.get("difficulty", 2) == target_difficulty]
        selected_q = matches[0] if matches else dynamic_pool[0]
        
        return {
            "id": selected_q["id"],
            "text": selected_q["text"]
        }

    # 3. Fallback to Static Pool if Dynamic is exhausted
    pool_qs = [(qid, q) for qid, q in QUESTION_DATA.items() if qid not in asked]
    match = [qid for qid, q in pool_qs if q["difficulty"] == target_difficulty]
    
    if not match and not pool_qs:
        return {"id": "end", "text": "Interview complete. We have gathered all necessary information based on your profile and responses."}
        
    selected_id = match[0] if match else (pool_qs[0][0] if pool_qs else "end")
    
    if selected_id == "end":
        return {"id": "end", "text": "Interview complete."}
        
    return {
        "id": selected_id,
        "text": QUESTION_DATA[selected_id]["text"]
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
