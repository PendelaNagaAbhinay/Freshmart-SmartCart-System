
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { gemini } from './geminiService';
import { db } from './db';
import { PRODUCTS, BUNDLES, CATEGORIES } from './constants';
import { AppStep, Product, CartItem, Bundle, ChatMessage, UserAccount, Order, SalesReport } from './types';

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>('start');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeBundle, setActiveBundle] = useState<Bundle | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  
  const isRequestingRecs = useRef(false);

  // Intelligence states
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState('All');
  const [adminReport, setAdminReport] = useState<SalesReport | null>(null);
  const [managerAdvice, setManagerAdvice] = useState('');

  // Form states
  const [loginId, setLoginId] = useState('');
  const [regForm, setRegForm] = useState({ name: '', email: '', mobile: '', address: '' });
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { 
    db.init(); 
    setChatLog([{ role: 'model', text: 'Hi! I am your Smart Retail Assistant. How can I help you today?' }]);
  }, []);

  const updateRecommendations = async (contextType: 'category' | 'cart' | 'bundle', contextValue?: string) => {
    if (isRequestingRecs.current) return;
    
    isRequestingRecs.current = true;
    setIsThinking(true);
    setApiError(null);
    
    try {
      let results = [];
      if (contextType === 'category' && contextValue && contextValue !== 'All') {
        results = await gemini.getCategoryRecommendations(contextValue, PRODUCTS);
      } else if (contextType === 'bundle' && contextValue) {
        results = await gemini.getRegularRecommendations([contextValue], PRODUCTS);
      } else if (cart.length > 0) {
        results = await gemini.getRegularRecommendations(cart.map(i => i.name), PRODUCTS);
      } else {
        setRecommendations([]);
        return;
      }
      
      const mapped = results.map((r: any) => {
        const catalogItem = PRODUCTS.find(p => 
          p.name.toLowerCase() === r.name.toLowerCase() ||
          p.name.toLowerCase().includes(r.name.toLowerCase()) ||
          r.name.toLowerCase().includes(p.name.toLowerCase())
        );
        if (catalogItem && !cart.some(c => c.id === catalogItem.id)) {
          return { ...catalogItem, aiReason: r.reason };
        }
        return null;
      }).filter(Boolean).slice(0, 4);

      setRecommendations(mapped);
    } catch (err: any) {
      if (err?.message?.includes('429')) {
        setApiError("AI is cooling down...");
      } else {
        console.error("Rec API Error:", err);
      }
    } finally {
      setIsThinking(false);
      isRequestingRecs.current = false;
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (cart.length > 0 && (step === 'regular_shop' || step === 'bundle_detail')) {
        updateRecommendations('cart');
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [cart.length, step]);

  const addToCart = (p: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === p.id);
      const newCart = existing 
        ? prev.map(i => i.id === p.id ? { ...i, quantity: i.quantity + 1 } : i)
        : [...prev, { ...p, quantity: 1 }];
      if (!user) db.saveGuestData(newCart);
      return newCart;
    });
  };

  const removeFromCart = (id: string) => {
    setCart(prev => {
      const newCart = prev.map(i => i.id === id ? { ...i, quantity: i.quantity - 1 } : i).filter(i => i.quantity > 0);
      if (!user) db.saveGuestData(newCart);
      return newCart;
    });
  };

  const handleLogin = (isAdmin = false) => {
    if (isAdmin) {
      if (loginId.trim().toLowerCase() === 'admin') {
        const report = db.getSalesReport();
        setAdminReport(report);
        setStep('admin_dashboard');
        gemini.getManagerInsights(report).then(setManagerAdvice).catch(() => setManagerAdvice("Focus on inventory levels."));
      } else {
        setError("Invalid Admin Credentials");
      }
      return;
    }
    const found = db.findUser(loginId);
    if (found) { 
      setUser(found); 
      setStep('mode_select'); 
      setError('');
    } else {
      setError("Account not found.");
    }
  };

  const handleRegister = () => {
    if (!regForm.name || !regForm.email) { setError("Please fill all fields."); return; }
    const lid = `LID-${Math.floor(Math.random() * 9000 + 1000)}`;
    const newUser = { ...regForm, loyaltyId: lid, loyaltyPoints: 100 };
    db.register(newUser);
    setUser(newUser);
    setStep('mode_select');
    setError('');
  };

  const subtotal = cart.reduce((s, i) => s + (i.price * i.quantity), 0);
  const finalTotal = subtotal > 1000 ? subtotal * 0.95 : subtotal;

  const handleChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput) return;
    const msg = chatInput;
    setChatInput('');
    setChatLog(prev => [...prev, { role: 'user', text: msg }]);
    try {
      const resp = await gemini.getChatResponse(msg, `Context: ${step}. Cart size: ${cart.length}`);
      setChatLog(prev => [...prev, { role: 'model', text: resp }]);
    } catch (err) {
      setChatLog(prev => [...prev, { role: 'model', text: "Service busy." }]);
    }
  };

  const resetSession = () => {
    setCart([]);
    setUser(null);
    setLoginId('');
    setSelectedCat('All');
    setRecommendations([]);
    setStep('start');
    setIsChatOpen(false);
  };

  const filteredProducts = useMemo(() => {
    if (step === 'bundle_detail' && activeBundle) {
      return PRODUCTS.filter(p => activeBundle.items.some(bi => bi.productId === p.id));
    }
    if (selectedCat === 'All') return PRODUCTS;
    return PRODUCTS.filter(p => p.category === selectedCat);
  }, [selectedCat, step, activeBundle]);

  return (
    <div className="h-screen w-screen bg-slate-950 font-lexend text-white flex flex-col relative overflow-hidden">
      
      {step !== 'start' && step !== 'admin_dashboard' && (
        <nav className="h-16 lg:h-20 bg-slate-900 border-b border-white/5 px-4 lg:px-10 flex items-center justify-between flex-shrink-0 z-50 shadow-2xl">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setStep('mode_select')}>
            <div className="w-8 h-8 lg:w-10 lg:h-10 bg-indigo-600 rounded-lg lg:rounded-xl flex items-center justify-center font-black italic">F</div>
            <h1 className="text-lg lg:text-xl font-black italic tracking-tighter">FEHMART</h1>
          </div>
          <div className="flex items-center space-x-4 lg:space-x-10">
            {user && (
              <div className="text-right hidden sm:block">
                <p className="text-[8px] lg:text-[10px] font-black text-indigo-400 uppercase tracking-widest">{user.loyaltyId}</p>
                <p className="font-bold text-[10px] lg:text-xs">{user.name}</p>
              </div>
            )}
            <button onClick={() => setStep('cart_review')} className="relative p-2 lg:p-3 bg-white/5 rounded-lg lg:rounded-xl border border-white/10 group hover:bg-white/10 transition">
              <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" strokeWidth={2.5}/></svg>
              {cart.length > 0 && <span className="absolute -top-1 -right-1 bg-rose-600 w-4 h-4 lg:w-5 lg:h-5 rounded-full flex items-center justify-center text-[8px] lg:text-[10px] font-black border-2 border-slate-950">{cart.length}</span>}
            </button>
          </div>
        </nav>
      )}

      <main className="flex-1 relative overflow-hidden pb-16 lg:pb-0">
        {step === 'start' && (
          <div className="h-full flex flex-col items-center justify-center p-6 lg:p-10 text-center relative">
            <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=2000')] opacity-10 bg-cover bg-center"></div>
            <div className="relative z-10 space-y-8 lg:space-y-12 max-w-4xl">
               <h1 className="text-4xl lg:text-8xl font-black italic uppercase tracking-tighter leading-none">FEHMART <br/><span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-emerald-400">INTELLIGENCE</span></h1>
               <div className="flex flex-col sm:flex-row justify-center gap-4 lg:gap-6">
                  <button onClick={() => setStep('login_gate')} className="px-10 lg:px-16 py-6 lg:py-8 bg-indigo-600 rounded-3xl lg:rounded-[2.5rem] font-black text-xl lg:text-2xl shadow-4xl hover:scale-105 active:scale-95 transition-all italic uppercase">Start Shopping</button>
                  <button onClick={() => setShowHelp(true)} className="px-6 lg:px-10 py-4 lg:py-8 bg-white/5 border border-white/10 rounded-3xl lg:rounded-[2.5rem] font-black text-[10px] uppercase tracking-widest hover:bg-white/10 transition-all">Guide</button>
               </div>
               <button onClick={() => { setStep('admin_login'); setError(''); }} className="block mx-auto text-[8px] lg:text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition mt-4 lg:mt-8">Manager Terminal</button>
            </div>
          </div>
        )}

        {step === 'login_gate' && (
          <div className="h-full flex items-center justify-center p-4 lg:p-10">
             <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-8 w-full max-w-6xl">
                {[
                  { id: 'member_login', emoji: '🔐', title: 'Member', sub: 'LID Sign-in', color: 'indigo' },
                  { id: 'registration', emoji: '✨', title: 'Enroll', sub: 'Registration', color: 'emerald' },
                  { id: 'mode_select_guest', emoji: '🚶‍♂️', title: 'Guest', sub: 'Express Shop', color: 'amber' }
                ].map(card => (
                  <div key={card.id} onClick={() => card.id === 'mode_select_guest' ? (setUser(null), setStep('mode_select')) : setStep(card.id as any)} className={`bg-slate-900 p-8 lg:p-12 rounded-[2rem] lg:rounded-[4rem] border border-white/5 hover:border-${card.color}-500 cursor-pointer transition-all group text-center flex flex-col justify-center min-h-[200px] lg:min-h-[300px]`}>
                     <div className="text-4xl lg:text-6xl mb-4 lg:mb-6">{card.emoji}</div>
                     <h3 className="text-xl lg:text-2xl font-black mb-1 lg:mb-2 uppercase italic">{card.title}</h3>
                     <p className="text-slate-500 text-[10px] lg:text-xs font-bold italic">{card.sub}</p>
                  </div>
                ))}
             </div>
          </div>
        )}

        {step === 'member_login' && (
          <div className="h-full flex items-center justify-center p-4 lg:p-10">
             <div className="bg-slate-900 p-8 lg:p-16 rounded-[2rem] lg:rounded-[4rem] w-full max-w-md border border-white/10 shadow-4xl text-center">
                <h3 className="text-2xl lg:text-3xl font-black italic mb-6 lg:mb-8 uppercase text-indigo-400">Welcome Back</h3>
                <input type="text" placeholder="LID-2000" className="w-full bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-xl lg:rounded-2xl py-4 lg:py-6 px-6 lg:px-8 font-bold text-lg lg:text-xl outline-none mb-4 lg:mb-6 text-center" value={loginId} onChange={e => setLoginId(e.target.value)} />
                {error && <p className="text-rose-500 font-bold text-[10px] mb-4">{error}</p>}
                <button onClick={() => handleLogin(false)} className="w-full py-4 lg:py-6 bg-indigo-600 rounded-xl lg:rounded-2xl font-black text-lg lg:text-xl hover:bg-indigo-500 shadow-xl transition-all uppercase italic">Enter Store</button>
             </div>
          </div>
        )}

        {step === 'registration' && (
          <div className="h-full flex items-center justify-center p-4">
             <div className="bg-slate-900 p-8 lg:p-16 rounded-[2rem] lg:rounded-[4rem] w-full max-w-2xl border border-white/10 shadow-4xl">
                <h2 className="text-2xl lg:text-4xl font-black italic text-center mb-6 lg:mb-10 uppercase text-indigo-400">Enrollment</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 mb-6 lg:mb-8">
                   <input type="text" placeholder="Name" className="bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-xl py-3 lg:py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, name: e.target.value})}/>
                   <input type="email" placeholder="Email" className="bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-xl py-3 lg:py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, email: e.target.value})}/>
                </div>
                <button onClick={handleRegister} className="w-full py-4 lg:py-6 bg-indigo-600 rounded-2xl lg:rounded-3xl font-black text-lg lg:text-xl hover:bg-indigo-500 transition-all uppercase italic">Join Fehmart</button>
             </div>
          </div>
        )}

        {step === 'mode_select' && (
          <div className="h-full flex flex-col items-center justify-center gap-8 lg:gap-16 p-4 lg:p-8">
             <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter text-center leading-none">Intelligence <br/><span className="text-indigo-400">Context</span></h2>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-10 w-full max-w-4xl">
                <button onClick={() => setStep('bundle_list')} className="group p-10 lg:p-16 bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-[3rem] lg:rounded-[5rem] shadow-4xl hover:scale-105 transition-all text-center">
                   <span className="text-6xl lg:text-8xl mb-4 lg:mb-8 block">🎁</span>
                   <p className="text-2xl lg:text-4xl font-black uppercase tracking-tight italic">Bundles</p>
                </button>
                <button onClick={() => setStep('regular_shop')} className="group p-10 lg:p-16 bg-slate-900 border-2 border-white/5 rounded-[3rem] lg:rounded-[5rem] shadow-2xl hover:border-indigo-500 hover:scale-105 transition-all text-center">
                   <span className="text-6xl lg:text-8xl mb-4 lg:mb-8 block">🛒</span>
                   <p className="text-2xl lg:text-4xl font-black uppercase tracking-tight italic">Direct Shop</p>
                </button>
             </div>
          </div>
        )}

        {(step === 'regular_shop' || step === 'bundle_detail' || step === 'bundle_list') && (
           <div className="h-full flex flex-col lg:flex-row overflow-hidden relative">
             
             {/* Desktop Side Categories */}
             <aside className="w-80 bg-slate-900 border-r border-white/5 p-10 hidden lg:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.4em] mb-12 italic">Department</h3>
                <div className="space-y-3">
                   {['All', ...CATEGORIES].map(cat => (
                     <button key={cat} onClick={() => { setSelectedCat(cat); updateRecommendations('category', cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`w-full text-left font-black text-lg py-4 px-6 rounded-2xl transition-all ${selectedCat === cat ? 'bg-indigo-600 italic' : 'hover:bg-white/5'}`}>
                        {cat}
                     </button>
                   ))}
                </div>
             </aside>

             {/* Main Content Area */}
             <section className="flex-1 flex flex-col overflow-hidden bg-slate-950">
                {/* Mobile Categories Scroll */}
                <div className="lg:hidden flex overflow-x-auto p-4 space-x-2 bg-slate-900 border-b border-white/5 no-scrollbar sticky top-0 z-30">
                  {['All', ...CATEGORIES].map(cat => (
                    <button key={cat} onClick={() => { setSelectedCat(cat); updateRecommendations('category', cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`whitespace-nowrap px-6 py-2 rounded-full font-black text-[10px] uppercase tracking-widest transition-all ${selectedCat === cat ? 'bg-indigo-600' : 'bg-white/5'}`}>
                      {cat}
                    </button>
                  ))}
                </div>

                {/* AI Smart Shelf - Mobile Version */}
                <div className="2xl:hidden bg-indigo-900/10 border-b border-indigo-500/10 p-4 lg:p-6 overflow-x-auto no-scrollbar flex items-center space-x-4">
                  <div className="flex-shrink-0 flex items-center space-x-2">
                    <div className={`w-2 h-2 rounded-full ${isThinking ? 'bg-amber-500 animate-pulse' : 'bg-indigo-500'}`}></div>
                    <span className="text-[8px] lg:text-[10px] font-black text-indigo-400 uppercase tracking-widest italic whitespace-nowrap">AI Recs</span>
                  </div>
                  <div className="flex space-x-4">
                    {recommendations.length > 0 ? recommendations.map(p => (
                      <div key={p.id} onClick={() => addToCart(p)} className="flex-shrink-0 bg-slate-900/80 p-3 rounded-2xl border border-indigo-500/20 flex items-center space-x-3 hover:bg-indigo-600/20 transition-colors cursor-pointer min-w-[180px]">
                        <img src={p.image} className="w-8 h-8 lg:w-10 lg:h-10 rounded-lg object-cover" alt={p.name} />
                        <div className="flex-1 overflow-hidden">
                          <p className="text-[9px] font-black uppercase truncate italic">{p.name}</p>
                          <p className="text-[8px] text-indigo-400 font-bold">₹{p.price}</p>
                        </div>
                        <span className="text-indigo-400 font-black">+</span>
                      </div>
                    )) : (
                      <span className="text-[8px] uppercase font-black text-slate-600 italic">Analyzing current context...</span>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 lg:p-12 no-scrollbar">
                   <h2 className="text-2xl lg:text-5xl font-black italic uppercase tracking-tighter mb-6 lg:mb-12 leading-none">
                     {step === 'bundle_list' ? 'Bundles' : (step === 'bundle_detail' ? activeBundle?.name : `Store: ${selectedCat}`)}
                   </h2>

                   {step === 'bundle_list' ? (
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-8">
                         {BUNDLES.map(b => (
                           <button key={b.id} onClick={() => {setActiveBundle(b); setStep('bundle_detail'); updateRecommendations('bundle', b.name);}} className="bg-slate-900 p-6 lg:p-10 rounded-2xl lg:rounded-[3rem] border border-white/5 hover:border-indigo-500 transition-all text-center group">
                              <span className="text-3xl lg:text-6xl mb-2 lg:mb-4 block group-hover:scale-110 transition-transform">{b.icon}</span>
                              <h4 className="text-[10px] lg:text-xl font-black italic uppercase mb-1 leading-tight">{b.name}</h4>
                              <p className="text-slate-500 text-[8px] lg:text-xs font-bold italic hidden lg:block">{b.description}</p>
                           </button>
                         ))}
                      </div>
                   ) : (
                     <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 lg:gap-8">
                        {filteredProducts.map(p => {
                          const qty = cart.find(i => i.id === p.id)?.quantity || 0;
                          return (
                            <div key={p.id} className="bg-slate-900/40 p-3 lg:p-6 rounded-[1.5rem] lg:rounded-[3rem] border border-white/5 hover:border-indigo-500 transition-all flex flex-col group relative">
                               <div className="aspect-square rounded-[1rem] lg:rounded-[2rem] overflow-hidden bg-slate-800 mb-3 lg:mb-6 relative">
                                  <img src={p.image} className="w-full h-full object-cover opacity-80 group-hover:scale-110 transition-transform duration-700" alt={p.name} />
                                  {qty > 0 && <div className="absolute top-2 right-2 lg:top-3 lg:right-3 bg-indigo-600 w-6 h-6 lg:w-10 lg:h-10 rounded-lg lg:rounded-xl flex items-center justify-center font-black text-[8px] lg:text-sm border border-slate-950">{qty}</div>}
                               </div>
                               <h4 className="text-[10px] lg:text-lg font-black italic uppercase leading-tight mb-1 truncate">{p.name}</h4>
                               <div className="flex justify-between items-center mb-3 lg:mb-4 text-[8px] lg:text-xs">
                                  <p className="text-indigo-400 font-black">₹{p.price}</p>
                                  <span className="text-slate-500 uppercase italic hidden sm:block">Aisle {p.aisle}</span>
                               </div>
                               <button onClick={() => addToCart(p)} className="w-full py-2 lg:py-4 bg-indigo-600 rounded-lg lg:rounded-2xl font-black text-[8px] lg:text-[10px] uppercase shadow-xl italic">Add to Basket</button>
                            </div>
                          );
                        })}
                     </div>
                   )}
                </div>
             </section>

             {/* Desktop AI Smart Shelf - 2XL screens only */}
             <aside className="w-80 lg:w-96 bg-slate-900 border-x border-white/5 p-10 hidden 2xl:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <div className="flex items-center space-x-3 mb-10">
                   <div className={`w-3 h-3 rounded-full ${isThinking ? 'bg-amber-500 animate-pulse' : 'bg-indigo-500'}`}></div>
                   <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.4em] italic">AI SMART SHELF</h3>
                </div>
                
                <div className="flex-1 space-y-6">
                   {apiError ? (
                     <div className="bg-rose-900/20 border border-rose-500/20 p-6 rounded-[2rem] text-center">
                        <p className="text-rose-400 text-[10px] font-bold uppercase tracking-widest leading-relaxed">{apiError}</p>
                     </div>
                   ) : isThinking ? (
                     <div className="space-y-4 animate-pulse">
                        {[1, 2, 3].map(n => <div key={n} className="h-32 bg-slate-950/50 rounded-3xl border border-white/5"></div>)}
                     </div>
                   ) : recommendations.length === 0 ? (
                     <div className="text-center py-20 opacity-20 italic font-black text-xs uppercase tracking-widest px-10 leading-relaxed">System monitoring basket...</div>
                   ) : recommendations.map(p => (
                     <div key={p.id} className="bg-slate-950 p-6 rounded-[2.5rem] border border-indigo-500/20 hover:border-indigo-500 transition-all flex flex-col group">
                        <div className="flex items-center space-x-5 mb-4">
                           <img src={p.image} className="w-16 h-16 rounded-2xl object-cover bg-slate-800" alt={p.name} />
                           <div className="flex-1">
                              <p className="font-black text-sm uppercase italic leading-tight mb-1">{p.name}</p>
                              <p className="text-xs text-indigo-400 font-bold">₹{p.price}</p>
                           </div>
                        </div>
                        <div className="bg-indigo-600/10 p-4 rounded-2xl mb-4">
                           <p className="text-[10px] text-slate-400 italic leading-relaxed">"{p.aiReason}"</p>
                        </div>
                        <button onClick={() => addToCart(p)} className="w-full py-3 bg-indigo-600 rounded-xl font-black text-[10px] uppercase shadow-lg">Quick Add</button>
                     </div>
                   ))}
                </div>
             </aside>

             {/* Desktop Side Basket - XL screens only */}
             <aside className="w-96 bg-slate-900 border-l border-white/5 p-10 hidden xl:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <h3 className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.4em] mb-12 italic">Live Basket</h3>
                <div className="flex-1 space-y-5">
                   {cart.length === 0 ? (
                     <div className="text-center py-20 opacity-20 italic font-black text-xs uppercase tracking-widest">Load Empty</div>
                   ) : cart.map(item => (
                     <div key={item.id} className="flex items-center space-x-5 p-5 bg-slate-950 rounded-[2rem] border border-white/5">
                        <img src={item.image} className="w-14 h-14 rounded-xl object-cover" alt={item.name} />
                        <div className="flex-1">
                           <p className="font-black text-xs uppercase italic mb-1 leading-tight">{item.name}</p>
                           <p className="text-[10px] text-indigo-400 font-bold">₹{item.price} × {item.quantity}</p>
                        </div>
                        <button onClick={() => removeFromCart(item.id)} className="text-slate-700 hover:text-rose-500 text-xl font-black transition-colors">×</button>
                     </div>
                   ))}
                </div>
                <div className="mt-10 bg-indigo-600 p-10 rounded-[4rem] shadow-4xl text-center space-y-6 flex-shrink-0">
                   <p className="text-4xl font-black italic tracking-tighter">₹{subtotal}</p>
                   <button onClick={() => setStep('cart_review')} disabled={cart.length === 0} className="w-full py-5 bg-white text-indigo-600 rounded-[2.5rem] font-black text-[10px] uppercase shadow-2xl disabled:opacity-50 italic">Settle Load</button>
                </div>
             </aside>

             {/* Mobile Persistent Cart Bar */}
             {cart.length > 0 && (
               <div className="xl:hidden fixed bottom-0 left-0 right-0 bg-indigo-600 p-4 flex items-center justify-between z-40 animate-in slide-in-from-bottom-full border-t border-white/10">
                 <div className="flex items-center space-x-3">
                   <div className="bg-white/20 px-3 py-1 rounded-full text-[10px] font-black italic">
                     {cart.length} ITEMS
                   </div>
                   <p className="text-xl font-black italic tracking-tighter">₹{subtotal}</p>
                 </div>
                 <button onClick={() => setStep('cart_review')} className="bg-white text-indigo-600 px-8 py-2 rounded-full font-black text-[10px] uppercase italic">Settle</button>
               </div>
             )}
           </div>
        )}

        {step === 'cart_review' && (
          <div className="h-full flex flex-col p-6 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
             <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter mb-8 lg:mb-20 text-center leading-none">Settlement <br/><span className="text-indigo-400">Review</span></h2>
             <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 max-w-7xl mx-auto w-full">
                <div className="lg:col-span-8 space-y-4 lg:space-y-6">
                   {cart.map(item => (
                     <div key={item.id} className="bg-slate-900/50 p-6 lg:p-10 rounded-3xl lg:rounded-[4rem] border border-white/5 flex items-center justify-between">
                        <div className="flex items-center space-x-6 lg:space-x-10 overflow-hidden">
                           <img src={item.image} className="w-16 h-16 lg:w-24 lg:h-24 rounded-2xl lg:rounded-3xl object-cover bg-slate-800 shadow-xl" alt={item.name} />
                           <div className="overflow-hidden">
                              <p className="text-sm lg:text-2xl font-black italic uppercase mb-1 leading-tight truncate">{item.name}</p>
                              <p className="text-indigo-400 font-black text-xs lg:text-base">₹{item.price} <span className="text-slate-500 ml-2">× {item.quantity}</span></p>
                              <p className="text-[8px] lg:text-[10px] text-slate-500 font-bold uppercase mt-2 italic">Aisle {item.aisle} • Rack {item.rack}</p>
                           </div>
                        </div>
                        <p className="text-lg lg:text-3xl font-black italic whitespace-nowrap">₹{item.price * item.quantity}</p>
                     </div>
                   ))}
                </div>
                <div className="lg:col-span-4">
                   <div className="bg-indigo-600 p-8 lg:p-16 rounded-[2.5rem] lg:rounded-[5rem] shadow-4xl space-y-8 sticky top-10 border border-white/10">
                      <div className="space-y-4 lg:space-y-6">
                         <div className="flex justify-between font-black text-[10px] opacity-60 uppercase tracking-widest"><span>Gross Load</span><span>₹{subtotal}</span></div>
                         <div className="flex justify-between items-end border-t border-white/20 pt-8 lg:pt-10">
                            <span className="text-sm lg:text-2xl font-black opacity-60 uppercase italic leading-none">Net <br/>Payable</span>
                            <span className="text-4xl lg:text-7xl font-black italic tracking-tighter">₹{finalTotal.toFixed(0)}</span>
                         </div>
                      </div>
                      <button onClick={() => setStep('store_map')} className="w-full py-6 lg:py-8 bg-white text-indigo-600 rounded-3xl lg:rounded-[2.5rem] font-black text-lg lg:text-2xl uppercase italic shadow-2xl">Settle & Map</button>
                   </div>
                </div>
             </div>
          </div>
        )}

        {step === 'store_map' && (
          <div className="h-full flex flex-col items-center justify-center p-6 lg:p-20 text-center bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="w-full max-w-6xl space-y-12 lg:space-y-16 py-10">
                <div>
                   <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter">Pickup Plan</h2>
                   <p className="text-slate-500 font-black uppercase tracking-[0.2em] lg:tracking-[0.4em] text-[8px] lg:text-[10px] mt-4 italic">Mandatory locations for collection.</p>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-8">
                   {cart.map(i => (
                     <div key={i.id} className="bg-slate-900 p-6 lg:p-10 rounded-3xl border-2 border-indigo-500/10 hover:border-indigo-500 transition-all group flex flex-col items-center">
                        <div className="w-12 h-12 lg:w-20 lg:h-20 rounded-full bg-slate-800 mb-4 lg:mb-6 overflow-hidden border border-white/5">
                            <img src={i.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform" alt={i.name} />
                        </div>
                        <p className="font-black text-[10px] lg:text-lg italic uppercase leading-tight mb-4 lg:mb-8 lg:h-12 flex items-center text-center">{i.name}</p>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 w-full">
                           <div className="bg-indigo-600/20 text-indigo-400 py-2 lg:py-3 rounded-lg lg:rounded-2xl text-[8px] lg:text-[10px] font-black border border-indigo-500/10 italic">AISLE {i.aisle}</div>
                           <div className="bg-amber-600/20 text-amber-400 py-2 lg:py-3 rounded-lg lg:rounded-2xl text-[8px] lg:text-[10px] font-black border border-amber-500/10 italic">RACK {i.rack}</div>
                        </div>
                     </div>
                   ))}
                </div>
                <button onClick={() => setStep('thank_you')} className="px-16 lg:px-24 py-6 lg:py-8 bg-indigo-600 rounded-3xl lg:rounded-[3rem] font-black text-xl lg:text-2xl uppercase italic shadow-4xl hover:scale-105 transition-all">Finish Session</button>
             </div>
          </div>
        )}

        {step === 'thank_you' && (
           <div className="h-full flex flex-col items-center justify-center p-10 lg:p-20 text-center bg-slate-950">
              <div className="w-32 h-32 lg:w-56 lg:h-56 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-400 text-6xl lg:text-9xl mb-8 lg:mb-12 border border-emerald-500/20 animate-pulse font-black">✓</div>
              <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter mb-4 text-emerald-400 leading-none">Session <br/>Concluded</h2>
              <button onClick={resetSession} className="px-12 lg:px-20 py-6 lg:py-8 bg-indigo-600 rounded-2xl lg:rounded-[3rem] font-black text-xl lg:text-2xl uppercase italic shadow-4xl hover:bg-indigo-500 transition-all mt-10">New Shopper</button>
           </div>
        )}
      </main>

      {/* Floating Chatbot Overlay */}
      {isChatOpen && (
        <div className="fixed inset-0 lg:inset-auto lg:bottom-12 lg:right-12 z-[200] lg:w-[32rem] lg:h-[45rem] bg-slate-900 lg:rounded-[4rem] shadow-4xl border border-white/10 flex flex-col animate-in slide-in-from-bottom-24 overflow-hidden">
           <div className="bg-indigo-600 p-8 lg:p-10 text-white flex justify-between items-center shadow-lg">
              <h4 className="font-black text-xl lg:text-2xl italic tracking-tighter uppercase leading-none">FEHMART <br/>CONCIERGE</h4>
              <button onClick={() => setIsChatOpen(false)} className="text-3xl lg:text-4xl font-black opacity-60 hover:opacity-100 transition">×</button>
           </div>
           <div className="flex-1 overflow-y-auto p-6 lg:p-10 space-y-6 lg:space-y-8 bg-slate-950/50 no-scrollbar">
              {chatLog.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[90%] lg:max-w-[85%] p-5 lg:p-7 rounded-[1.5rem] lg:rounded-[3rem] text-[10px] lg:text-sm font-bold shadow-2xl ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 rounded-tl-none border border-white/5'}`}>{m.text}</div>
                </div>
              ))}
           </div>
           <form onSubmit={handleChat} className="p-4 lg:p-8 bg-slate-900 border-t border-white/5 flex items-center space-x-3 lg:space-x-4">
              <input type="text" className="flex-1 bg-slate-950 border-none rounded-full text-xs lg:text-sm py-4 lg:py-5 px-6 lg:px-8 font-bold focus:ring-4 focus:ring-indigo-500/10 outline-none placeholder:text-slate-800" placeholder="Type query..." value={chatInput} onChange={e => setChatInput(e.target.value)} />
              <button type="submit" className="p-4 lg:p-5 bg-indigo-600 text-white rounded-full shadow-xl hover:scale-110 active:scale-90 transition-all"><svg className="w-5 h-5 lg:w-6 lg:h-6 rotate-90" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg></button>
           </form>
        </div>
      )}

      {/* Floating Action Button */}
      <button onClick={() => setIsChatOpen(!isChatOpen)} className="fixed bottom-6 right-6 lg:bottom-10 lg:right-10 w-14 h-14 lg:w-20 lg:h-20 bg-indigo-600 rounded-full lg:rounded-[2.5rem] shadow-4xl z-[150] flex items-center justify-center hover:scale-110 active:scale-90 transition-all border-4 lg:border-[6px] border-slate-950 group">
         {isChatOpen ? <span className="text-2xl lg:text-4xl font-black italic">×</span> : <div className="text-2xl lg:text-4xl group-hover:rotate-12 transition-transform">🤖</div>}
      </button>

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .shadow-4xl { box-shadow: 0 50px 100px -20px rgba(0,0,0,0.8); }
        input[type="text"]:focus { box-shadow: 0 0 0 4px rgba(79, 70, 229, 0.1); }
      `}</style>
    </div>
  );
};

export default App;
