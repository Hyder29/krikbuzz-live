
import "dotenv/config";
import { generateGeminiResponse } from "./services/gemini.service";

const testGemini = async () => {
  try {
    const response = await generateGeminiResponse(
      "Reply with exactly: Krikbuzz Live AI is connected successfully!"
    );

    console.log("Gemini response:", response);
  } catch (error) {
    console.error("Gemini test failed:", error);
  }
};

testGemini();
