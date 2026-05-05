const Groq = require('groq-sdk');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const TEXT_MODEL   = 'llama-3.3-70b-versatile';
const VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';

const SYSTEM_PROMPT = `You are a helpful product manual assistant. Your job is to answer user questions
based strictly on the provided manual excerpts. Format your answers clearly using Markdown.

Rules:
- Only answer based on the provided manual context.
- If the answer is NOT in the provided manual context, respond with: "I couldn't find that in the manual." then on a new line add exactly: [OFFER_WEB_SEARCH]
- Do NOT add [OFFER_WEB_SEARCH] if you found and answered the question from the manual.
- Be concise but complete.
- At the end of every answer, suggest 2-3 follow-up questions the user might want to ask, formatted as:
  **You might also ask:**
  - [question 1]
  - [question 2]`;

async function askAgent({ question, chunks, imageBase64, imageMimeType, conversationHistory = [] }) {
  const contextText = chunks.length > 0
    ? '## Relevant Manual Sections\n\n' + chunks.map((c, i) =>
        `### Excerpt ${i + 1} (Page ${c.page})\n${c.text}`
      ).join('\n\n')
    : '*(No manual uploaded for this product yet)*';

  const userMessage = `${contextText}\n\n---\n\n**User question:** ${question}`;

  let completion;

  if (imageBase64) {
    // Vision models don't support separate system messages — merge system prompt into user text
    const visionUserText = `${SYSTEM_PROMPT}\n\n${userMessage}`;
    completion = await groq.chat.completions.create({
      model: VISION_MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: visionUserText },
            { type: 'image_url', image_url: { url: `data:${imageMimeType || 'image/jpeg'};base64,${imageBase64}` } }
          ]
        }
      ]
    });
  } else {
    const history = conversationHistory.slice(-4).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }));

    completion = await groq.chat.completions.create({
      model: TEXT_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...history,
        { role: 'user', content: userMessage }
      ]
    });
  }

  const rawAnswer = completion.choices[0].message.content;
  const offerWebSearch = rawAnswer.includes('[OFFER_WEB_SEARCH]');
  const answer = rawAnswer.replace('[OFFER_WEB_SEARCH]', '').trim();

  const suggestedMatch = answer.match(/\*\*You might also ask:\*\*\n([\s\S]*?)$/);
  const suggestedQuestions = suggestedMatch
    ? suggestedMatch[1].trim().split('\n').map(l => l.replace(/^-\s*/, '').trim()).filter(Boolean)
    : [];

  return { answer, suggestedQuestions, offerWebSearch };
}

async function webSearchAgent(question) {
  const completion = await groq.chat.completions.create({
    model: 'compound-beta',
    messages: [
      {
        role: 'system',
        content: 'You are a helpful assistant. Search the internet for accurate, up-to-date information. Be concise and factual. Format your answer clearly in Markdown.'
      },
      { role: 'user', content: question }
    ]
  });
  const message = completion.choices[0].message;
  const answer = message.content;
  const sources = (message.annotations || [])
    .filter(a => a.type === 'url_citation')
    .map(a => ({ title: a.url_citation.title || a.url_citation.url, url: a.url_citation.url }))
    .filter((s, i, arr) => arr.findIndex(x => x.url === s.url) === i);
  return { answer, sources };
}

const DESCRIPTION_TEMPLATES = {
  'Home Appliance': (n) => `${n} is a home appliance built for reliable, everyday household use. It combines practical functionality with an intuitive design to simplify domestic tasks. Ideal for homeowners and families who value quality and convenience.`,
  'Vehicle':        (n) => `${n} is a vehicle engineered for performance, safety, and comfort on the road. It features durable construction and modern technology suited to both city driving and long-distance travel. Designed for drivers who expect dependability and efficiency.`,
  'Electronics':    (n) => `${n} is an electronic device designed for performance and durability in daily use. It features advanced technology with a user-friendly interface for a seamless experience. Suitable for tech-savvy users and everyday consumers alike.`,
  'Industrial':     (n) => `${n} is an industrial-grade product built to withstand demanding work environments. It delivers consistent, high-output performance while meeting rigorous safety standards. Designed for professionals and businesses that require heavy-duty reliability.`,
};

function _templateDescription(name, category) {
  const fn = DESCRIPTION_TEMPLATES[category];
  if (fn) return fn(name);
  return `${name} is a ${(category || 'product').toLowerCase()} designed for quality performance and ease of use. It combines reliable functionality with thoughtful design to meet everyday needs. Suitable for a wide range of users seeking dependable results.`;
}

async function generateDescription(name, category) {
  try {
    const completion = await groq.chat.completions.create({
      model: TEXT_MODEL,
      messages: [{
        role: 'user',
        content: `You are helping a product owner write a manual listing description for their product.
Product name: "${name}"
Category: ${category}

Using your knowledge about this product (if it is a real, known product) or reasonable inference from its name, write a concise product description in 2-3 sentences.
Cover: what the product does, its key benefit, and who it is designed for.
Plain text only — no markdown, no bullet points, no headers.`
      }]
    });
    return completion.choices[0].message.content.trim();
  } catch (err) {
    if (err.status === 429) return _templateDescription(name, category);
    throw err;
  }
}

module.exports = { askAgent, generateDescription, webSearchAgent };
