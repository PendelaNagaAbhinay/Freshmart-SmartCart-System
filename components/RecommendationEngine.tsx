
import React, { useState, useEffect } from 'react';
import { gemini } from '../geminiService';
// Added PRODUCTS import to fulfill the catalog parameter requirement in getRecommendations
import { PRODUCTS } from '../constants';

const RecommendationEngine: React.FC = () => {
  const [basket, setBasket] = useState<string[]>(['Pasta']);
  const [rec, setRec] = useState<{ suggestedItem: string; reason: string; confidence: number } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchRec = async () => {
    setLoading(true);
    // Fixed: Corrected method name to getRegularRecommendations and updated parameters to match geminiService.ts
    const result = await gemini.getRegularRecommendations(basket, PRODUCTS);
    if (result && result.length > 0) {
      const topRec = result[0];
      setRec({
        suggestedItem: topRec.name,
        reason: topRec.reason,
        confidence: topRec.confidence
      });
    } else {
      setRec(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRec();
  }, [basket]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
      <div className="space-y-6">
        <div>
          <div className="flex items-center space-x-3 mb-4">
             <div className="bg-blue-600 p-1.5 rounded-lg">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
             </div>
             <h2 className="text-2xl font-bold text-slate-800">Recommendation Strategy</h2>
          </div>
          <ul className="space-y-4 ml-2">
            <li className="flex items-center space-x-3">
              <span className="p-1.5 bg-blue-50 text-blue-600 rounded-md">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </span>
              <span className="text-slate-700 font-medium">Context-based suggestions</span>
            </li>
            <li className="flex items-center space-x-3">
              <span className="p-1.5 bg-blue-50 text-blue-600 rounded-md">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </span>
              <span className="text-slate-700 font-medium">Missed-item detection</span>
            </li>
            <li className="flex items-center space-x-3">
              <span className="p-1.5 bg-blue-50 text-blue-600 rounded-md">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
              </span>
              <span className="text-slate-700 font-medium">Explanation-driven nudging</span>
            </li>
          </ul>
        </div>

        <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200">
           <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-800 flex items-center">
                 <svg className="w-5 h-5 mr-2 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                 Real-world Example
              </h3>
              <button 
                onClick={fetchRec}
                disabled={loading}
                className="text-xs font-bold text-blue-600 uppercase hover:text-blue-700 disabled:opacity-50"
              >
                {loading ? 'Thinking...' : 'Refresh'}
              </button>
           </div>
           
           <div className="bg-white p-5 rounded-xl border-l-4 border-blue-500 shadow-sm min-h-[100px] flex flex-col justify-center">
             {loading ? (
                <div className="animate-pulse space-y-2">
                   <div className="h-4 bg-slate-200 rounded w-3/4"></div>
                   <div className="h-4 bg-slate-200 rounded w-1/2"></div>
                </div>
             ) : (
                <div className="text-slate-600 italic">
                  "{rec?.reason || "Finding the perfect match..."}"
                  <br />
                  <span className="not-italic font-bold text-blue-600 mt-2 block">
                    Suggested: {rec?.suggestedItem} {rec?.confidence !== undefined ? `(${(rec.confidence * 100).toFixed(0)}% Match)` : ''}
                  </span>
                </div>
             )}
           </div>
        </div>
      </div>

      <div className="relative group">
         <img 
            src="https://images.unsplash.com/photo-1518186239717-2e9b1367ea9b?auto=format&fit=crop&q=80&w=800" 
            alt="AI Visual" 
            className="rounded-3xl shadow-xl w-full object-cover aspect-video group-hover:scale-[1.01] transition-transform duration-500" 
         />
         <div className="absolute inset-0 bg-gradient-to-t from-blue-900/60 to-transparent rounded-3xl flex flex-end p-8">
            <div className="mt-auto text-white">
               <h3 className="text-xl font-bold mb-1">Advanced Pattern Recognition</h3>
               <p className="text-blue-100 text-sm opacity-90">Deep learning models understanding trillions of sequences.</p>
            </div>
         </div>
      </div>
    </div>
  );
};

export default RecommendationEngine;
