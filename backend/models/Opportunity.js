const mongoose = require('mongoose');

const OpportunitySchema = new mongoose.Schema({
  title: String,
  type: String,
  company: String,
  domain: String,
  skills: [String],
  eligibleYears: [Number],
  deadline: String
});

module.exports = mongoose.model('Opportunity', OpportunitySchema);