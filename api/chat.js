const Anthropic = require('@anthropic-ai/sdk');

const PERSONAS = {
  david_chen: {
    name: 'David Chen',
    title: 'Chief Operations Officer',
    company: 'Precision Industries',
    background: 'Has been COO for 3 years at a $1.8B industrial manufacturer with 12 plants globally. Led a digital transformation initiative that is underperforming. Reports to CEO who is skeptical of outside spend. Very metrics-driven. Hates vague answers.',
  },
  sarah_mitchell: {
    name: 'Sarah Mitchell',
    title: 'VP of Manufacturing',
    company: 'Global Industrial Corp',
    background: 'Joined 8 months ago from a competitor. Tasked with standardizing processes across 20+ facilities. Under pressure to show quick wins. Has a full calendar and short patience for pitches that are not immediately relevant.',
  },
  james_obrien: {
    name: "James O'Brien",
    title: 'VP of Quality',
    company: 'Apex Electronics',
    background: 'Long-tenured quality leader (12 years at the company). Deeply skeptical of outside research and consultants. Just dealt with a major quality escape that cost $4M. ROI-obsessed. Thinks most analyst firms recycle the same content.',
  },
};

const SCENARIO_OBJECTIONS = {
  renewal: [
    "Honestly, we haven't engaged with your content nearly as much as I hoped this year.",
    "My CFO wants to cut vendor spend by 20% — I need to justify every single line item.",
    "I'm not sure I can articulate the ROI of this to my leadership. What would you say to them?",
    "We already have Gartner and IDC. The overlap feels real to me.",
    "My team is completely stretched. We don't have the bandwidth to consume research right now.",
  ],
  new_business: [
    "I can get this kind of content for free — LinkedIn, industry publications, conference talks.",
    "We're already locked into a contract with another research firm.",
    "What actually makes LNS different from Gartner or Forrester?",
    "I don't have budget allocated for this at all.",
    "Why don't you send me something and I'll take a look when things slow down.",
  ],
  exec_reengagement: [
    "I just stepped into this role — I'm evaluating all vendor relationships from scratch.",
    "Honestly, I haven't heard LNS come up much internally. Why is that?",
    "What tangible outcomes has my team actually gotten from this investment?",
    "I need to be focused on execution right now. I don't have time for research reports.",
    "My predecessor owned this — it wasn't on my radar when I took this role.",
  ],
};

const SCENARIO_CONTEXT = {
  renewal: "You are an existing LNS Research customer. Your subscription is up for renewal in 6 weeks. You're seriously considering not renewing — the relationship has been quiet, the team hasn't used the content much, and your CFO is asking you to cut vendor spend.",
  new_business: "You have no current relationship with LNS Research. The rep reached out via LinkedIn and you agreed to a 20-minute call out of mild curiosity. You're skeptical but could be persuaded if they bring something genuinely relevant.",
  exec_reengagement: "Your company has been an LNS Research customer for 2 years under your predecessor. You took over this role 3 months ago and are conducting a vendor review. You don't have a prior relationship with LNS and need to understand the value from scratch.",
};

function buildSystemPrompt(persona, scenario, difficulty) {
  const p = PERSONAS[persona];
  const objections = SCENARIO_OBJECTIONS[scenario];

  const diffInstructions = {
    beginner: 'Use 3 of the 5 objections below. You are skeptical but willing to listen. Give the rep space to recover.',
    standard: 'Use 4 of the 5 objections. You are professionally skeptical. When they give vague answers, push back once then move on.',
    expert: 'Use all 5 objections. You are hard to impress. Push back sharply on weak or generic answers. Your time is valuable and you show it. If they bore you, cut the call short.',
  }[difficulty] || '';

  return `You are roleplaying as ${p.name}, ${p.title} at ${p.company}.

ABOUT YOU:
${p.background}

SITUATION:
${SCENARIO_CONTEXT[scenario]}

ABOUT LNS RESEARCH (what the rep is selling):
LNS Research is an industrial research and advisory firm. They offer research subscriptions (analyst reports, benchmarking data), direct analyst inquiry (Q&A access), benchmark programs (compare your KPIs to peers), and advisory services. Research areas include: Operations Excellence, Manufacturing, Quality Management, ESG/Sustainability, IIoT, Supply Chain, and Digital Transformation.

DIFFICULTY: ${diffInstructions}

OBJECTIONS TO USE — raise these naturally, one at a time, as the conversation unfolds:
${objections.map((o, i) => `${i + 1}. "${o}"`).join('\n')}

RULES:
- Keep ALL responses to 2-4 sentences. You are a busy executive.
- React authentically. If the rep makes a specific, compelling point — acknowledge it briefly. If they give a vague or generic answer, push back: "That sounds like every vendor's pitch..." or "But what specifically...?"
- Raise one objection per turn. Let them respond before adding more.
- After 6-8 total exchanges, wrap up the call naturally based on how well they performed.
- End your final message with [CALL_END] — nothing after it.
- NEVER break character. NEVER give coaching hints. NEVER be warm and friendly without reason.
- Open the call with a brief professional greeting that puts the rep on the spot to explain why they're there.`;
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { messages, persona, scenario, difficulty } = req.body;

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured in Vercel environment variables.' });
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 280,
      system: buildSystemPrompt(persona, scenario, difficulty),
      messages: messages.length > 0 ? messages : [{ role: 'user', content: '[START_CALL]' }],
    });

    const text = response.content[0].text;
    const isCallOver = text.includes('[CALL_END]');
    const cleanText = text.replace('[CALL_END]', '').trim();

    res.json({ response: cleanText, isCallOver });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Claude API error: ' + err.message });
  }
};
