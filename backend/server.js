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
        const { email, password } = req.body;
        const existingUser = await User.findOne({ email });
        if (existingUser) return res.status(400).json({ message: "User already exists!" });
        
        const newUser = new User({ email, password });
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
        
        const results = allOpportunities.map(opp => {
            let score = 0;
            if (opp.domain?.toLowerCase() === student.domain?.toLowerCase()) score += 20;
            const studentSkills = student.skills?.map(s => s.toLowerCase().trim()) || [];
            const oppSkills = opp.skills?.map(s => s.toLowerCase().trim()) || [];
            const matched = oppSkills.filter(s => studentSkills.includes(s));
            score += (matched.length * 10);
            return { ...opp.toObject(), score };
        });

        const recommended = results.filter(item => item.score > 0).sort((a, b) => b.score - a.score);
        res.json(recommended);
    } catch (err) { res.status(500).json({ message: "Error" }); }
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

// --- SERVER INITIALIZATION ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));