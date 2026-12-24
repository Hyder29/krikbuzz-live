
import { Request, Response } from "express";
import { z } from "zod";
import { getMatchContext } from "../services/matchContext.service";
import { generateGeminiResponse } from "../services/gemini.service";

const askSchema = z.object({
  question: z.string().trim().min(3).max(500),
});

export const askMatch = async (req: Request, res: Response) => {
  try {
    const matchId = String(req.params.id);
    const parsed = askSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Please provide a valid question (3–500 characters).",
      });
    }

    const context = await getMatchContext(matchId);

    const prompt = `
You are Krikbuzz Live's cricket match assistant.

Answer the user's question using ONLY the match data provided below.
Do not invent player names, statistics, scores, events, or predictions.
If the data does not contain the answer, clearly say that the information
is not available in the current match data.

Match data:
${JSON.stringify(context, null, 2)}

User question:
${parsed.data.question}

Keep your answer clear, accurate, and concise.
`;

    const answer = await generateGeminiResponse(prompt);

    return res.status(200).json({
      matchId,
      question: parsed.data.question,
      answer,
    });
  } catch (error) {
    console.error("Ask Match error:", error);

    const errorMessage =
      error instanceof Error ? error.message : "";

    if (
      errorMessage.includes("429") ||
      errorMessage.includes("RESOURCE_EXHAUSTED") ||
      errorMessage.includes("quota")
    ) {
      return res.status(503).json({
        message: "AI quota temporarily exhausted. Please try again later.",
      });
    }

    return res.status(500).json({
      message: "Unable to answer your question right now.",
    });
}
};
