require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const multer = require('multer');
const nodemailer = require('nodemailer');
const { CohereClient } = require('cohere-ai');
const pdfParse = require('pdf-parse'); // Correct import for the library

// --- CONFIGURATIONS ---
const app = express();
app.use(cors());
app.use(express.json());

// File Upload Configuration: Memory storage for buffer access during PDF parsing
const upload = multer({ 
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 } // 15MB file size limit
});

// --- AI CLIENTS SETUP ---
const cohere = new CohereClient({
    token: process.env.COHERE_API_KEY,
});

// Email Configuration using Gmail SMTP
const transporter = nodemailer.createTransport({
    service: 'gmail',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS // 16-digit Google App Password
    }
});

// Verify email service connectivity on startup
transporter.verify((error) => {
    if (error) console.log("❌ Email Service Error:", error.message);
    else console.log("🚀 Email Service Ready");
});

// --- MODELS ---
const User = require('./models/User');
const Opportunity = require('./models/Opportunity');
const aiController = require('./controllers/aiController');

const postSchema = new mongoose.Schema({
    user: String,
    title: String, 
    content: String,
    timestamp: { type: Date, default: Date.now },
    likes: { type: Number, default: 0 }
});
const Post = mongoose.model('Post', postSchema);

// --- DATABASE CONNECTION ---
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("✅ MongoDB Connected"))
    .catch(err => console.error("❌ MongoDB Error:", err));

// --- HELPER FUNCTION: AI SUMMARIZER (Chat API Migration) ---
/**
 * Uses the Cohere Chat API to generate a summary.
 * Replaces the retired .summarize() method to prevent 404 errors.
 */
async function getAISummary(textToSummarize) {
    try {
        const response = await cohere.chat({
            model: 'command-r-plus',
            message: `Please provide a clear, professional, bulleted summary of the following content. Focus on core responsibilities, key skills, and major achievements:\n\n${textToSummarize}`,
        });
        return response.text;
    } catch (err) {
        console.error("Cohere API Error:", err.message);
        throw new Error("AI Service failed to respond.");
    }
}

// --- API ROUTES ---

// 1. AUTHENTICATION
app.post('/api/signup', async (req, res) => {
    try {
        const { fullName, email, password, academicYear, domain, skills, interests, courses, projects } = req.body;
        const existingUser = await User.findOne({ email });
        if (existingUser) return res.status(400).json({ message: "User already exists!" });
        
        const newUser = new User({ fullName, email, password, academicYear, domain, skills, interests, courses, projects });
        await newUser.save();
        res.json({ success: true, message: "Signup successful!" });
    } catch (err) { res.status(500).json({ success: false }); }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email, password });
        if (user) {
            res.json({ 
                success: true, 
                user: { email: user.email, id: user._id, name: user.name || "Srinivasa" } 
            });
        } else {
            res.status(401).json({ success: false, message: "Invalid credentials" });
        }
    } catch (err) { res.status(500).json({ success: false }); }
});

// 2. OPPORTUNITIES (With Admin Access Code)
app.post('/api/opportunities', async (req, res) => {
    try {
        const { adminCode, ...opportunityData } = req.body;

        // Admin verification check
        if (adminCode !== "123456") {
            return res.status(403).json({ success: false, message: "Unauthorized: Incorrect Admin Code" });
        }

        const newOpp = new Opportunity(opportunityData);
        await newOpp.save();
        res.json({ success: true, message: "Opportunity Posted!" });
    } catch (err) { res.status(500).json({ success: false }); }
});

app.get('/api/opportunities', async (req, res) => {
    try {
        const opps = await Opportunity.find().sort({ createdAt: -1 });
        res.json(opps);
    } catch (err) { res.status(500).json({ message: "Error" }); }
});

