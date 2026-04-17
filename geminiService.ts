import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface GroundingResult {
  address: string;
  lat: number;
  lng: number;
  confidence: number;
  mapsUrl?: string;
}

export async function groundAddress(address: string): Promise<GroundingResult | null> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Validate and find the geographic coordinates (latitude and longitude) for this address in Guadalajara, Mexico: "${address}". 
      Return the result in JSON format with the following structure:
      {
        "address": "full formatted address",
        "lat": 20.6767,
        "lng": -103.3475,
        "confidence": 0.9
      }`,
      config: {
        tools: [{ googleMaps: {} }],
      },
    });

    let mapsUrl: string | undefined;
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (chunks) {
      const mapChunk = chunks.find(c => c.maps?.uri);
      if (mapChunk) {
        mapsUrl = mapChunk.maps?.uri;
      }
    }

    try {
      const text = response.text || "";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const data = JSON.parse(jsonMatch[0]);
        return { ...data, mapsUrl };
      }
    } catch (e) {
      console.error("Failed to parse Gemini response as JSON", e);
    }

    return null;
  } catch (error) {
    console.error("Error grounding address:", error);
    return null;
  }
}
