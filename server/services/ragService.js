const STOPWORDS = new Set(['the','a','an','is','are','was','were','be','been',
  'being','have','has','had','do','does','did','will','would','could','should',
  'may','might','shall','can','to','of','in','on','at','by','for','with',
  'about','as','into','through','during','before','after','above','below',
  'from','up','down','out','off','over','under','again','and','but','or',
  'nor','so','yet','both','either','neither','not','only','same','than',
  'too','very','just','how','what','when','where','why','who','which','i',
  'you','he','she','it','we','they','this','that','these','those']);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));
}

function scoreChunk(chunk, queryTokens) {
  const chunkTokens = tokenize(chunk.text);
  const chunkSet = new Set(chunkTokens);
  let score = 0;
  for (const qt of queryTokens) {
    if (chunkSet.has(qt)) score += 1;
    for (const ct of chunkSet) {
      if (ct.includes(qt) || qt.includes(ct)) score += 0.5;
    }
  }
  return score;
}

function findRelevantChunks(chunks, question, topK = 3) {
  if (!chunks || chunks.length === 0) return [];
  const queryTokens = tokenize(question);
  if (queryTokens.length === 0) return chunks.slice(0, topK);

  const scored = chunks.map(chunk => ({
    chunk,
    score: scoreChunk(chunk, queryTokens)
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map(s => s.chunk);
}

module.exports = { findRelevantChunks };