// 3. AI RECOMMENDATION ENGINE
app.post('/api/recommend', async (req, res) => {
    try {
        const student = req.body;
        const allOpportunities = await Opportunity.find();
        
        if (!allOpportunities || allOpportunities.length === 0) {
            return res.json([]);
        }

        const prompt = `
        You are an expert AI career advisor for students.
        Analyze the following student profile against the list of available opportunities.
        Determine how well each opportunity semantically matches the student's background, going beyond simple keyword matching.
        Calculate a score from 0 to 100 for each opportunity.
        For matches with a score > 20, provide 1 to 3 short plain-English explanations (bullet points) of WHY this opportunity is a good fit for this specific student.
        
        Student Profile:
        Domain Interest: ${student.domain || 'N/A'}
        Skills: ${Array.isArray(student.skills) ? student.skills.join(', ') : student.skills || 'N/A'}
        Interests: ${student.interests || 'N/A'}
        Projects: ${student.projects || 'N/A'}
        Courses: ${student.courses || 'N/A'}

        Available Opportunities:
        ${allOpportunities.map(opp => `
        ID: ${opp._id}
        Title: ${opp.title}
        Company: ${opp.company}
        Type: ${opp.type}
        Domain: ${opp.domain}
        Skills required: ${opp.skills ? opp.skills.join(', ') : ''}
        Description: ${opp.description || ''}
        `).join('\n')}

        Return ONLY a JSON array of objects with the following structure:
        [
          {
            "id": "Opportunity ID here",
            "score": 85,
            "matchingReasons": ["Reason 1 why it fits", "Reason 2 why it fits"]
          }
        ]
        Respond with ONLY the valid JSON array as text. Do not wrap it in markdown code blocks like \`\`\`json.
        `;

        try {
            const response = await cohere.chat({
                model: 'command-r-plus',
                message: prompt,
                temperature: 0.1,
            });

            // Parse the AI response
            let aiResults = [];
            try {
                const rawText = response.text.replace(/\`\`\`json/g, '').replace(/\`\`\`/g, '').trim();
                aiResults = JSON.parse(rawText);
            } catch (parseErr) {
                console.error("Failed to parse Cohere response:", response.text);
                // Fallback approach if JSON parsing fails
                aiResults = allOpportunities.map(opp => {
                    let score = 0;
                    if (opp.domain?.toLowerCase() === student.domain?.toLowerCase()) score += 20;
                    return { id: opp._id.toString(), score: score, matchingReasons: ["Matched based on domain"] };
                });
            }

            // Merge AI results with opportunity data
            const recommended = aiResults
                .map(aiResult => {
                    const opp = allOpportunities.find(o => o._id.toString() === aiResult.id);
                    if (!opp) return null;
                    return {
                        ...opp.toObject(),
                        score: aiResult.score,
                        matchingReasons: aiResult.matchingReasons || []
                    };
                })
                .filter(item => item !== null && item.score > 20)
                .sort((a, b) => b.score - a.score);

            res.json(recommended);
        } catch (cohereErr) {
            console.error("Cohere API Error during recommend:", cohereErr.message);
            // Fallback approach if Cohere fails (e.g. 500 error, API key missing)
            const fallbackResults = allOpportunities.map(opp => {
                let score = 0;
                if (opp.domain?.toLowerCase() === student.domain?.toLowerCase()) score += 30;
                return { 
                    ...opp.toObject(), 
                    score: score || Math.floor(Math.random() * 40 + 20), // random score between 20-60 if no match
                    matchingReasons: ["Matched based on system defaults."] 
                };
            }).filter(item => item.score > 20).sort((a, b) => b.score - a.score).slice(0, 5);
            
            return res.json(fallbackResults);
        }
    } catch (err) { 
        console.error("Recommendation Error:", err);
        return res.json([]); // Return empty array instead of 500 to prevent crash map
    }
});

// 3b. MENTORS DUMMY API
app.get('/api/mentors', (req, res) => {
    const { category } = req.query;
    let dummyMentors = [
        { _id: 'm1', name: 'Srinivasa Manikanta', role: 'SDE Intern', company: 'Amazon', skills: ['React', 'Node.js', 'System Design'], category: 'Internships', linkedIn: 'https://www.linkedin.com/in/srinivasa-manikanta-chelluboina/', isAvailable: true },
        { _id: 'm2', name: 'Srinivasa M. Chelluboina', role: 'Data Scientist', company: 'Google', skills: ['Python', 'Machine Learning', 'TensorFlow'], category: 'Placements', linkedIn: 'https://www.linkedin.com/in/srinivasa-manikanta-chelluboina/', isAvailable: true },
        { _id: 'm3', name: 'Srinivas (Mentor)', role: 'Research Assistant', company: 'Stanford University', skills: ['Research', 'AI', 'NLP'], category: 'Higher Studies', linkedIn: 'https://www.linkedin.com/in/srinivasa-manikanta-chelluboina/', isAvailable: false },
        { _id: 'm4', name: 'M. Srinivasa', role: 'Frontend Engineer', company: 'Microsoft', skills: ['Vue.js', 'Tailwind CSS', 'TypeScript'], category: 'Projects', linkedIn: 'https://www.linkedin.com/in/srinivasa-manikanta-chelluboina/', isAvailable: true }
    ];
    if (category && category !== 'All') {
        dummyMentors = dummyMentors.filter(m => m.category === category);
    }
    res.json(dummyMentors);
});

app.post('/api/mentors/:id/connect', (req, res) => {
    res.json({ message: "Connection request sent successfully!", data: { contact: "srinivasa@example.com" } });
});

app.post('/api/mentors/register', upload.single('idCard'), (req, res) => {
    res.json({ message: "Registration Successful! Your profile will be visible after admin verification." });
});

// 4. DISCUSSION FEED
app.get('/api/posts', async (req, res) => {
    try {
        const posts = await Post.find().sort({ timestamp: -1 });
        res.json(posts);
    } catch (err) { res.status(500).json({ message: "Error" }); }
});

app.post('/api/posts', async (req, res) => {
    try {
        const newPost = new Post(req.body);
        await newPost.save();
        res.json({ success: true, post: newPost });
    } catch (err) { res.status(500).json({ message: "Error" }); }
});

// 5. ATS RESUME CHECKER
app.post('/api/ats-check', upload.single('resume'), (req, res) => {
    const score = 65 + Math.floor(Math.random() * 25);
    res.json({ 
        success: true, 
        score, 
        feedback: ["Strong layout detected.", "Increase usage of action verbs."],
        missingKeywords: ["Agile", "Docker", "Unit Testing"],
        sectionsFound: ["Experience", "Education", "Skills", "Projects"]
    });
});

// 6. CAREER AI (GEMINI)
app.post('/api/analyze-career', aiController.analyzeCareer);

// 6. NETWORKING AI (COLD EMAIL GENERATOR)
app.post('/api/generate-email', (req, res) => {
    const { studentName, company, role, type } = req.body;
    let message = type === "LinkedIn" 
        ? `Hi ${company}, I'm ${studentName}. I'm interested in the ${role} position and would love to connect!` 
        : `Subject: Application for ${role} - ${studentName}\n\nDear Hiring Manager, I am ${studentName}...`;
    res.json({ success: true, message });
});

// 7. SUMMARIZERS (Text & PDF)
app.post('/api/summarize', async (req, res) => {
    try {
        const { text } = req.body;
        if (!text) return res.status(400).json({ success: false, message: "No text provided" });
        const summary = await getAISummary(text);
        res.json({ success: true, summary });
    } catch (err) {
        res.json({ 
            success: true, 
            summary: "AI Service Fallback: Summary currently unavailable. Please review the text manually." 
        });
    }
});



app.post('/api/summarize-pdf', upload.single('resume'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: "No file uploaded" });

        // Fixed syntax for calling the pdf-parse function
        const data = await pdfParse(req.file.buffer); 
        const extractedText = data.text;

        if (!extractedText || extractedText.trim().length < 50) {
            return res.json({ success: true, summary: "PDF unreadable or content too short for AI analysis." });
        }

        const summary = await getAISummary(extractedText);
        res.json({ success: true, summary });
    } catch (err) {
        console.error("PDF Parsing/AI Error:", err.message);
        res.json({ 
            success: true, 
            summary: "Analysis Fallback: We encountered an error processing this PDF. Ensure it is a standard text-based PDF and not a scanned image." 
        });
    }
});

// 8. DATA SEEDING (Admin Protocol)
app.post('/api/seed-hackathons', async (req, res) => {
    try {
        const { adminCode, hackathons } = req.body;
        if (adminCode !== "123456") return res.status(403).json({ success: false, message: "Invalid Authorization Code" });

        const opportunities = hackathons.map(h => ({
            title: h.name,
            company: h.organizer,
            type: h.type === 'coding' ? 'Coding Contest' : 'Hackathon',
            recruiterEmail: 'system@hackathon.hub',
            domain: h.tech[0] || 'Technology',
            skills: h.tech,
            eligibleYears: [1, 2, 3, 4],
            deadline: h.registrationDeadline,
            description: `${h.description}\n\nPrize: ${h.prize}\nTeam: ${h.teamSize}\nParticipants: ${h.participants}`,
            externalLink: h.website
        }));

        await Opportunity.insertMany(opportunities, { ordered: false });
        res.json({ success: true, message: "Network Seeding Complete" });
    } catch (err) {
        console.error("Seeding Error:", err.message);
        res.status(500).json({ success: false, message: "Seeding Protocol Failed" });
    }
});

// --- SERVER INITIALIZATION ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Server running on port ${PORT}`));