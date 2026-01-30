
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
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [locatorQuery, setLocatorQuery] = useState('');
  
  const isRequestingRecs = useRef(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Intelligence states
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [recTitle, setRecTitle] = useState('Trending Now');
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
    setChatLog([{ role: 'model', text: 'Hi! I am your SmartCart Assistant. Ask me about any product to see its location.' }]);
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatLog, isChatLoading]);

  // Bundle Detection Logic
  const detectedBundles = useMemo(() => {
    return BUNDLES.filter(bundle => {
      return bundle.items.every(bi => cart.some(ci => ci.id === bi.productId));
    });
  }, [cart]);

  const bundleSavings = useMemo(() => {
    let savings = 0;
    detectedBundles.forEach(bundle => {
      const bundleTotalRaw = bundle.items.reduce((sum, bi) => {
        const item = PRODUCTS.find(p => p.id === bi.productId);
        return sum + (item?.price || 0);
      }, 0);
      // Apply 15% discount for completed bundles
      savings += bundleTotalRaw * 0.15;
    });
    return Math.floor(savings);
  }, [detectedBundles]);

  const updateRecommendations = async (contextType: 'category' | 'cart' | 'bundle', contextValue?: string) => {
    if (isRequestingRecs.current) return;
    
    isRequestingRecs.current = true;
    setIsThinking(true);
    setApiError(null);
    
    try {
      let results = [];
      if (contextType === 'category' && contextValue && contextValue !== 'All') {
        setRecTitle(`Top in ${contextValue}`);
        results = await gemini.getCategoryRecommendations(contextValue, PRODUCTS);
      } else if (contextType === 'bundle' && contextValue) {
        setRecTitle(`Goes with ${contextValue}`);
        results = await gemini.getFrequentlyBoughtTogether([contextValue], PRODUCTS);
      } else if (cart.length > 0) {
        setRecTitle('Frequently Bought Together');
        results = await gemini.getFrequentlyBoughtTogether(cart.map(i => i.name), PRODUCTS);
      } else {
        setRecTitle('Trending Products');
        results = await gemini.getTrendingRecommendations(PRODUCTS);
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
      }).filter(Boolean).slice(0, 6);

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
      if (step === 'regular_shop' || step === 'bundle_detail' || step === 'bundle_list') {
        updateRecommendations(cart.length > 0 ? 'cart' : 'category', selectedCat);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [cart.length, step, selectedCat]);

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

  const addEntireBundle = (bundle: Bundle) => {
    bundle.items.forEach(bi => {
      const product = PRODUCTS.find(p => p.id === bi.productId);
      if (product) {
        setCart(prev => {
           const existing = prev.find(i => i.id === product.id);
           if (existing) return prev; 
           const newCart = [...prev, { ...product, quantity: 1 }];
           if (!user) db.saveGuestData(newCart);
           return newCart;
        });
      }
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
  const netTotal = Math.max(0, subtotal - bundleSavings);
  const finalTotal = netTotal > 1000 ? netTotal * 0.95 : netTotal;

  const handleChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput) return;
    const msg = chatInput;
    setChatInput('');
    setChatLog(prev => [...prev, { role: 'user', text: msg }]);
    setIsChatLoading(true);
    try {
      const resp = await gemini.getChatResponse(msg, `Context: ${step}. Cart size: ${cart.length}`);
      setChatLog(prev => [...prev, { role: 'model', text: resp.text, products: resp.products }]);
    } catch (err) {
      setChatLog(prev => [...prev, { role: 'model', text: "I'm having trouble connecting right now. Please try again." }]);
    } finally {
      setIsChatLoading(false);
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
    setLocatorQuery('');
  };

  const filteredProducts = useMemo(() => {
    if (step === 'bundle_detail' && activeBundle) {
      return PRODUCTS.filter(p => activeBundle.items.some(bi => bi.productId === p.id));
    }
    if (step === 'product_locator') {
      if (!locatorQuery) return [];
      const q = locatorQuery.toLowerCase();
      return PRODUCTS.filter(p => 
        p.name.toLowerCase().includes(q) || 
        p.category.toLowerCase().includes(q) ||
        p.aisle.toLowerCase() === q
      );
    }
    if (selectedCat === 'All') return PRODUCTS;
    return PRODUCTS.filter(p => p.category === selectedCat);
  }, [selectedCat, step, activeBundle, locatorQuery]);

  const bundleEconomics = useMemo(() => {
    if (!activeBundle) return { individualTotal: 0, bundlePrice: 0, savings: 0 };
    const items = PRODUCTS.filter(p => activeBundle.items.some(bi => bi.productId === p.id));
    const individualTotal = items.reduce((sum, p) => sum + p.price, 0);
    const bundlePrice = Math.floor(individualTotal * 0.85);
    return { individualTotal, bundlePrice, savings: individualTotal - bundlePrice };
  }, [activeBundle]);

  const BackButton = ({ to, label = "Back" }: { to: AppStep, label?: string }) => (
    <button 
      onClick={() => setStep(to)} 
      className="flex items-center space-x-2 px-4 py-2 bg-white/5 border border-white/10 rounded-full text-[10px] font-black uppercase italic tracking-widest hover:bg-white/10 transition mb-6"
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M15 19l-7-7 7-7" strokeWidth={2.5}/></svg>
      <span>{label}</span>
    </button>
  );

  return (
    <div className="h-screen w-screen bg-slate-950 font-lexend text-white flex flex-col relative overflow-hidden">
      
      {step !== 'start' && step !== 'admin_dashboard' && (
        <nav className="h-16 lg:h-20 bg-slate-900 border-b border-white/5 px-4 lg:px-10 flex items-center justify-between flex-shrink-0 z-50 shadow-2xl">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setStep('mode_select')}>
            <div className="w-8 h-8 lg:w-10 lg:h-10 bg-indigo-600 rounded-lg lg:rounded-xl flex items-center justify-center font-black italic">S</div>
            <h1 className="text-lg lg:text-xl font-black italic tracking-tighter">SMARTCART</h1>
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
            <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1534452203293-494d7ddbf7e0?auto=format&fit=crop&q=80&w=2000')] opacity-10 bg-cover bg-center"></div>
            <div className="relative z-10 space-y-8 lg:space-y-12 max-w-4xl">
               <h1 className="text-4xl lg:text-8xl font-black italic uppercase tracking-tighter leading-none">SmartCart <br/><span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-emerald-400">INTELLIGENCE</span></h1>
               <div className="flex flex-col sm:flex-row justify-center gap-4 lg:gap-6">
                  <button onClick={() => setStep('login_gate')} className="px-10 lg:px-16 py-6 lg:py-8 bg-indigo-600 rounded-3xl lg:rounded-[2.5rem] font-black text-xl lg:text-2xl shadow-4xl hover:scale-105 active:scale-95 transition-all italic uppercase">Start Shopping</button>
                  <button onClick={() => setShowHelp(true)} className="px-6 lg:px-10 py-4 lg:py-8 bg-white/5 border border-white/10 rounded-3xl lg:rounded-[2.5rem] font-black text-[10px] uppercase tracking-widest hover:bg-white/10 transition-all">Guide</button>
               </div>
               <button onClick={() => { setStep('admin_login'); setError(''); }} className="block mx-auto text-[8px] lg:text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition mt-4 lg:mt-8">Manager Terminal</button>
            </div>
          </div>
        )}

        {step === 'admin_login' && (
           <div className="h-full flex items-center justify-center p-4 lg:p-10">
             <div className="bg-slate-900 p-8 lg:p-16 rounded-[2rem] lg:rounded-[4rem] w-full max-w-md border border-white/10 shadow-4xl text-center">
                <BackButton to="start" label="Home" />
                <h3 className="text-2xl lg:text-3xl font-black italic mb-6 lg:mb-8 uppercase text-indigo-400">Admin Login</h3>
                <input type="text" placeholder="Enter 'admin'" className="w-full bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-xl lg:rounded-2xl py-4 lg:py-6 px-6 lg:px-8 font-bold text-lg lg:text-xl outline-none mb-4 lg:mb-6 text-center" value={loginId} onChange={e => setLoginId(e.target.value)} />
                {error && <p className="text-rose-500 font-bold text-[10px] mb-4">{error}</p>}
                <button onClick={() => handleLogin(true)} className="w-full py-4 lg:py-6 bg-rose-600 rounded-xl lg:rounded-2xl font-black text-lg lg:text-xl hover:bg-rose-500 shadow-xl transition-all uppercase italic">Access Terminal</button>
             </div>
          </div>
        )}

        {step === 'login_gate' && (
          <div className="h-full flex flex-col items-center justify-center p-4 lg:p-10">
             <div className="mb-10 w-full max-w-6xl">
                <BackButton to="start" label="Return Home" />
             </div>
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
                <BackButton to="login_gate" />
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
                <BackButton to="login_gate" />
                <h2 className="text-2xl lg:text-4xl font-black italic text-center mb-6 lg:mb-10 uppercase text-indigo-400">Enrollment</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 mb-6 lg:mb-8">
                   <input type="text" placeholder="Name" className="bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-xl py-3 lg:py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, name: e.target.value})}/>
                   <input type="email" placeholder="Email" className="bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-xl py-3 lg:py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, email: e.target.value})}/>
                </div>
                <button onClick={handleRegister} className="w-full py-4 lg:py-6 bg-indigo-600 rounded-2xl lg:rounded-3xl font-black text-lg lg:text-xl hover:bg-indigo-500 transition-all uppercase italic">Join SmartCart</button>
             </div>
          </div>
        )}

        {step === 'mode_select' && (
          <div className="h-full flex flex-col items-center justify-center gap-8 lg:gap-16 p-4 lg:p-8">
             <div className="w-full max-w-6xl flex justify-start">
               <button onClick={resetSession} className="flex items-center space-x-2 text-slate-500 hover:text-white transition uppercase font-black text-[10px] italic">
                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" strokeWidth={2.5}/></svg>
                 <span>Exit Session</span>
               </button>
             </div>
             <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter text-center leading-none">Intelligence <br/><span className="text-indigo-400">Context</span></h2>
             <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-10 w-full max-w-6xl">
                <button onClick={() => setStep('bundle_list')} className="group p-8 lg:p-12 bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-[3rem] lg:rounded-[5rem] shadow-4xl hover:scale-105 transition-all text-center">
                   <span className="text-5xl lg:text-7xl mb-4 block">🎁</span>
                   <p className="text-xl lg:text-3xl font-black uppercase tracking-tight italic">Bundles</p>
                </button>
                <button onClick={() => setStep('regular_shop')} className="group p-8 lg:p-12 bg-slate-900 border-2 border-white/5 rounded-[3rem] lg:rounded-[5rem] shadow-2xl hover:border-indigo-500 hover:scale-105 transition-all text-center">
                   <span className="text-5xl lg:text-7xl mb-4 block">🛒</span>
                   <p className="text-xl lg:text-3xl font-black uppercase tracking-tight italic">Direct Shop</p>
                </button>
                <button onClick={() => setStep('product_locator')} className="group p-8 lg:p-12 bg-gradient-to-br from-emerald-600 to-emerald-800 rounded-[3rem] lg:rounded-[5rem] shadow-4xl hover:scale-105 transition-all text-center">
                   <span className="text-5xl lg:text-7xl mb-4 block">📍</span>
                   <p className="text-xl lg:text-3xl font-black uppercase tracking-tight italic">Locator</p>
                </button>
             </div>
          </div>
        )}

        {(step === 'regular_shop' || step === 'bundle_detail' || step === 'bundle_list') && (
           <div className="h-full flex flex-col lg:flex-row overflow-hidden relative">
             
             {/* Desktop Side Categories */}
             <aside className="w-80 bg-slate-900 border-r border-white/5 p-10 hidden lg:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <div className="mb-8">
                  <BackButton to="mode_select" label="Hub" />
                </div>
                <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.4em] mb-12 italic">Department</h3>
                <div className="space-y-3">
                   {['All', ...CATEGORIES].map(cat => (
                     <button key={cat} onClick={() => { setSelectedCat(cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`w-full text-left font-black text-lg py-4 px-6 rounded-2xl transition-all ${selectedCat === cat ? 'bg-indigo-600 italic' : 'hover:bg-white/5'}`}>
                        {cat}
                     </button>
                   ))}
                </div>
             </aside>

             {/* Main Content Area */}
             <section className="flex-1 flex flex-col overflow-hidden bg-slate-950">
                {/* Mobile Categories Scroll */}
                <div className="lg:hidden flex overflow-x-auto p-4 space-x-2 bg-slate-900 border-b border-white/5 no-scrollbar sticky top-0 z-30">
                  <button onClick={() => setStep('mode_select')} className="px-4 py-2 bg-white/10 rounded-full font-black text-[10px] uppercase italic tracking-widest">Hub</button>
                  {['All', ...CATEGORIES].map(cat => (
                    <button key={cat} onClick={() => { setSelectedCat(cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`whitespace-nowrap px-6 py-2 rounded-full font-black text-[10px] uppercase tracking-widest transition-all ${selectedCat === cat ? 'bg-indigo-600' : 'bg-white/5'}`}>
                      {cat}
                    </button>
                  ))}
                </div>

                {/* AI SMART SHELF - Dynamic Recommendations */}
                <div className="bg-indigo-900/10 border-b border-indigo-500/10 p-4 lg:p-6 overflow-hidden">
                   <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                         <div className={`w-3 h-3 rounded-full ${isThinking ? 'bg-amber-500 animate-pulse shadow-[0_0_10px_rgba(245,158,11,0.5)]' : 'bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]'}`}></div>
                         <h3 className="text-[10px] lg:text-xs font-black text-indigo-400 uppercase tracking-widest italic">{recTitle}</h3>
                      </div>
                      {isThinking && <span className="text-[8px] font-black uppercase text-indigo-400/50 animate-pulse italic">Gemini is thinking...</span>}
                   </div>
                   <div className="flex overflow-x-auto space-x-4 lg:space-x-6 no-scrollbar pb-2">
                      {recommendations.length > 0 ? (
                        recommendations.map(p => (
                          <div key={p.id} className="flex-shrink-0 w-48 lg:w-64 bg-slate-900 border border-indigo-500/20 p-4 rounded-3xl group hover:border-indigo-500 transition-all flex flex-col animate-in slide-in-from-right-10">
                             <div className="flex items-center space-x-3 mb-3">
                                <img src={p.image} className="w-10 h-10 lg:w-14 lg:h-14 rounded-xl object-cover" alt={p.name} />
                                <div className="flex-1 overflow-hidden">
                                   <p className="font-black text-[10px] lg:text-sm italic uppercase truncate leading-tight mb-1">{p.name}</p>
                                   <p className="text-indigo-400 font-bold text-[10px]">₹{p.price}</p>
                                </div>
                             </div>
                             <p className="text-[8px] lg:text-[10px] text-slate-500 italic mb-4 line-clamp-2">"{p.aiReason}"</p>
                             <button onClick={() => addToCart(p)} className="w-full py-2 bg-indigo-600 rounded-xl font-black text-[8px] lg:text-[10px] uppercase tracking-wider shadow-lg hover:scale-105 active:scale-95 transition-all">Quick Add</button>
                          </div>
                        ))
                      ) : !isThinking && (
                        <div className="w-full py-4 text-center opacity-20 font-black italic text-sm uppercase tracking-widest">Awaiting interaction...</div>
                      )}
                      {isThinking && (
                        <div className="flex space-x-4 animate-pulse">
                           {[1, 2, 3].map(n => (
                             <div key={n} className="flex-shrink-0 w-48 lg:w-64 h-32 bg-slate-900/50 rounded-3xl border border-white/5"></div>
                           ))}
                        </div>
                      )}
                   </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 lg:p-12 no-scrollbar">
                   <div className="flex justify-between items-center mb-6 lg:mb-12">
                      <h2 className="text-2xl lg:text-5xl font-black italic uppercase tracking-tighter leading-none">
                        {step === 'bundle_list' ? 'Bundles' : (step === 'bundle_detail' ? activeBundle?.name : `Store: ${selectedCat}`)}
                      </h2>
                      {step === 'bundle_detail' ? (
                        <button onClick={() => setStep('bundle_list')} className="px-6 py-2 bg-white/5 border border-white/10 rounded-full text-[10px] font-black uppercase italic tracking-widest hover:bg-white/10 transition">All Bundles</button>
                      ) : step === 'bundle_list' ? (
                        <button onClick={() => setStep('mode_select')} className="px-6 py-2 bg-white/5 border border-white/10 rounded-full text-[10px] font-black uppercase italic tracking-widest hover:bg-white/10 transition">Return to Hub</button>
                      ) : null}
                   </div>

                   {step === 'bundle_list' ? (
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-8">
                         {BUNDLES.map(b => (
                           <button key={b.id} onClick={() => {setActiveBundle(b); setStep('bundle_detail');}} className="bg-slate-900 p-6 lg:p-10 rounded-2xl lg:rounded-[3rem] border border-white/5 hover:border-indigo-500 transition-all text-center group relative overflow-hidden">
                              {detectedBundles.some(db => db.id === b.id) && <div className="absolute top-4 right-4 bg-emerald-600 text-[8px] font-black px-2 py-1 rounded-full animate-bounce">APPLIED</div>}
                              <span className="text-3xl lg:text-6xl mb-2 lg:mb-4 block group-hover:scale-110 transition-transform">{b.icon}</span>
                              <h4 className="text-[10px] lg:text-xl font-black italic uppercase mb-1 leading-tight">{b.name}</h4>
                              <p className="text-slate-500 text-[8px] lg:text-xs font-bold italic hidden lg:block">{b.description}</p>
                           </button>
                         ))}
                      </div>
                   ) : step === 'bundle_detail' && activeBundle ? (
                     <div className="space-y-12">
                        {/* Bundle Economics Card */}
                        <div className="bg-gradient-to-br from-indigo-600 to-indigo-900 p-8 lg:p-12 rounded-[3rem] lg:rounded-[4rem] shadow-4xl flex flex-col md:flex-row items-center justify-between gap-10 border border-white/10">
                           <div className="flex-1 space-y-6 text-center md:text-left">
                              <div>
                                <p className="text-indigo-200 text-[10px] font-black uppercase tracking-[0.4em] mb-2 italic">Smart Bundle Pricing</p>
                                <h3 className="text-3xl lg:text-6xl font-black italic uppercase tracking-tighter leading-none">{activeBundle.name}</h3>
                              </div>
                              <div className="flex flex-wrap justify-center md:justify-start gap-6 lg:gap-10">
                                 <div>
                                    <p className="text-indigo-200/60 text-[10px] font-black uppercase italic mb-1">Individual Rate</p>
                                    <p className="text-2xl lg:text-4xl font-black text-indigo-100 line-through decoration-rose-500 decoration-4">₹{bundleEconomics.individualTotal}</p>
                                 </div>
                                 <div>
                                    <p className="text-emerald-300 text-[10px] font-black uppercase italic mb-1">Bundle Special</p>
                                    <p className="text-3xl lg:text-6xl font-black italic tracking-tighter text-white">₹{bundleEconomics.bundlePrice}</p>
                                 </div>
                                 <div className="bg-emerald-500/20 px-6 py-4 rounded-3xl border border-emerald-500/20 text-center animate-pulse">
                                    <p className="text-emerald-400 text-[10px] font-black uppercase italic">Saving</p>
                                    <p className="text-2xl lg:text-3xl font-black italic text-emerald-400">₹{bundleEconomics.savings}</p>
                                 </div>
                              </div>
                           </div>
                           <button onClick={() => addEntireBundle(activeBundle)} className="w-full md:w-auto px-12 lg:px-20 py-6 lg:py-8 bg-white text-indigo-600 rounded-[2rem] lg:rounded-[3rem] font-black text-lg lg:text-2xl uppercase italic shadow-4xl hover:scale-105 transition-all">Add Entire Bundle</button>
                        </div>

                        {/* Bundle Item List */}
                        <div className="space-y-6 pb-20">
                           <div className="flex items-center space-x-4 mb-4">
                              <div className="h-px flex-1 bg-white/5"></div>
                              <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest italic whitespace-nowrap">Bundle Contents</h4>
                              <div className="h-px flex-1 bg-white/5"></div>
                           </div>
                           <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 lg:gap-8">
                              {filteredProducts.map(p => {
                                const inCart = cart.some(i => i.id === p.id);
                                return (
                                  <div key={p.id} className={`bg-slate-900/40 p-3 lg:p-6 rounded-[1.5rem] lg:rounded-[3rem] border transition-all flex flex-col group relative ${inCart ? 'border-emerald-500/30' : 'border-white/5'}`}>
                                     <div className="aspect-square rounded-[1rem] lg:rounded-[2rem] overflow-hidden bg-slate-800 mb-3 lg:mb-6 relative">
                                        <img src={p.image} className="w-full h-full object-cover opacity-80 group-hover:scale-110 transition-transform duration-700" alt={p.name} />
                                        {inCart && <div className="absolute inset-0 bg-emerald-600/10 flex items-center justify-center backdrop-blur-[2px]"><span className="bg-emerald-600 px-4 py-1 rounded-full text-[8px] font-black italic">IN BASKET</span></div>}
                                     </div>
                                     <h4 className="text-[10px] lg:text-lg font-black italic uppercase leading-tight mb-1 truncate">{p.name}</h4>
                                     <div className="flex justify-between items-center text-[10px] lg:text-base">
                                        <p className="text-indigo-400 font-black">₹{p.price}</p>
                                        <span className="text-slate-600 uppercase italic text-[8px] lg:text-[10px]">Part of {activeBundle.name}</span>
                                     </div>
                                     <div className="mt-4 p-2 bg-slate-950/50 rounded-xl border border-white/5 text-center">
                                        <p className="text-[8px] lg:text-[10px] text-slate-500 font-bold uppercase italic">Select Whole Bundle to Add</p>
                                     </div>
                                  </div>
                                );
                              })}
                           </div>
                        </div>
                     </div>
                   ) : (
                     <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 lg:gap-8 pb-32">
                        {filteredProducts.map(p => {
                          const qty = cart.find(i => i.id === p.id)?.quantity || 0;
                          const isBundleItem = detectedBundles.some(b => b.items.some(bi => bi.productId === p.id));
                          return (
                            <div key={p.id} className={`bg-slate-900/40 p-3 lg:p-6 rounded-[1.5rem] lg:rounded-[3rem] border transition-all flex flex-col group relative ${isBundleItem ? 'border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.15)] bg-emerald-500/5' : 'border-white/5 hover:border-indigo-500'}`}>
                               {isBundleItem && <div className="absolute top-4 right-4 bg-emerald-600 text-[8px] font-black px-2 py-1 rounded-full z-10">BUNDLE PART</div>}
                               <div className="aspect-square rounded-[1rem] lg:rounded-[2rem] overflow-hidden bg-slate-800 mb-3 lg:mb-6 relative">
                                  <img src={p.image} className="w-full h-full object-cover opacity-80 group-hover:scale-110 transition-transform duration-700" alt={p.name} />
                                  {qty > 0 && <div className="absolute top-2 right-2 lg:top-3 lg:right-3 bg-indigo-600 w-6 h-6 lg:w-10 lg:h-10 rounded-lg lg:rounded-xl flex items-center justify-center font-black text-[8px] lg:text-sm border border-slate-950">{qty}</div>}
                               </div>
                               <h4 className="text-[10px] lg:text-lg font-black italic uppercase leading-tight mb-1 truncate">{p.name}</h4>
                               <div className="flex justify-between items-center mb-3 lg:mb-4 text-[8px] lg:text-xs">
                                  <p className="text-indigo-400 font-black">₹{p.price}</p>
                                  <span className="text-slate-500 uppercase italic hidden sm:block">Aisle {p.aisle}</span>
                               </div>
                               <button onClick={() => addToCart(p)} className="w-full py-2 lg:py-4 bg-indigo-600 rounded-lg lg:rounded-2xl font-black text-[8px] lg:text-[10px] uppercase shadow-xl italic hover:scale-105 active:scale-95 transition-all">Add to Basket</button>
                            </div>
                          );
                        })}
                     </div>
                   )}
                </div>
             </section>

             {/* Side Basket - Enhanced with bundle highlights */}
             <aside className="w-96 bg-slate-900 border-l border-white/5 p-10 hidden xl:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <h3 className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.4em] mb-12 italic">Live Basket</h3>
                <div className="flex-1 space-y-5">
                   {cart.length === 0 ? (
                     <div className="text-center py-20 opacity-20 italic font-black text-xs uppercase tracking-widest">Load Empty</div>
                   ) : cart.map(item => {
                     const isBundleItem = detectedBundles.some(b => b.items.some(bi => bi.productId === item.id));
                     return (
                      <div key={item.id} className={`flex items-center space-x-5 p-5 bg-slate-950 rounded-[2rem] border transition-colors animate-in slide-in-from-right-4 ${isBundleItem ? 'border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.1)]' : 'border-white/5'}`}>
                         <img src={item.image} className="w-14 h-14 rounded-xl object-cover" alt={item.name} />
                         <div className="flex-1">
                            <p className="font-black text-xs uppercase italic mb-1 leading-tight">{item.name}</p>
                            <p className="text-[10px] text-indigo-400 font-bold">₹{item.price} × {item.quantity}</p>
                            {isBundleItem && <p className="text-[8px] text-emerald-500 font-black uppercase mt-1 italic tracking-widest">Bundle Applied</p>}
                         </div>
                         <button onClick={() => removeFromCart(item.id)} className="text-slate-700 hover:text-rose-500 text-xl font-black transition-colors">×</button>
                      </div>
                    )})}
                </div>

                <div className="mt-10 bg-indigo-600 p-8 lg:p-10 rounded-[4rem] shadow-4xl text-center space-y-4 flex-shrink-0">
                   {bundleSavings > 0 && (
                     <div className="bg-emerald-600 py-3 rounded-2xl animate-pulse flex flex-col">
                       <span className="text-[10px] font-black uppercase tracking-widest italic">Bundles Applied!</span>
                       <span className="text-xl font-black italic tracking-tighter">Saved ₹{bundleSavings}</span>
                     </div>
                   )}
                   <div>
                     <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1 italic">Total Payable</p>
                     <p className="text-4xl font-black italic tracking-tighter">₹{finalTotal.toFixed(0)}</p>
                   </div>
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
                   <div className="flex flex-col items-start">
                     <p className="text-xl font-black italic tracking-tighter leading-none">₹{finalTotal.toFixed(0)}</p>
                     {bundleSavings > 0 && <p className="text-[8px] font-black text-emerald-400 italic">Bundle Discount Applied</p>}
                   </div>
                 </div>
                 <button onClick={() => setStep('cart_review')} className="bg-white text-indigo-600 px-8 py-2 rounded-full font-black text-[10px] uppercase italic">Settle</button>
               </div>
             )}
           </div>
        )}

        {/* ... Rest of the Steps (cart_review, store_map, thank_you, admin) stay consistent with back buttons and existing layout ... */}
        {step === 'cart_review' && (
          <div className="h-full flex flex-col p-6 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="max-w-7xl mx-auto w-full mb-8">
                <BackButton to="mode_select" label="Keep Shopping" />
             </div>
             <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter mb-8 lg:mb-20 text-center leading-none">Settlement <br/><span className="text-indigo-400">Review</span></h2>
             <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 max-w-7xl mx-auto w-full">
                <div className="lg:col-span-8 space-y-4 lg:space-y-6">
                   {cart.map(item => {
                     const isBundleItem = detectedBundles.some(b => b.items.some(bi => bi.productId === item.id));
                     return (
                     <div key={item.id} className={`bg-slate-900/50 p-6 lg:p-10 rounded-3xl lg:rounded-[4rem] border flex items-center justify-between transition-all ${isBundleItem ? 'border-emerald-500/40 shadow-[0_0_30px_rgba(16,185,129,0.05)]' : 'border-white/5'}`}>
                        <div className="flex items-center space-x-6 lg:space-x-10 overflow-hidden">
                           <div className="relative">
                            <img src={item.image} className="w-16 h-16 lg:w-24 lg:h-24 rounded-2xl lg:rounded-3xl object-cover bg-slate-800 shadow-xl" alt={item.name} />
                            {isBundleItem && <div className="absolute -top-2 -right-2 bg-emerald-600 w-6 h-6 lg:w-8 lg:h-8 rounded-full flex items-center justify-center font-black text-[8px] border-2 border-slate-900 animate-pulse">B</div>}
                           </div>
                           <div className="overflow-hidden">
                              <p className="text-sm lg:text-2xl font-black italic uppercase mb-1 leading-tight truncate">{item.name}</p>
                              <p className="text-indigo-400 font-black text-xs lg:text-base">₹{item.price} <span className="text-slate-500 ml-2">× {item.quantity}</span></p>
                              {isBundleItem && <p className="text-[10px] text-emerald-500 font-black uppercase italic mt-1">Smart Bundle Discount Applied</p>}
                              <p className="text-[8px] lg:text-[10px] text-slate-500 font-bold uppercase mt-2 italic">Aisle {item.aisle} • Rack {item.rack}</p>
                           </div>
                        </div>
                        <p className="text-lg lg:text-3xl font-black italic whitespace-nowrap">₹{item.price * item.quantity}</p>
                     </div>
                   )})}
                </div>
                <div className="lg:col-span-4">
                   <div className="bg-indigo-600 p-8 lg:p-16 rounded-[2.5rem] lg:rounded-[5rem] shadow-4xl space-y-8 sticky top-10 border border-white/10">
                      <div className="space-y-4 lg:space-y-6">
                         <div className="flex justify-between font-black text-[10px] opacity-60 uppercase tracking-widest"><span>Gross Load</span><span>₹{subtotal}</span></div>
                         {bundleSavings > 0 && <div className="flex justify-between font-black text-[10px] text-emerald-400 uppercase tracking-widest"><span>Bundle Savings</span><span>-₹{bundleSavings}</span></div>}
                         <div className="flex justify-between items-end border-t border-white/20 pt-8 lg:pt-10">
                            <span className="text-sm lg:text-2xl font-black opacity-60 uppercase italic leading-none">Net <br/>Payable</span>
                            <span className="text-4xl lg:text-7xl font-black italic tracking-tighter">₹{finalTotal.toFixed(0)}</span>
                         </div>
                      </div>
                      {detectedBundles.length > 0 && (
                        <div className="bg-emerald-500/20 p-6 rounded-[2rem] border border-emerald-500/20">
                          <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest italic mb-2">Applied Bundles:</p>
                          <ul className="space-y-1">
                            {detectedBundles.map(b => (
                              <li key={b.id} className="text-white text-xs font-bold flex items-center space-x-2">
                                <span>{b.icon}</span>
                                <span>{b.name}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <button onClick={() => setStep('store_map')} className="w-full py-6 lg:py-8 bg-white text-indigo-600 rounded-3xl lg:rounded-[2.5rem] font-black text-lg lg:text-2xl uppercase italic shadow-2xl">Settle & Map</button>
                   </div>
                </div>
             </div>
          </div>
        )}

        {step === 'store_map' && (
          <div className="h-full flex flex-col items-center justify-center p-6 lg:p-20 text-center bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="w-full max-w-6xl space-y-12 lg:space-y-16 py-10">
                <div className="flex justify-start">
                  <BackButton to="cart_review" label="Review Settle" />
                </div>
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

        {step === 'admin_dashboard' && adminReport && (
           <div className="h-full flex flex-col p-6 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
              <div className="max-w-7xl mx-auto w-full">
                <div className="flex justify-between items-center mb-12">
                   <h2 className="text-4xl lg:text-6xl font-black italic uppercase tracking-tighter">Manager <span className="text-rose-500">Terminal</span></h2>
                   <button onClick={() => setStep('start')} className="px-8 py-3 bg-white/5 border border-white/10 rounded-full text-[10px] font-black uppercase italic hover:bg-white/10 transition">Close Terminal</button>
                </div>
                {/* ... Stats cards ... */}
                <div className="bg-indigo-600 p-8 lg:p-12 rounded-[4rem] border border-white/10 mb-12">
                   <h3 className="text-xl lg:text-2xl font-black uppercase italic mb-6">Manager Intelligence</h3>
                   <div className="bg-slate-950/40 p-8 rounded-[3rem] border border-white/10">
                      <p className="text-lg lg:text-xl font-bold italic leading-relaxed">"{managerAdvice}"</p>
                   </div>
                </div>
              </div>
           </div>
        )}
      </main>

      {/* Floating Chatbot Overlay */}
      {isChatOpen && (
        <div className="fixed inset-0 lg:inset-auto lg:bottom-12 lg:right-12 z-[200] lg:w-[32rem] lg:h-[45rem] bg-slate-900 lg:rounded-[4rem] shadow-4xl border border-white/10 flex flex-col animate-in slide-in-from-bottom-24 overflow-hidden">
           <div className="bg-indigo-600 p-8 lg:p-10 text-white flex justify-between items-center shadow-lg">
              <h4 className="font-black text-xl lg:text-2xl italic tracking-tighter uppercase leading-none">SmartCart <br/>CONCIERGE</h4>
              <button onClick={() => setIsChatOpen(false)} className="text-3xl lg:text-4xl font-black opacity-60 hover:opacity-100 transition">×</button>
           </div>
           
           <div className="flex-1 overflow-y-auto p-6 lg:p-10 space-y-6 lg:space-y-8 bg-slate-950/50 no-scrollbar">
              {chatLog.map((m, i) => (
                <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[90%] lg:max-w-[85%] p-5 lg:p-7 rounded-[1.5rem] lg:rounded-[3rem] text-[10px] lg:text-sm font-bold shadow-2xl ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 rounded-tl-none border border-white/5'}`}>
                    {m.text}
                  </div>
                  
                  {/* Rich Product Cards in Chat */}
                  {m.products && m.products.length > 0 && (
                    <div className="mt-4 space-y-3 w-full max-w-[90%]">
                      {m.products.map(p => (
                        <div key={p.id} className="bg-slate-900 border border-indigo-500/30 p-4 rounded-3xl flex items-center space-x-4 animate-in fade-in slide-in-from-left-4">
                          <img src={p.image} className="w-12 h-12 rounded-xl object-cover" alt={p.name} />
                          <div className="flex-1 overflow-hidden">
                            <p className="font-black text-xs uppercase italic truncate">{p.name}</p>
                            <div className="flex space-x-2 mt-1">
                              <span className="text-[8px] bg-indigo-600/20 text-indigo-400 px-2 py-0.5 rounded-full font-black">AISLE {p.aisle}</span>
                              <span className="text-[8px] bg-amber-600/20 text-amber-400 px-2 py-0.5 rounded-full font-black">RACK {p.rack}</span>
                            </div>
                          </div>
                          <button 
                            onClick={() => addToCart(p)}
                            className="bg-indigo-600 p-2 rounded-xl hover:bg-indigo-500 transition active:scale-90"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeWidth={3}/></svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              
              {isChatLoading && (
                <div className="flex justify-start">
                  <div className="bg-slate-800 p-6 rounded-[2rem] rounded-tl-none border border-white/5 flex space-x-2 items-center">
                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce delay-100"></div>
                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce delay-200"></div>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
           </div>

           <form onSubmit={handleChat} className="p-4 lg:p-8 bg-slate-900 border-t border-white/5 flex items-center space-x-3 lg:space-x-4">
              <input 
                type="text" 
                className="flex-1 bg-slate-950 border-none rounded-full text-xs lg:text-sm py-4 lg:py-5 px-6 lg:px-8 font-bold focus:ring-4 focus:ring-indigo-500/10 outline-none placeholder:text-slate-800" 
                placeholder="Where is the rice?" 
                value={chatInput} 
                onChange={e => setChatInput(e.target.value)} 
                disabled={isChatLoading}
              />
              <button 
                type="submit" 
                disabled={isChatLoading}
                className="p-4 lg:p-5 bg-indigo-600 text-white rounded-full shadow-xl hover:scale-110 active:scale-90 transition-all disabled:opacity-50"
              >
                <svg className="w-5 h-5 lg:w-6 lg:h-6 rotate-90" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg>
              </button>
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
