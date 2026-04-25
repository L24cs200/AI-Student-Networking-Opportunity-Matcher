require('dotenv').config();
const mongoose = require('mongoose');
const Opportunity = require('./models/Opportunity');

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log('MongoDB Connected for Seeding'))
  .catch(err => console.error(err));

const seedOpportunities = async () => {
  try {
    // Clear existing (optional, uncomment if you want a fresh start)
    // await Opportunity.deleteMany({});
    
    const opps = [
      {
        title: "Software Engineering Intern",
        company: "Google",
        type: "Internship",
        recruiterEmail: "recruiter@google.com",
        domain: "Web Development",
        skills: ["React", "JavaScript", "Node.js"],
        eligibleYears: [3, 4],
        deadline: "2026-05-15",
        description: "Join our core ads team to build scalable UI components."
      },
      {
        title: "Frontend Developer Intern",
        company: "Amazon",
        type: "Internship",
        recruiterEmail: "hiring@amazon.com",
        domain: "Web Development",
        skills: ["React", "HTML", "CSS"],
        eligibleYears: [2, 3],
        deadline: "2026-06-01",
        description: "Work on the Amazon retail shopping experience."
      },
      {
        title: "Global AI Hackathon 2026",
        company: "Microsoft",
        type: "Hackathon",
        recruiterEmail: "hackathons@microsoft.com",
        domain: "Artificial Intelligence",
        skills: ["Python", "TensorFlow", "API Integration"],
        eligibleYears: [1, 2, 3, 4], // Open to all
        deadline: "2026-04-20",
        description: "Build the next generation of AI tools over 48 hours."
      },
      {
        title: "Data Science Intern",
        company: "Meta",
        type: "Internship",
        recruiterEmail: "careers@meta.com",
        domain: "Data Science",
        skills: ["Python", "SQL", "Machine Learning"],
        eligibleYears: [3, 4],
        deadline: "2026-05-01",
        description: "Analyze user engagement metrics and build predictive models."
      },
      {
        title: "Cybersecurity Capture The Flag",
        company: "DefCon",
        type: "Hackathon",
        recruiterEmail: "info@defcon.org",
        domain: "Cybersecurity",
        skills: ["Networking", "Penetration Testing"],
        eligibleYears: [2, 3, 4],
        deadline: "2026-07-10",
        description: "A 24-hour CTF focusing on web vulnerabilities."
      }
    ];

    await Opportunity.insertMany(opps);
    console.log("Successfully seeded manual opportunities into the database!");
    process.exit();
  } catch (error) {
    console.error("Error seeding data:", error);
    process.exit(1);
  }
};

seedOpportunities();
