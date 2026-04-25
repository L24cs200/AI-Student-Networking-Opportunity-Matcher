const mongoose = require('mongoose');

const OpportunitySchema = new mongoose.Schema({
  // Basic Info
  title: { 
    type: String, 
    required: [true, "Job title is required"] 
  },
  company: { 
    type: String, 
    required: [true, "Company name is required"] 
  },
  type: { 
    type: String, 
    enum: ['Internship', 'Hackathon', 'Job', 'Scholarship', 'Research', 'Coding Contest', 'Technical Event'], // Restricts to your specific categories
    required: true 
  },
  
  // --- CRITICAL FOR EMAIL FEATURE ---
  recruiterEmail: { 
    type: String, 
    required: [true, "A contact email is required to receive applications"],
    lowercase: true,
    trim: true
  }, 
  
  // AI Matching Fields
  domain: { 
    type: String, 
    required: [true, "Domain (e.g., Web Development) is required"] 
  },
  skills: [{ 
    type: String 
  }], // Array of strings for better matching logic
  eligibleYears: [{ 
    type: Number 
  }], // Array of numbers (e.g., [3, 4])
  
  // Metadata
  deadline: { 
    type: String 
  },
  description: { 
    type: String 
  },
  externalLink: {
    type: String,
    trim: true
  },
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
});

module.exports = mongoose.model('Opportunity', OpportunitySchema);