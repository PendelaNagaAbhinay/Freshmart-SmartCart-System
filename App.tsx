
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { gemini } from './geminiService';
import { db } from './db';
import { PRODUCTS, BUNDLES, CATEGORIES } from './constants';
import { AppStep, Product, CartItem, Bundle, ChatMessage, UserAccount, Order, SalesReport } from './types';

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>('start');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartId, setCartId] = useState<string | null>(null);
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
    const savedCart = db.getGuestData();
    const savedId = db.getCartId();
    if (savedCart.length > 0) setCart(savedCart);
    if (savedId) setCartId(savedId);
    setChatLog([{ role: 'model', text: 'Hi! I am your SmartCart Assistant. Ask me about any product to see its location.' }]);
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatLog, isChatLoading]);

  // Cart ID Lifecycle: Automatic generation when entering store premises
  const activateCart = () => {
    const id = `SC-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    setCartId(id);
    db.saveCartId(id);
    setStep('mode_select');
  };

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
      savings += bundleTotalRaw * 0.15;
    });
    return Math.floor(savings);
  }, [detectedBundles]);

  const updateRecommendations = async (contextType: 'category' | 'cart' | 'bundle', contextValue?: string) => {
    if (isRequestingRecs.current || !cartId) return; 
    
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
      }
    } finally {
      setIsThinking(false);
      isRequestingRecs.current = false;
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (cartId && (step === 'regular_shop' || step === 'bundle_detail' || step === 'bundle_list')) {
        updateRecommendations(cart.length > 0 ? 'cart' : 'category', selectedCat);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [cart.length, step, selectedCat, cartId]);

  const addToCart = (p: Product) => {
    if (!cartId) return; 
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
    if (!cartId) return;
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
      setStep('cart_activation'); 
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
    setStep('cart_activation');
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
      const resp = await gemini.getChatResponse(msg, `Context: ${step}. Cart size: ${cart.length}. CartId: ${cartId}`);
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
    setCartId(null);
    db.clearCartId();
    db.clearGuestData();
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
      
      {step !== 'start' && step !== 'admin_dashboard' && step !== 'cart_activation' && (
        <nav className="h-16 lg:h-20 bg-slate-900 border-b border-white/5 px-4 lg:px-10 flex items-center justify-between flex-shrink-0 z-50 shadow-2xl">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setStep('mode_select')}>
            <div className="w-8 h-8 lg:w-10 lg:h-10 bg-indigo-600 rounded-lg lg:rounded-xl flex items-center justify-center font-black italic">S</div>
            <h1 className="text-lg lg:text-xl font-black italic tracking-tighter">SMARTCART</h1>
          </div>
          <div className="flex items-center space-x-4 lg:space-x-10">
            {cartId && (
              <div className="px-3 py-1 bg-white/5 border border-white/10 rounded-lg hidden sm:block">
                <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest">Cart Identifier</p>
                <p className="text-[10px] font-black text-indigo-400 italic tracking-wider">{cartId}</p>
              </div>
            )}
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
                  { id: 'cart_activation', emoji: '🚶‍♂️', title: 'Guest', sub: 'Express Shop', color: 'amber' }
                ].map(card => (
                  <div key={card.id} onClick={() => card.id === 'cart_activation' ? (setUser(null), setStep('cart_activation')) : setStep(card.id as any)} className={`bg-slate-900 p-8 lg:p-12 rounded-[2rem] lg:rounded-[4rem] border border-white/5 hover:border-${card.color}-500 cursor-pointer transition-all group text-center flex flex-col justify-center min-h-[200px] lg:min-h-[300px]`}>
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

        {step === 'cart_activation' && (
          <div className="h-full flex flex-col items-center justify-center p-6 lg:p-20 text-center bg-slate-950">
             <div className="max-w-3xl space-y-10 lg:space-y-16">
                <div className="w-24 h-24 lg:w-40 lg:h-40 bg-indigo-600/10 rounded-[2rem] flex items-center justify-center text-indigo-400 mx-auto border border-indigo-500/20 shadow-4xl animate-pulse">
                   <svg className="w-12 h-12 lg:w-20 lg:h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                     <path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
                   </svg>
                </div>
                <div className="space-y-4">
                   <h2 className="text-3xl lg:text-6xl font-black italic uppercase tracking-tighter leading-none">Enter <span className="text-indigo-400">Premises</span></h2>
                   <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px] lg:text-xs italic">SmartCart presence detected. Activate your digital basket ID to begin shopping.</p>
                </div>
                <div className="flex flex-col gap-4">
                  <button onClick={activateCart} className="w-full py-6 lg:py-8 bg-indigo-600 rounded-3xl lg:rounded-[3rem] font-black text-xl lg:text-2xl uppercase italic shadow-4xl hover:scale-105 active:scale-95 transition-all">Activate Cart ID</button>
                  <button onClick={() => setStep('start')} className="text-slate-500 hover:text-white transition uppercase font-black text-[10px] italic">Cancel Entrance</button>
                </div>
             </div>
          </div>
        )}

        {step === 'mode_select' && (
          <div className="h-full flex flex-col items-center justify-center gap-8 lg:gap-16 p-4 lg:p-8">
             <div className="w-full max-w-6xl flex justify-between items-center">
               <button onClick={resetSession} className="flex items-center space-x-2 text-slate-500 hover:text-white transition uppercase font-black text-[10px] italic">
                 <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" strokeWidth={2.5}/></svg>
                 <span>Exit Session</span>
               </button>
               {cartId && <div className="bg-indigo-600/10 px-4 py-2 rounded-xl border border-indigo-500/20 text-indigo-400 text-[10px] font-black tracking-widest italic">{cartId} ACTIVE</div>}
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

        {step === 'product_locator' && (
          <div className="h-full flex flex-col items-center p-6 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
            <div className="w-full max-w-4xl space-y-8 lg:space-y-12">
               <div className="flex justify-start"><BackButton to="mode_select" label="Mode Hub" /></div>
               <div className="text-center">
                  <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter leading-none mb-4">Store <span className="text-emerald-400">Locator</span></h2>
                  <p className="text-slate-500 font-bold uppercase tracking-widest text-xs italic">Find any item's precise location instantly.</p>
               </div>
               <div className="relative group">
                  <input type="text" autoFocus placeholder="Search item, category, or aisle..." className="w-full bg-slate-900 border-4 border-white/5 rounded-[2rem] lg:rounded-[4rem] py-6 lg:py-10 px-10 lg:px-16 text-xl lg:text-4xl font-black italic outline-none focus:border-emerald-500 transition-all placeholder:text-slate-800 shadow-4xl" value={locatorQuery} onChange={(e) => setLocatorQuery(e.target.value)} />
                  <div className="absolute right-8 lg:right-12 top-1/2 -translate-y-1/2 text-emerald-400 animate-pulse"><svg className="w-8 h-8 lg:w-12 lg:h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" strokeWidth={3}/></svg></div>
               </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-8">
                  {locatorQuery ? (
                    filteredProducts.length > 0 ? (
                      filteredProducts.map(p => (
                        <div key={p.id} className="bg-slate-900/50 p-6 lg:p-10 rounded-[2.5rem] border-2 border-white/5 hover:border-emerald-500 transition-all flex items-center justify-between group">
                          <div className="flex items-center space-x-6">
                            <img src={p.image} className="w-16 h-16 lg:w-20 lg:h-20 rounded-2xl object-cover" alt={p.name} />
                            <div>
                              <p className="font-black text-sm lg:text-xl uppercase italic leading-tight mb-2">{p.name}</p>
                              <div className="flex space-x-2"><span className="bg-emerald-600/20 text-emerald-400 px-3 py-1 rounded-full text-[10px] font-black italic">AISLE {p.aisle}</span></div>
                            </div>
                          </div>
                          <button onClick={() => addToCart(p)} className="p-3 lg:p-5 bg-emerald-600 rounded-2xl shadow-xl hover:scale-110 active:scale-95 transition-all"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeWidth={3}/></svg></button>
                        </div>
                      ))
                    ) : (<div className="col-span-full py-20 text-center opacity-20 font-black italic text-2xl uppercase tracking-widest">No Matches Found</div>)
                  ) : (
                    <div className="col-span-full grid grid-cols-2 md:grid-cols-4 gap-4">
                       {CATEGORIES.slice(0, 8).map(cat => (
                         <button key={cat} onClick={() => setLocatorQuery(cat)} className="p-6 bg-slate-900 border border-white/5 rounded-3xl font-black text-[10px] uppercase italic tracking-widest hover:bg-emerald-600 transition-all">{cat}</button>
                       ))}
                    </div>
                  )}
               </div>
            </div>
          </div>
        )}

        {(step === 'regular_shop' || step === 'bundle_detail' || step === 'bundle_list') && (
           <div className="h-full flex flex-col lg:flex-row overflow-hidden relative">
             <aside className="w-80 bg-slate-900 border-r border-white/5 p-10 hidden lg:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <div className="mb-8"><BackButton to="mode_select" label="Hub" /></div>
                <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.4em] mb-12 italic">Department</h3>
                <div className="space-y-3">
                   {['All', ...CATEGORIES].map(cat => (
                     <button key={cat} onClick={() => { setSelectedCat(cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`w-full text-left font-black text-lg py-4 px-6 rounded-2xl transition-all ${selectedCat === cat ? 'bg-indigo-600 italic' : 'hover:bg-white/5'}`}>{cat}</button>
                   ))}
                </div>
             </aside>

             <section className="flex-1 flex flex-col overflow-hidden bg-slate-950">
                <div className="bg-indigo-900/10 border-b border-indigo-500/10 p-4 lg:p-6 overflow-hidden">
                   <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center space-x-3">
                         <div className={`w-3 h-3 rounded-full ${isThinking ? 'bg-amber-500 animate-pulse shadow-[0_0_10px_rgba(245,158,11,0.5)]' : 'bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]'}`}></div>
                         <h3 className="text-[10px] lg:text-xs font-black text-indigo-400 uppercase tracking-widest italic">{recTitle}</h3>
                      </div>
                   </div>
                   <div className="flex overflow-x-auto space-x-4 lg:space-x-6 no-scrollbar pb-2">
                      {recommendations.map(p => (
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
                      ))}
                   </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 lg:p-12 no-scrollbar">
                   <h2 className="text-2xl lg:text-5xl font-black italic uppercase tracking-tighter mb-6 lg:mb-12 leading-none">{step === 'bundle_list' ? 'Bundles' : (step === 'bundle_detail' ? activeBundle?.name : `Store: ${selectedCat}`)}</h2>
                   {step === 'bundle_list' ? (
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-8">
                         {BUNDLES.map(b => (
                           <button key={b.id} onClick={() => {setActiveBundle(b); setStep('bundle_detail');}} className="bg-slate-900 p-6 lg:p-10 rounded-2xl lg:rounded-[3rem] border border-white/5 hover:border-indigo-500 transition-all text-center group relative overflow-hidden">
                              <span className="text-3xl lg:text-6xl mb-2 lg:mb-4 block">{b.icon}</span>
                              <h4 className="text-[10px] lg:text-xl font-black italic uppercase mb-1 leading-tight">{b.name}</h4>
                              <p className="text-slate-500 text-[8px] lg:text-xs font-bold italic hidden lg:block">{b.description}</p>
                           </button>
                         ))}
                      </div>
                   ) : step === 'bundle_detail' && activeBundle ? (
                     <div className="space-y-12 pb-32">
                        <div className="bg-gradient-to-br from-indigo-600 to-indigo-900 p-8 lg:p-12 rounded-[3rem] shadow-4xl flex flex-col md:flex-row items-center justify-between gap-10 border border-white/10">
                           <div className="flex-1 space-y-6 text-center md:text-left">
                              <h3 className="text-3xl lg:text-6xl font-black italic uppercase tracking-tighter leading-none">{activeBundle.name}</h3>
                              <div className="flex flex-wrap justify-center md:justify-start gap-10">
                                 <div><p className="text-indigo-200/60 text-[10px] font-black uppercase italic">Individual</p><p className="text-2xl font-black line-through">₹{bundleEconomics.individualTotal}</p></div>
                                 <div><p className="text-emerald-300 text-[10px] font-black uppercase italic">Special</p><p className="text-3xl lg:text-6xl font-black italic">₹{bundleEconomics.bundlePrice}</p></div>
                              </div>
                           </div>
                           <button onClick={() => addEntireBundle(activeBundle)} className="px-12 py-6 bg-white text-indigo-600 rounded-[2rem] font-black text-lg uppercase italic shadow-4xl hover:scale-105 transition-all">Add Bundle</button>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-8">
                           {filteredProducts.map(p => (
                              <div key={p.id} className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/5 flex flex-col group">
                                 <img src={p.image} className="aspect-square rounded-[1rem] object-cover bg-slate-800 mb-6 opacity-80" alt={p.name} />
                                 <h4 className="text-[10px] lg:text-lg font-black italic uppercase mb-1">{p.name}</h4>
                                 <p className="text-indigo-400 font-black">₹{p.price}</p>
                              </div>
                           ))}
                        </div>
                     </div>
                   ) : (
                     <div className="grid grid-cols-2 xl:grid-cols-3 gap-8 pb-32">
                        {filteredProducts.map(p => {
                          const qty = cart.find(i => i.id === p.id)?.quantity || 0;
                          return (
                            <div key={p.id} className="bg-slate-900/40 p-6 rounded-[2rem] border border-white/5 hover:border-indigo-500 transition-all flex flex-col group relative">
                               <img src={p.image} className="aspect-square rounded-[1rem] object-cover bg-slate-800 mb-6 opacity-80" alt={p.name} />
                               {qty > 0 && <div className="absolute top-8 right-8 bg-indigo-600 w-10 h-10 rounded-xl flex items-center justify-center font-black">{qty}</div>}
                               <h4 className="text-[10px] lg:text-lg font-black italic uppercase mb-1">{p.name}</h4>
                               <p className="text-indigo-400 font-black">₹{p.price}</p>
                               <button onClick={() => addToCart(p)} className="w-full py-4 bg-indigo-600 rounded-2xl font-black text-[10px] uppercase italic mt-4 hover:scale-105 active:scale-95 transition-all">Add</button>
                            </div>
                          );
                        })}
                     </div>
                   )}
                </div>
             </section>
             <aside className="w-96 bg-slate-900 border-l border-white/5 p-10 hidden xl:flex flex-col flex-shrink-0">
                <h3 className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.4em] mb-12 italic">Live Basket</h3>
                <div className="flex-1 space-y-5 overflow-y-auto no-scrollbar">
                   {cart.length === 0 ? (<div className="text-center py-20 opacity-20 italic font-black text-xs uppercase tracking-widest">Load Empty</div>) : cart.map(item => (
                      <div key={item.id} className="flex items-center space-x-5 p-5 bg-slate-950 rounded-[2rem] border border-white/5">
                         <img src={item.image} className="w-14 h-14 rounded-xl object-cover" alt={item.name} />
                         <div className="flex-1"><p className="font-black text-xs uppercase italic truncate">{item.name}</p><p className="text-[10px] text-indigo-400 font-bold">₹{item.price} × {item.quantity}</p></div>
                         <button onClick={() => removeFromCart(item.id)} className="text-slate-700 hover:text-rose-500 font-black transition-colors">×</button>
                      </div>
                   ))}
                </div>
                <div className="mt-10 bg-indigo-600 p-8 rounded-[3rem] shadow-4xl text-center space-y-4 flex-shrink-0">
                   {bundleSavings > 0 && <div className="bg-emerald-600 py-2 rounded-xl text-xl font-black italic">Saved ₹{bundleSavings}</div>}
                   <p className="text-4xl font-black italic tracking-tighter">₹{finalTotal.toFixed(0)}</p>
                   <button onClick={() => setStep('cart_review')} className="w-full py-5 bg-white text-indigo-600 rounded-[2rem] font-black uppercase italic shadow-2xl">Settle Load</button>
                </div>
             </aside>
           </div>
        )}

        {step === 'cart_review' && (
          <div className="h-full flex flex-col p-6 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="max-w-7xl mx-auto w-full mb-8"><BackButton to="mode_select" label="Keep Shopping" /></div>
             <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 max-w-7xl mx-auto w-full">
                <div className="lg:col-span-8 space-y-6">
                   <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter mb-10 text-indigo-400 leading-none">Settlement Review</h2>
                   {cart.map(item => (
                     <div key={item.id} className="bg-slate-900/50 p-10 rounded-[3rem] border border-white/5 flex items-center justify-between transition-all">
                        <div className="flex items-center space-x-10">
                           <img src={item.image} className="w-24 h-24 rounded-3xl object-cover bg-slate-800 shadow-xl" alt={item.name} />
                           <div>
                              <p className="text-2xl font-black italic uppercase mb-1 leading-tight">{item.name}</p>
                              <p className="text-indigo-400 font-black text-base">₹{item.price} <span className="text-slate-500 ml-2">× {item.quantity}</span></p>
                           </div>
                        </div>
                        <p className="text-3xl font-black italic">₹{item.price * item.quantity}</p>
                     </div>
                   ))}
                </div>
                <div className="lg:col-span-4">
                   <div className="bg-indigo-600 p-16 rounded-[4rem] shadow-4xl space-y-8 sticky top-10 border border-white/10">
                      <div className="space-y-6">
                         <div className="flex justify-between font-black text-[10px] opacity-60 uppercase tracking-widest"><span>Gross Load</span><span>₹{subtotal}</span></div>
                         {bundleSavings > 0 && <div className="flex justify-between font-black text-[10px] text-emerald-400 uppercase tracking-widest"><span>Bundle Savings</span><span>-₹{bundleSavings}</span></div>}
                         <div className="flex justify-between items-end border-t border-white/20 pt-10">
                            <span className="text-2xl font-black opacity-60 uppercase italic leading-none">Net Payable</span>
                            <span className="text-6xl font-black italic tracking-tighter">₹{finalTotal.toFixed(0)}</span>
                         </div>
                      </div>
                      <div className="bg-slate-950/40 p-6 rounded-[2rem] border border-white/10 text-center">
                         <p className="text-[10px] font-black text-indigo-200 uppercase tracking-[0.2em] mb-1">Cart ID Verification</p>
                         <p className="text-2xl font-black italic text-white tracking-widest uppercase">{cartId}</p>
                      </div>
                      <button onClick={() => setStep('store_map')} className="w-full py-8 bg-white text-indigo-600 rounded-[2.5rem] font-black text-2xl uppercase italic shadow-2xl">Confirm Cart</button>
                   </div>
                </div>
             </div>
          </div>
        )}

        {step === 'store_map' && (
          <div className="h-full flex flex-col items-center justify-center p-6 lg:p-20 text-center bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="w-full max-w-6xl space-y-16 py-10">
                <div className="flex justify-start"><BackButton to="cart_review" label="Review Settle" /></div>
                <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter">Pickup Plan</h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
                   {cart.map(i => (
                     <div key={i.id} className="bg-slate-900 p-10 rounded-3xl border-2 border-indigo-500/10 hover:border-indigo-500 transition-all group flex flex-col items-center">
                        <img src={i.image} className="w-20 h-20 rounded-full object-cover bg-slate-800 mb-6" alt={i.name} />
                        <p className="font-black text-lg italic uppercase leading-tight mb-8 h-12 flex items-center text-center">{i.name}</p>
                        <div className="grid grid-cols-2 gap-2 w-full text-[10px] font-black italic uppercase tracking-widest">
                           <div className="bg-indigo-600/20 text-indigo-400 py-3 rounded-2xl">Aisle {i.aisle}</div>
                           <div className="bg-amber-600/20 text-amber-400 py-3 rounded-2xl">Rack {i.rack}</div>
                        </div>
                     </div>
                   ))}
                </div>
                <div className="bg-slate-900 p-8 rounded-[3rem] border border-white/5 inline-block">
                   <p className="text-indigo-400 font-black uppercase text-[10px] tracking-widest mb-2 italic">Active Verification Code</p>
                   <p className="text-4xl font-black italic tracking-[0.3em]">{cartId}</p>
                </div>
                <button onClick={() => setStep('thank_you')} className="block mx-auto px-24 py-8 bg-indigo-600 rounded-[3rem] font-black text-2xl uppercase italic shadow-4xl hover:scale-105 transition-all">Finish Session</button>
             </div>
          </div>
        )}

        {step === 'thank_you' && (
           <div className="h-full flex flex-col items-center justify-center p-10 text-center bg-slate-950">
              <div className="w-56 h-56 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-400 text-9xl mb-12 border border-emerald-500/20 animate-pulse font-black">✓</div>
              <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter mb-4 text-emerald-400 leading-none">Session Concluded</h2>
              <div className="mt-12 bg-white p-8 rounded-[3rem] shadow-4xl text-slate-950 max-w-sm w-full space-y-6">
                 <div className="flex justify-between items-center text-left">
                    <div>
                       <p className="text-[10px] font-black uppercase text-slate-400">Final Audit ID</p>
                       <p className="text-2xl font-black italic">{cartId}</p>
                    </div>
                    <div className="w-12 h-12 bg-slate-100 flex items-center justify-center rounded-xl"><svg className="w-8 h-8 text-slate-800" fill="currentColor" viewBox="0 0 24 24"><path d="M3 11h2v2H3v-2zm0-4h2v2H3V7zm0 8h2v2H3v-2zm4-8h2v2H7V7zm0 4h2v2H7v-2zm0 4h2v2H7v-2zm4-8h2v2h-2V7zm0 4h2v2h-2v-2zm0 4h2v2h-2v-2zm4-8h2v2h-2V7zm0 4h2v2h-2v-2zm0 4h2v2h-2v-2zm4-8h2v2h-2V7zm0 4h2v2h-2v-2zm0 4h2v2h-2v-2z"/></svg></div>
                 </div>
                 <p className="text-[10px] font-bold text-slate-500 italic uppercase">Present this identifier to exit agent. Session invalidated.</p>
              </div>
              <button onClick={resetSession} className="px-20 py-8 bg-indigo-600 rounded-[3rem] font-black text-2xl uppercase italic shadow-4xl hover:bg-indigo-500 transition-all mt-12">New Shopper</button>
           </div>
        )}

        {step === 'admin_dashboard' && adminReport && (
           <div className="h-full flex flex-col p-6 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
              <div className="max-w-7xl mx-auto w-full">
                <div className="flex justify-between items-center mb-12">
                   <h2 className="text-4xl lg:text-6xl font-black italic uppercase tracking-tighter">Manager <span className="text-rose-500">Terminal</span></h2>
                   <button onClick={() => setStep('start')} className="px-8 py-3 bg-white/5 border border-white/10 rounded-full text-[10px] font-black uppercase italic hover:bg-white/10 transition">Close Terminal</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
                   <div className="bg-slate-900 p-8 rounded-[3rem] border border-white/5">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 italic">Daily Rev</p>
                      <p className="text-4xl font-black italic text-rose-500">₹{adminReport.daily}</p>
                   </div>
                   <div className="bg-slate-900 p-8 rounded-[3rem] border border-white/5">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 italic">Weekly Rev</p>
                      <p className="text-4xl font-black italic text-indigo-400">₹{adminReport.weekly}</p>
                   </div>
                </div>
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
           <div className="bg-indigo-600 p-10 text-white flex justify-between items-center shadow-lg"><h4 className="font-black text-2xl italic tracking-tighter uppercase leading-none">SmartCart <br/>CONCIERGE</h4><button onClick={() => setIsChatOpen(false)} className="text-4xl font-black opacity-60 hover:opacity-100 transition">×</button></div>
           <div className="flex-1 overflow-y-auto p-10 space-y-8 bg-slate-950/50 no-scrollbar">
              {chatLog.map((m, i) => (
                <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[85%] p-7 rounded-[3rem] text-sm font-bold shadow-2xl ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 rounded-tl-none border border-white/5'}`}>{m.text}</div>
                  {m.products && m.products.length > 0 && (
                    <div className="mt-4 space-y-3 w-full max-w-[90%]">
                      {m.products.map(p => (
                        <div key={p.id} className="bg-slate-900 border border-indigo-500/30 p-4 rounded-3xl flex items-center space-x-4">
                          <img src={p.image} className="w-12 h-12 rounded-xl object-cover" alt={p.name} />
                          <div className="flex-1 overflow-hidden"><p className="font-black text-xs uppercase italic truncate">{p.name}</p></div>
                          <button onClick={() => addToCart(p)} className="bg-indigo-600 p-2 rounded-xl hover:bg-indigo-500 transition"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeWidth={3}/></svg></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {isChatLoading && <div className="flex justify-start"><div className="bg-slate-800 p-6 rounded-[2rem] border border-white/5 flex space-x-2 items-center"><div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"></div><div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce delay-100"></div></div></div>}
              <div ref={chatEndRef} />
           </div>
           <form onSubmit={handleChat} className="p-8 bg-slate-900 border-t border-white/5 flex items-center space-x-4"><input type="text" className="flex-1 bg-slate-950 border-none rounded-full text-sm py-5 px-8 font-bold focus:ring-4 focus:ring-indigo-500/10 outline-none" placeholder="Where is the rice?" value={chatInput} onChange={e => setChatInput(e.target.value)} disabled={isChatLoading} /><button type="submit" disabled={isChatLoading} className="p-5 bg-indigo-600 text-white rounded-full shadow-xl hover:scale-110 active:scale-90 transition-all disabled:opacity-50"><svg className="w-6 h-6 rotate-90" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg></button></form>
        </div>
      )}

      {/* Floating Action Button */}
      <button onClick={() => setIsChatOpen(!isChatOpen)} className="fixed bottom-10 right-10 w-20 h-20 bg-indigo-600 rounded-[2.5rem] shadow-4xl z-[150] flex items-center justify-center hover:scale-110 active:scale-90 transition-all border-[6px] border-slate-950 group">
         {isChatOpen ? <span className="text-4xl font-black italic">×</span> : <div className="text-4xl group-hover:rotate-12 transition-transform">🤖</div>}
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
