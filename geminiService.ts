
import { GoogleGenAI, Type } from "@google/genai";
import { Product, SalesReport } from "./types";

export class GeminiService {
  private get ai() { return new GoogleGenAI({ apiKey: process.env.API_KEY }); }

  /**
   * Helper to perform retries with exponential backoff
   */
  private async withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
    let lastError: any;
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;
        const isRateLimit = error?.message?.includes('429') || error?.status === 429;
        
        if (isRateLimit && i < maxRetries - 1) {
          const waitTime = Math.pow(2, i) * 1000 + Math.random() * 1000;
          console.warn(`Rate limit reached. Retrying in ${Math.round(waitTime)}ms...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  }

  async getChatResponse(message: string, context: string) {
    return this.withRetry(async () => {
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `You are the Fehmart Concierge, a world-class retail assistant. 
        Context: ${context}. 
        Business Rules: 5% discount on orders >₹1000. 1 Loyalty Point = 1 Rupee. 
        Every item has an Aisle and Rack coordinate provided at checkout.
        Goal: Help the user with products, FAQ, or account credits. Be concise, professional, and slightly futuristic.
        User: ${message}`,
      });
      return response.text || "";
    });
  }

  async getCategoryRecommendations(category: string, catalog: Product[]) {
    return this.withRetry(async () => {
      const sampleNames = catalog.slice(0, 50).map(p => p.name).join(', ');
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `User is viewing the "${category}" department. 
        Catalog: ${sampleNames}...
        Predict 6 COMPLEMENTARY items that match the Fehmart catalog style.
        Return JSON only.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                reason: { type: Type.STRING },
                confidence: { type: Type.NUMBER }
              },
              required: ['name', 'reason', 'confidence']
            }
          }
        }
      });
      try { return JSON.parse(response.text || '[]'); } catch { return []; }
    });
  }

  async getRegularRecommendations(cartNames: string[], catalog: Product[]) {
    if (cartNames.length === 0) return [];
    return this.withRetry(async () => {
      const sampleNames = catalog.slice(0, 50).map(p => p.name).join(', ');
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `User current Basket: [${cartNames.join(', ')}].
        Catalog includes: ${sampleNames}...
        Identify 6 logical 'next items'. Return JSON only.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                reason: { type: Type.STRING },
                confidence: { type: Type.NUMBER }
              },
              required: ['name', 'reason', 'confidence']
            }
          }
        }
      });
      try { return JSON.parse(response.text || '[]'); } catch { return []; }
    });
  }

  async getManagerInsights(report: SalesReport) {
    return this.withRetry(async () => {
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `Sales Report Data: ₹${report.daily} daily, ₹${report.weekly} weekly. Analyze and provide 1-2 sentence strategic advice.`,
      });
      return response.text || "Optimize inventory for high-velocity items.";
    });
  }
}

export const gemini = new GeminiService();
