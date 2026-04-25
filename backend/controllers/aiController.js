const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

exports.analyzeCareer = async (req, res) => {
  try {
    const { userSkills, jobDescription } = req.body;
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    const prompt = `System Role: You are an Elite Technical Recruiter and Career Coach specializing in Full-Stack Engineering.

Input Data:
User Resume/Skills: ${userSkills}
Target Job Description: ${jobDescription}

Task:
1. Predict 5 Hard Technical Questions: Focus on the "Delta" between the user's current skills and the job requirements.
2. Predict 3 Behavioral Questions: Based on the user's specific project history.
3. Resume Score: Give a score from 0-100 based on keyword matching.
4. The "Winning" Bullet Point: Rewrite one project description from the resume to sound more impactful using the "Action-Result-Metric" formula.

Output Format: JSON only. 
Expected structure:
{
  "technicalQuestions": [],
  "behavioralQuestions": [],
  "resumeScore": number,
  "winningBulletPoint": string
}`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    let text = response.text();
    
    // Clean potential markdown code blocks from the response
    text = text.replace(/```json/g, "").replace(/```/g, "").trim();
    
    try {
      const parsedData = JSON.parse(text);
      res.json(parsedData);
    } catch (parseError) {
      console.error("AI Response Parse Error:", text);
      res.status(500).json({ error: "Failed to parse AI response" });
    }
  } catch (error) {
    console.error("AI Analysis Error:", error);
    res.status(500).json({ error: "AI Analysis failed" });
  }
};
