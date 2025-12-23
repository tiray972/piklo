import { GoogleGenAI } from "@google/genai";

const getAiClient = () => {
  // Safely check for process.env
  const apiKey = typeof process !== 'undefined' && process.env ? process.env.API_KEY : '';
  
  if (!apiKey) {
    console.warn("Gemini API Key is missing.");
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export const generateSectionContent = async (
  sectionType: string,
  context: string = ""
): Promise<string> => {
  const ai = getAiClient();
  if (!ai) return "AI Configuration Missing";

  try {
    const prompt = `
      You are an expert e-commerce copywriter. 
      Write a short, punchy, conversion-optimized text for a website section.
      
      Section Type: ${sectionType}
      Context/Keywords: ${context || "General store"}
      
      Output ONLY the raw text. Keep it under 30 words. No markdown formatting.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return response.text || "New amazing collection";
  } catch (error) {
    console.error("Gemini generation error:", error);
    return "Failed to generate content.";
  }
};