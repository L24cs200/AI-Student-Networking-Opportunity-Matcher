const postSchema = new mongoose.Schema({
    user: String,
    title: String,   // Added to match the bold title in your image
    content: String,
    timestamp: { type: Date, default: Date.now },
    likes: { type: Number, default: 0 }
});