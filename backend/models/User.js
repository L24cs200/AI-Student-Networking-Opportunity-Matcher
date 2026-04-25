const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  fullName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  academicYear: { type: String, default: '1st Year' },
  domain: { type: String, default: '' },
  skills: { type: String, default: '' },
  interests: { type: String, default: '' },
  courses: { type: String, default: '' },
  projects: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema);