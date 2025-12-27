require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const multer = require('multer');

// --- CONFIGURATIONS ---
const app = express();
app.use(cors());
app.use(express.json());

// Configure Multer (Simple file upload handler)
const upload = multer({ storage: multer.memoryStorage() });

// Import Models
const User = require('./models/User');
const Opportunity = require('./models/Opportunity');

// --- CONNECT TO MONGODB ---
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("✅ MongoDB Connected"))
    .catch(err => console.error("❌ MongoDB Error:", err));

// --- API ROUTES ---

// 1. SIGNUP
app.post('/api/signup', async (req, res) => {
    try {
        const { email, password } = req.body;
        const existingUser = await User.findOne({ email });
        if (existingUser) return res.status(400).json({ message: "User already exists!" });
        const newUser = new User({ email, password });
        await newUser.save();
        res.json({ success: true, message: "Signup successful!" });
    } catch (err) {
        res.status(500).json({ success: false, message: "Server Error" });
    }
});

// 2. LOGIN
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email, password });
        if (user) {
            res.json({ success: true, user: { email: user.email, id: user._id } });
        } else {
            res.status(401).json({ success: false, message: "Invalid credentials" });
        }
    } catch (err) {
        res.status(500).json({ success: false, message: "Server Error" });
    }
});

// 3. SEED DATA
app.post('/api/seed', async (req, res) => {
    const sampleData = [
        { title: "Frontend Intern", type: "Internship", company: "TechCorp", domain: "Web Development", skills: ["react", "js"], eligibleYears: [3, 4], deadline: "2025-11-20" },
        { title: "AI Hackathon", type: "Hackathon", company: "OpenAI", domain: "Artificial Intelligence", skills: ["python", "ml"], eligibleYears: [1, 2, 3, 4], deadline: "2025-12-01" },
        { title: "Cybersecurity Grant", type: "Scholarship", company: "SecureNet", domain: "Cybersecurity", skills: ["linux", "network"], eligibleYears: [2, 3], deadline: "2025-10-30" }
    ];
    await Opportunity.deleteMany({});
    await Opportunity.insertMany(sampleData);
    res.json({ message: "Database seeded with opportunities!" });
});

// 4. SIMPLE RESUME UPLOAD (No Extraction, No Crashes) ✅
app.post('/api/upload-resume', upload.single('resume'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
    }
    // We just accept the file and return success immediately
    res.json({ success: true, message: "Resume uploaded successfully" });
});

// 5. RECOMMENDATION ENGINE
app.post('/api/recommend', async (req, res) => {
    try {
        const student = req.body;
        const allOpportunities = await Opportunity.find();

        const results = allOpportunities.map(opp => {
            let score = 0;
            let reasons = [];
            if (!opp.eligibleYears.includes(parseInt(student.year))) return { ...opp.toObject(), score: 0 };
            if (student.domain.toLowerCase() === opp.domain.toLowerCase()) {
                score += 20;
                reasons.push("Matches domain preference");
            }
            const studentSkills = student.skills.map(s => s.toLowerCase().trim());
            const oppSkills = opp.skills.map(s => s.toLowerCase().trim());
            const matched = oppSkills.filter(s => studentSkills.includes(s));
            if (matched.length > 0) {
                score += (matched.length * 10);
                reasons.push(`Matches skills: ${matched.join(', ')}`);
            }
            return { ...opp.toObject(), score, matchingReasons: reasons };
        });

        const recommended = results.filter(item => item.score > 0).sort((a, b) => b.score - a.score);
        res.json(recommended);
    } catch (err) {
        res.status(500).json({ message: "Error fetching data" });
    }
});

// 6. POST OPPORTUNITY
app.post('/api/opportunities', async (req, res) => {
    try {
        const newOpp = new Opportunity(req.body);
        await newOpp.save();
        res.json({ success: true, message: "Opportunity Posted!" });
    } catch (err) {
        res.status(500).json({ success: false, message: "Error posting opportunity" });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));