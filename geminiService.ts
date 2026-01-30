
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { Product, SalesReport } from "./types";
import { PRODUCTS } from "./constants";

export class GeminiService {
  private get ai() { return new GoogleGenAI({ apiKey: process.env.API_KEY }); }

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
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  }

  async getChatResponse(message: string, context: string): Promise<{ text: string, products?: Product[] }> {
    return this.withRetry(async () => {
      const lookupProductTool: FunctionDeclaration = {
        name: 'lookupProduct',
        parameters: {
          type: Type.OBJECT,
          description: 'Find product details and location (Aisle/Rack) for a specific item name or category.',
          properties: {
            query: { type: Type.STRING, description: 'Product name or search term.' }
          },
          required: ['query']
        }
      };

      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [
          {
            role: 'user',
            parts: [{
              text: `You are the SmartCart Concierge. 
              Context: ${context}. 
              Your catalog has 100 items including Grains, Oil, Spices, Bakery, etc.
              When a user asks for an item, ALWAYS use the lookupProduct tool to find its Aisle and Rack.
              User Question: ${message}`
            }]
          }
        ],
        config: {
          tools: [{ functionDeclarations: [lookupProductTool] }]
        }
      });

      const parts = response.candidates[0].content.parts;
      const foundProducts: Product[] = [];
      let finalContent = response.text || "";

      for (const part of parts) {
        if (part.functionCall && part.functionCall.name === 'lookupProduct') {
          const query = (part.functionCall.args as any).query.toLowerCase();
          const matches = PRODUCTS.filter(p => 
            p.name.toLowerCase().includes(query) || 
            p.category.toLowerCase().includes(query)
          ).slice(0, 3);
          
          if (matches.length > 0) {
            foundProducts.push(...matches);
            
            // Follow up with results
            const secondResponse = await this.ai.models.generateContent({
              model: 'gemini-3-flash-preview',
              contents: [
                { role: 'user', parts: [{ text: message }] },
                { role: 'model', parts: [part] },
                { 
                  role: 'user', 
                  parts: [{ 
                    text: `Found items: ${matches.map(m => `${m.name} in Aisle ${m.aisle}, Rack ${m.rack}`).join('; ')}. 
                    Please confirm these details to the user and offer to add them to the cart.` 
                  }] 
                }
              ]
            });
            finalContent = secondResponse.text || finalContent;
          }
        }
      }

      return { text: finalContent, products: foundProducts.length > 0 ? foundProducts : undefined };
    });
  }

  async getCategoryRecommendations(category: string, catalog: Product[]) {
    return this.withRetry(async () => {
      const sampleNames = catalog.slice(0, 50).map(p => p.name).join(', ');
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `User is viewing the "${category}" department. 
        Catalog: ${sampleNames}...
        Predict 6 COMPLEMENTARY items that match the SmartCart catalog style.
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

  async getFrequentlyBoughtTogether(cartNames: string[], catalog: Product[]) {
    if (cartNames.length === 0) return this.getTrendingRecommendations(catalog);
    return this.withRetry(async () => {
      const sampleNames = catalog.map(p => p.name).join(', ');
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Current Basket: [${cartNames.join(', ')}].
        Full Catalog: ${sampleNames}.
        Identify 6 products 'Frequently Bought Together' with this basket.
        Be specific: if they have Milk, suggest Tea Powder or Cereal. If they have Rice, suggest Pulses or Oil.
        Return JSON list of objects with 'name' and 'reason'.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                reason: { type: Type.STRING }
              },
              required: ['name', 'reason']
            }
          }
        }
      });
      try { return JSON.parse(response.text || '[]'); } catch { return []; }
    });
  }

  async getTrendingRecommendations(catalog: Product[]) {
    return this.withRetry(async () => {
      const sampleNames = catalog.slice(0, 40).map(p => p.name).join(', ');
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Full Catalog: ${sampleNames}.
        Identify 6 'Top Selling' or 'Trending' products for a general shopper.
        Return JSON list of objects with 'name' and 'reason'.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                reason: { type: Type.STRING }
              },
              required: ['name', 'reason']
            }
          }
        }
      });
      try { return JSON.parse(response.text || '[]'); } catch { return []; }
    });
  }

  async getRegularRecommendations(cartNames: string[], catalog: Product[]) {
    return this.getFrequentlyBoughtTogether(cartNames, catalog);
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
