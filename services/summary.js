const { Groq } = require('groq-sdk');

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';

async function generateSummary(transcript) {
  try {
    const prompt = `
Summarize the following call transcript. Provide a structured summary with:

1. Agenda/Objective: What was the main purpose of the call?
2. Key Topics: List 3-5 main topics discussed
3. Action Items: What actions were agreed upon?
4. Next Steps: What are the follow-up actions?

CALL TRANSCRIPT:
${transcript}

Return JSON in this format:
{
  "agenda": "...",
  "keyTopics": ["topic1", "topic2", ...],
  "actionItems": ["action1", "action2", ...],
  "nextSteps": ["step1", "step2", ...]
}
`;

    const response = await groq.chat.completions.create({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content: 'You are a meeting summarization expert. Generate concise, structured summaries of call transcripts.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3
    });

    const summary = JSON.parse(response.choices[0].message.content);
    return {
      agenda: summary.agenda || '',
      keyTopics: summary.keyTopics || [],
      actionItems: summary.actionItems || [],
      nextSteps: summary.nextSteps || []
    };
    
  } catch (error) {
    console.error('❌ Summary generation error:', error.message);
    throw new Error('Failed to generate summary: ' + error.message);
  }
}

module.exports = { generateSummary };
