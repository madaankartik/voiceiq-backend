const { Groq } = require('groq-sdk');

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';

async function scoreCall(transcript, questions) {
  try {
    const questionsList = questions.map((q, idx) =>
      `${idx + 1}. ${q.question_text}${q.category ? ` (Category: ${q.category})` : ''}`
    ).join('\n');

    const prompt = `
Analyze the following call transcript and score it based on these questions.

QUESTIONS:
${questionsList}

CALL TRANSCRIPT:
${transcript}

INSTRUCTIONS:
- For each question, provide a score and detailed reason
- Scores should be: "Yes", "No", or a number (1-5 scale)
- Reasons should reference specific parts of the transcript
- Return JSON in this format:
{
  "scores": [
    {
      "question_id": 1,
      "score": "Yes",
      "reason": "The agent greeted the customer properly at the beginning..."
    }
  ]
}
`;

    const response = await groq.chat.completions.create({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content: 'You are a call quality analyst. Analyze call transcripts and provide scores based on questions. Always return valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3
    });

    const scores = JSON.parse(response.choices[0].message.content);
    return scores.scores || [];
    
  } catch (error) {
    console.error('❌ Scoring error:', error.message);
    throw new Error('Failed to score call: ' + error.message);
  }
}

module.exports = { scoreCall };
