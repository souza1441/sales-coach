const Anthropic = require('@anthropic-ai/sdk');

const PERSONA_LABELS = {
  david_chen: 'David Chen, COO at Precision Industries',
  sarah_mitchell: 'Sarah Mitchell, VP of Manufacturing at Global Industrial Corp',
  james_obrien: "James O'Brien, VP of Quality at Apex Electronics",
};

const SCENARIO_LABELS = {
  renewal: 'Renewal Defense (existing customer considering not renewing)',
  new_business: 'New Business (net-new prospect, first call)',
  exec_reengagement: 'Exec Re-Engagement (new stakeholder, no prior relationship with LNS)',
};

function letterGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { messages, persona, scenario } = req.body;

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured.' });
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const conversation = messages
    .filter(m => m.content !== '[START_CALL]')
    .map(m => `${m.role === 'user' ? 'REP' : 'PROSPECT'}: ${m.content}`)
    .join('\n\n');

  const prompt = `You are an expert LNS Research sales coach. Grade this practice sales call.

SCENARIO: ${SCENARIO_LABELS[scenario] || scenario}
PROSPECT: ${PERSONA_LABELS[persona] || persona}

CONVERSATION:
${conversation}

LNS SALES PRINCIPLES (from the LNS Renewal Playbook):
1. Anchor value in business problems — not features, not the relationship
2. Ask discovery questions before pitching
3. Handle objections head-on — acknowledge, then respond with specifics
4. Use the client's language; show you understand their business
5. Always advance to a concrete, specific next step

Grade the rep on these 5 dimensions (0-20 points each):
1. VALUE_ARTICULATION — Did they connect LNS to specific business outcomes? Avoid generic pitch?
2. OBJECTION_HANDLING — Did they address objections directly? Acknowledge before responding? Avoid deflecting?
3. DISCOVERY — Did they ask meaningful questions about challenges/priorities/success metrics before pitching?
4. BUSINESS_ACUMEN — Did they use the client's language? Reference industry context? Show business understanding?
5. ADVANCEMENT — Did they secure a concrete next step with a date and action?

Respond with ONLY valid JSON — no markdown, no explanation, just the JSON object:
{
  "total": <number 0-100>,
  "categories": {
    "value_articulation": { "score": <0-20>, "feedback": "<1-2 specific sentences referencing the conversation>" },
    "objection_handling": { "score": <0-20>, "feedback": "<1-2 specific sentences>" },
    "discovery": { "score": <0-20>, "feedback": "<1-2 specific sentences>" },
    "business_acumen": { "score": <0-20>, "feedback": "<1-2 specific sentences>" },
    "advancement": { "score": <0-20>, "feedback": "<1-2 specific sentences>" }
  },
  "summary": "<2-3 sentence overall verdict — be honest and direct>",
  "strengths": ["<specific thing they did well>", "<second strength if applicable>"],
  "improvements": ["<most important thing to improve>", "<second improvement>"]
}

Be honest. Reference actual lines. Do not inflate scores.`;

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 900,
      messages: [{ role: 'user', content: prompt }],
    });

    let raw = response.content[0].text.trim();

    // Strip markdown code fences if present
    raw = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '');

    const result = JSON.parse(raw);
    result.letter = letterGrade(result.total);
    res.json(result);
  } catch (err) {
    console.error('Grade error:', err);
    res.status(500).json({ error: 'Grading failed: ' + err.message });
  }
};
