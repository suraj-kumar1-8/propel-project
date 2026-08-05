"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aiService = exports.AIService = void 0;
class AIService {
    async generateDispatchSummary(ticket) {
        const apiKey = process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;
        if (!apiKey) {
            return this.generateDeterministicSummary(ticket);
        }
        try {
            // If API key is available, call LLM
            const prompt = `You are an AI Dispatch Engineer for Karnataka State Power Distribution Board (KSPDB). 
Generate a clear, high-priority 3-sentence dispatch note for a 2 AM control room operator and repair crew based on this incident:

Ticket ID: ${ticket.id}
Fault Type: ${ticket.type}
Asset Affected: ${ticket.target_asset_id}
Confidence Tier: ${ticket.confidence_tier} (${ticket.confidence_score}%)
Affected Poles: ${ticket.affected_poles_count}
Affected Households: ${ticket.affected_households}
Reasoning: ${ticket.reasoning}
Pincode: ${ticket.pincode}

Requirements:
1. State the exact location and asset crew must inspect first.
2. Explain the confidence reasoning (especially if Tier 2 Inferred Spatial graph due to missing pole sequence data).
3. Specify recommended crew tools/spares.`;
            // Call Gemini or OpenAI HTTP endpoint
            if (process.env.GEMINI_API_KEY) {
                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }]
                    })
                });
                const data = await response.json();
                const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (text)
                    return text.trim();
            }
        }
        catch (err) {
            console.warn('AI Service call failed, falling back to deterministic template:', err);
        }
        return this.generateDeterministicSummary(ticket);
    }
    generateDeterministicSummary(ticket) {
        const confidenceExplanation = ticket.confidence_tier === 'HIGH'
            ? 'High-confidence boundary derived from verified explicit pole hierarchy.'
            : 'Medium-confidence boundary derived from spatial MST graph (60% missing pole sequence data). Verify adjacent poles on arrival.';
        if (ticket.type === 'FEEDER_FAULT') {
            return `DISPATCH ALERT: Feeder Trip on ${ticket.target_asset_id}. Immediate substation breaker and HT line inspection required. Impacting ~${ticket.affected_households} households across ${ticket.affected_poles_count} poles. ${confidenceExplanation}`;
        }
        else if (ticket.type === 'DT_FAULT') {
            return `DISPATCH NOTE: Suspected HT Fuse/Jumper blown at Transformer ${ticket.dt_id} (Pincode: ${ticket.pincode}). Crew should carry replacement 11kV fuse links and safety gloves. Impacting ${ticket.affected_households} households. ${confidenceExplanation}`;
        }
        else {
            return `DISPATCH NOTE: Line span failure localized to ${ticket.target_asset_id}. Crew must inspect span boundary starting at pole coordinates (${ticket.coordinates.lat.toFixed(4)}, ${ticket.coordinates.lon.toFixed(4)}). Impacting ~${ticket.affected_households} households. ${confidenceExplanation}`;
        }
    }
}
exports.AIService = AIService;
exports.aiService = new AIService();
