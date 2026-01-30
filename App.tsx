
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
  
  // Scanner states
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [scannedProduct, setScannedProduct] = useState<Product | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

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

  // Scanner Logic
  const startScanner = async () => {
    setIsScannerOpen(true);
    setScanStatus('scanning');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setTimeout(() => {
        simulateScan();
      }, 2500);
    } catch (err) {
      console.error("Scanner Error:", err);
      setScanStatus('error');
    }
  };

  const stopScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    setIsScannerOpen(false);
    setScanStatus('idle');
    setScannedProduct(null);
  };

  const simulateScan = () => {
    if (!isScannerOpen) return;
    const randomProduct = PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)];
    setScannedProduct(randomProduct);
    setScanStatus('success');
    setTimeout(() => {
      addToCart(randomProduct);
      stopScanner();
    }, 1500);
  };

  const activateCart = () => {
    const id = `SC-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    setCartId(id);
    db.saveCartId(id);
    setStep('mode_select');
  };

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
        setRecTitle('For Your Basket');
        results = await gemini.getFrequentlyBoughtTogether(cart.map(i => i.name), PRODUCTS);
      } else {
        setRecTitle('Trending Now');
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
      if (err?.message?.includes('429')) setApiError("AI is cooling down...");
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
      if (product) addToCart(product);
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
        gemini.getManagerInsights(report).then(setManagerAdvice).catch(() => setManagerAdvice("Optimize inventory for high-velocity items."));
      } else {
        setError("Invalid Admin Credentials");
      }
      return;
    }
    const found = db.findUser(loginId);
    if (found) { setUser(found); setStep('cart_activation'); setError(''); }
    else { setError("Account not found."); }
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
      const resp = await gemini.getChatResponse(msg, `Context: ${step}. Cart: ${cart.length} items. CartId: ${cartId}`);
      setChatLog(prev => [...prev, { role: 'model', text: resp.text, products: resp.products }]);
    } catch (err) {
      setChatLog(prev => [...prev, { role: 'model', text: "Service temporarily unavailable. Please try again." }]);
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
    stopScanner();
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
      className="flex items-center space-x-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-full text-[9px] lg:text-[10px] font-black uppercase italic tracking-widest hover:bg-white/10 transition"
    >
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M15 19l-7-7 7-7" strokeWidth={3}/></svg>
      <span>{label}</span>
    </button>
  );

  return (
    <div className="h-screen w-screen bg-slate-950 font-lexend text-white flex flex-col relative overflow-hidden">
      
      {/* Navigation - Optimized for Mobile Overlap */}
      {step !== 'start' && step !== 'admin_dashboard' && step !== 'cart_activation' && (
        <nav className="h-14 lg:h-20 bg-slate-900 border-b border-white/5 px-3 lg:px-10 flex items-center justify-between flex-shrink-0 z-[100] shadow-2xl">
          <div className="flex items-center space-x-2 lg:space-x-3 cursor-pointer" onClick={() => setStep('mode_select')}>
            <div className="w-7 h-7 lg:w-10 lg:h-10 bg-indigo-600 rounded-lg lg:rounded-xl flex items-center justify-center font-black italic text-sm">S</div>
            <h1 className="text-sm lg:text-xl font-black italic tracking-tighter">SMARTCART</h1>
          </div>
          <div className="flex items-center space-x-2 lg:space-x-6">
            <button 
              onClick={startScanner}
              className="p-2 bg-indigo-600/20 border border-indigo-500/30 rounded-lg lg:rounded-xl flex items-center space-x-2 group hover:bg-indigo-600/30 transition-all"
            >
              <svg className="w-4 h-4 lg:w-5 lg:h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h2M4 8h16" strokeWidth={2}/>
                <rect x="3" y="3" width="18" height="18" rx="2" strokeWidth={2}/>
              </svg>
              <span className="hidden lg:inline text-[10px] font-black uppercase tracking-widest italic text-indigo-400">Scanner</span>
            </button>
            {user && (
              <div className="hidden md:block text-right">
                <p className="text-[8px] font-black text-indigo-400 uppercase tracking-widest leading-none">{user.loyaltyId}</p>
                <p className="font-bold text-[10px]">{user.name}</p>
              </div>
            )}
            <button onClick={() => setStep('cart_review')} className="relative p-2 lg:p-3 bg-white/5 rounded-lg lg:rounded-xl border border-white/10 group hover:bg-white/10 transition">
              <svg className="w-4 h-4 lg:w-5 lg:h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" strokeWidth={2.5}/></svg>
              {cart.length > 0 && <span className="absolute -top-1 -right-1 bg-rose-600 w-3.5 h-3.5 lg:w-5 lg:h-5 rounded-full flex items-center justify-center text-[8px] lg:text-[10px] font-black border-2 border-slate-950">{cart.length}</span>}
            </button>
          </div>
        </nav>
      )}

      <main className="flex-1 relative overflow-hidden">
        {step === 'start' && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1534452203293-494d7ddbf7e0?auto=format&fit=crop&q=80&w=2000')] opacity-5 bg-cover bg-center"></div>
            <div className="relative z-10 space-y-8 lg:space-y-12 max-w-4xl px-4">
               <h1 className="text-5xl lg:text-8xl font-black italic uppercase tracking-tighter leading-none">SmartCart <br/><span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-emerald-400">INTELLIGENCE</span></h1>
               <p className="text-slate-400 text-xs lg:text-lg font-bold uppercase tracking-widest max-w-xl mx-auto leading-relaxed">Advanced retail automation platform powered by Google Gemini.</p>
               <div className="flex flex-col sm:flex-row justify-center gap-4 pt-6">
                  <button onClick={() => setStep('login_gate')} className="w-full sm:w-auto px-12 py-6 bg-indigo-600 rounded-3xl font-black text-xl lg:text-2xl shadow-4xl hover:scale-105 active:scale-95 transition-all italic uppercase">Get Started</button>
               </div>
               <button onClick={() => { setStep('admin_login'); setError(''); }} className="block mx-auto text-[10px] font-black uppercase tracking-widest text-slate-600 hover:text-white transition mt-10">Manager Terminal</button>
            </div>
          </div>
        )}

        {(step === 'admin_login' || step === 'member_login') && (
           <div className="h-full flex items-center justify-center p-4">
             <div className="bg-slate-900 p-8 lg:p-16 rounded-[2.5rem] w-full max-w-md border border-white/10 shadow-4xl">
                <BackButton to={step === 'admin_login' ? 'start' : 'login_gate'} label="Back" />
                <h3 className="text-2xl lg:text-3xl font-black italic my-6 uppercase text-indigo-400 text-center">{step === 'admin_login' ? 'Admin Access' : 'Loyalty Sign-in'}</h3>
                <input type="text" placeholder={step === 'admin_login' ? "Enter 'admin'" : "Enter LID-2000"} className="w-full bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-2xl py-4 lg:py-6 px-6 font-bold text-lg outline-none mb-4 text-center" value={loginId} onChange={e => setLoginId(e.target.value)} />
                {error && <p className="text-rose-500 font-bold text-xs mb-4 text-center">{error}</p>}
                <button onClick={() => handleLogin(step === 'admin_login')} className="w-full py-4 lg:py-6 bg-indigo-600 rounded-2xl font-black text-lg hover:bg-indigo-500 shadow-xl transition-all uppercase italic">Login</button>
             </div>
          </div>
        )}

        {step === 'registration' && (
          <div className="h-full flex items-center justify-center p-4 overflow-y-auto no-scrollbar">
             <div className="bg-slate-900 p-8 lg:p-16 rounded-[2.5rem] w-full max-w-2xl border border-white/10 shadow-4xl">
                <BackButton to="login_gate" />
                <h2 className="text-2xl lg:text-4xl font-black italic text-center my-6 lg:my-10 uppercase text-indigo-400">Loyalty Program</h2>
                <div className="space-y-4 mb-8">
                   <input type="text" placeholder="Full Name" className="w-full bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-2xl py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, name: e.target.value})}/>
                   <input type="email" placeholder="Email Address" className="w-full bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-2xl py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, email: e.target.value})}/>
                   <input type="text" placeholder="Mobile Number" className="w-full bg-slate-950 border-2 border-transparent focus:border-indigo-500 rounded-2xl py-4 px-6 font-bold outline-none" onChange={e => setRegForm({...regForm, mobile: e.target.value})}/>
                </div>
                {error && <p className="text-rose-500 font-bold text-xs mb-4 text-center">{error}</p>}
                <button onClick={handleRegister} className="w-full py-4 lg:py-6 bg-indigo-600 rounded-2xl font-black text-lg hover:bg-indigo-500 transition-all uppercase italic">Enroll & Shop</button>
             </div>
          </div>
        )}

        {step === 'login_gate' && (
          <div className="h-full flex flex-col items-center justify-center p-6 space-y-8">
             <div className="w-full max-w-xl"><BackButton to="start" label="Home" /></div>
             <div className="flex flex-col w-full max-w-md space-y-4 lg:space-y-0 lg:flex-row lg:max-w-6xl lg:space-x-8">
                {[
                  { id: 'member_login', emoji: '🔐', title: 'Member', color: 'indigo' },
                  { id: 'registration', emoji: '✨', title: 'Enroll', color: 'emerald' },
                  { id: 'cart_activation', emoji: '🚶‍♂️', title: 'Guest', color: 'amber' }
                ].map(card => (
                  <button key={card.id} onClick={() => card.id === 'cart_activation' ? (setUser(null), setStep('cart_activation')) : setStep(card.id as any)} className={`flex-1 bg-slate-900 p-8 rounded-[2rem] border border-white/5 hover:border-${card.color}-500 transition-all group flex flex-row lg:flex-col items-center justify-between lg:justify-center lg:space-y-6 shadow-xl`}>
                     <div className="text-3xl lg:text-6xl">{card.emoji}</div>
                     <h3 className="text-xl lg:text-2xl font-black uppercase italic">{card.title}</h3>
                     <svg className="w-5 h-5 lg:hidden text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" strokeWidth={3}/></svg>
                  </button>
                ))}
             </div>
          </div>
        )}

        {step === 'cart_activation' && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center">
             <div className="max-w-md space-y-10 lg:space-y-16">
                <div className="w-24 h-24 lg:w-40 lg:h-40 bg-indigo-600/10 rounded-[2rem] flex items-center justify-center text-indigo-400 mx-auto border border-indigo-500/20 animate-pulse">
                   <svg className="w-12 h-12 lg:w-20 lg:h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17" strokeWidth={2}/></svg>
                </div>
                <div className="space-y-2 lg:space-y-4">
                   <h2 className="text-4xl lg:text-6xl font-black italic uppercase tracking-tighter">Enter Store</h2>
                   <p className="text-slate-500 font-bold uppercase tracking-widest text-[9px] lg:text-xs italic">SmartCart detected. Click below to activate your session.</p>
                </div>
                <button onClick={activateCart} className="w-full py-6 bg-indigo-600 rounded-[2rem] font-black text-xl uppercase italic shadow-4xl hover:scale-105 active:scale-95 transition-all">Activate Cart</button>
                <button onClick={() => setStep('start')} className="text-slate-600 uppercase font-black text-[9px] italic">Exit</button>
             </div>
          </div>
        )}

        {step === 'mode_select' && (
          <div className="h-full flex flex-col items-center justify-center gap-6 lg:gap-16 p-6">
             <div className="w-full max-w-6xl flex justify-between items-center">
               <button onClick={resetSession} className="flex items-center space-x-2 text-slate-600 hover:text-white transition uppercase font-black text-[9px] italic">
                 <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M17 16l4-4m0 0l-4-4m4 4H7" strokeWidth={3}/></svg>
                 <span>Exit Store</span>
               </button>
               <div className="bg-indigo-600/10 px-3 py-1.5 rounded-lg border border-indigo-500/20 text-indigo-400 text-[9px] font-black tracking-widest italic">{cartId}</div>
             </div>
             <h2 className="text-3xl lg:text-7xl font-black italic uppercase tracking-tighter text-center leading-none">Choose Your <br/><span className="text-indigo-400">Journey</span></h2>
             <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-10 w-full max-w-6xl">
                <button onClick={() => setStep('bundle_list')} className="p-6 lg:p-12 bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-[2rem] lg:rounded-[4rem] shadow-xl text-center flex items-center lg:flex-col justify-between">
                   <span className="text-4xl lg:text-7xl lg:mb-4">🎁</span>
                   <p className="text-lg lg:text-3xl font-black uppercase italic tracking-tight">AI Bundles</p>
                   <svg className="w-5 h-5 lg:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" strokeWidth={3}/></svg>
                </button>
                <button onClick={() => setStep('regular_shop')} className="p-6 lg:p-12 bg-slate-900 border border-white/5 rounded-[2rem] lg:rounded-[4rem] shadow-xl text-center flex items-center lg:flex-col justify-between">
                   <span className="text-4xl lg:text-7xl lg:mb-4">🛒</span>
                   <p className="text-lg lg:text-3xl font-black uppercase italic tracking-tight">Direct Shop</p>
                   <svg className="w-5 h-5 lg:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" strokeWidth={3}/></svg>
                </button>
                <button onClick={() => setStep('product_locator')} className="p-6 lg:p-12 bg-gradient-to-br from-emerald-600 to-emerald-800 rounded-[2rem] lg:rounded-[4rem] shadow-xl text-center flex items-center lg:flex-col justify-between">
                   <span className="text-4xl lg:text-7xl lg:mb-4">📍</span>
                   <p className="text-lg lg:text-3xl font-black uppercase italic tracking-tight">Map Locator</p>
                   <svg className="w-5 h-5 lg:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" strokeWidth={3}/></svg>
                </button>
             </div>
          </div>
        )}

        {step === 'product_locator' && (
          <div className="h-full flex flex-col items-center p-4 lg:p-16 overflow-y-auto no-scrollbar">
            <div className="w-full max-w-4xl space-y-6 lg:space-y-10">
               <BackButton to="mode_select" label="Hub" />
               <div className="text-center">
                  <h2 className="text-3xl lg:text-6xl font-black italic uppercase tracking-tighter mb-2">Store <span className="text-emerald-400">Map</span></h2>
                  <p className="text-slate-500 font-bold uppercase tracking-widest text-[9px] italic">Locate items in aisles instantly.</p>
               </div>
               <div className="relative group">
                  <input type="text" autoFocus placeholder="What are you looking for?" className="w-full bg-slate-900 border-2 border-white/5 rounded-2xl lg:rounded-[3rem] py-5 lg:py-8 px-6 lg:px-12 text-lg lg:text-3xl font-black italic outline-none focus:border-emerald-500 transition-all placeholder:text-slate-800 shadow-2xl" value={locatorQuery} onChange={(e) => setLocatorQuery(e.target.value)} />
               </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-6">
                  {locatorQuery ? (
                    filteredProducts.length > 0 ? (
                      filteredProducts.map(p => (
                        <div key={p.id} className="bg-slate-900/50 p-4 lg:p-8 rounded-2xl lg:rounded-[2rem] border border-white/5 flex items-center justify-between group">
                          <div className="flex items-center space-x-4">
                            <img src={p.image} className="w-12 h-12 lg:w-16 lg:h-16 rounded-xl object-cover" alt={p.name} />
                            <div>
                              <p className="font-black text-xs lg:text-lg uppercase italic mb-1">{p.name}</p>
                              <span className="bg-emerald-600/20 text-emerald-400 px-2 py-0.5 rounded-full text-[8px] font-black italic">AISLE {p.aisle}</span>
                            </div>
                          </div>
                          <button onClick={() => addToCart(p)} className="p-2 lg:p-4 bg-emerald-600 rounded-xl shadow-lg active:scale-90 transition-all"><svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeWidth={3}/></svg></button>
                        </div>
                      ))
                    ) : (<div className="col-span-full py-10 text-center opacity-30 font-black italic uppercase">No items found</div>)
                  ) : (
                    <div className="col-span-full grid grid-cols-2 md:grid-cols-4 gap-2">
                       {CATEGORIES.slice(0, 8).map(cat => (
                         <button key={cat} onClick={() => setLocatorQuery(cat)} className="p-4 bg-slate-900 border border-white/5 rounded-xl font-black text-[8px] lg:text-[10px] uppercase italic tracking-widest hover:bg-emerald-600 transition-all">{cat}</button>
                       ))}
                    </div>
                  )}
               </div>
            </div>
          </div>
        )}

        {(step === 'regular_shop' || step === 'bundle_detail' || step === 'bundle_list') && (
           <div className="h-full flex flex-col lg:flex-row overflow-hidden">
             {/* Desktop Side Categories */}
             <aside className="w-72 bg-slate-900 border-r border-white/5 p-6 hidden lg:flex flex-col flex-shrink-0 overflow-y-auto no-scrollbar">
                <BackButton to="mode_select" label="Hub" />
                <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.4em] my-8 italic">Departments</h3>
                <div className="space-y-2">
                   {['All', ...CATEGORIES].map(cat => (
                     <button key={cat} onClick={() => { setSelectedCat(cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`w-full text-left font-black text-sm py-3 px-4 rounded-xl transition-all ${selectedCat === cat ? 'bg-indigo-600 italic' : 'hover:bg-white/5'}`}>{cat}</button>
                   ))}
                </div>
             </aside>

             <section className="flex-1 flex flex-col overflow-hidden bg-slate-950">
                {/* Mobile Category Scroll */}
                <div className="lg:hidden flex overflow-x-auto p-3 space-x-2 bg-slate-900 border-b border-white/5 no-scrollbar flex-shrink-0">
                  <button onClick={() => setStep('mode_select')} className="px-3 py-1.5 bg-white/10 rounded-full font-black text-[8px] uppercase italic tracking-widest">Hub</button>
                  {['All', ...CATEGORIES].map(cat => (
                    <button key={cat} onClick={() => { setSelectedCat(cat); if (step === 'bundle_list') setStep('regular_shop'); }} className={`whitespace-nowrap px-4 py-1.5 rounded-full font-black text-[8px] uppercase tracking-widest transition-all ${selectedCat === cat ? 'bg-indigo-600' : 'bg-white/5'}`}>{cat}</button>
                  ))}
                </div>

                {/* AI Recs Bar */}
                <div className="bg-indigo-900/10 border-b border-indigo-500/10 p-3 lg:p-4 overflow-hidden flex-shrink-0">
                   <div className="flex items-center space-x-2 mb-2">
                      <div className={`w-2 h-2 rounded-full ${isThinking ? 'bg-amber-500 animate-pulse' : 'bg-indigo-500 animate-pulse'}`}></div>
                      <h3 className="text-[9px] font-black text-indigo-400 uppercase tracking-widest italic">{recTitle}</h3>
                   </div>
                   <div className="flex overflow-x-auto space-x-3 no-scrollbar">
                      {recommendations.map(p => (
                        <div key={p.id} className="flex-shrink-0 w-44 lg:w-56 bg-slate-900 border border-indigo-500/20 p-3 rounded-2xl group flex flex-col">
                           <div className="flex items-center space-x-3 mb-2">
                              <img src={p.image} className="w-10 h-10 rounded-lg object-cover" alt={p.name} />
                              <div className="flex-1 overflow-hidden">
                                 <p className="font-black text-[9px] lg:text-xs italic uppercase truncate leading-tight mb-0.5">{p.name}</p>
                                 <p className="text-indigo-400 font-bold text-[9px]">₹{p.price}</p>
                              </div>
                           </div>
                           <button onClick={() => addToCart(p)} className="w-full py-1.5 bg-indigo-600 rounded-lg font-black text-[8px] uppercase tracking-wider shadow hover:scale-105 active:scale-95 transition-all">Add</button>
                        </div>
                      ))}
                   </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 lg:p-8 no-scrollbar pb-24 lg:pb-8">
                   <h2 className="text-2xl lg:text-4xl font-black italic uppercase tracking-tighter mb-6 leading-none">
                     {step === 'bundle_list' ? 'Bundles' : (step === 'bundle_detail' ? activeBundle?.name : `${selectedCat}`)}
                   </h2>
                   
                   {step === 'bundle_list' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                         {BUNDLES.map(b => (
                           <button key={b.id} onClick={() => {setActiveBundle(b); setStep('bundle_detail');}} className="bg-slate-900 p-5 lg:p-8 rounded-2xl lg:rounded-[2rem] border border-white/5 hover:border-indigo-500 transition-all text-left flex items-center space-x-4">
                              <span className="text-3xl lg:text-5xl">{b.icon}</span>
                              <div className="flex-1 min-w-0">
                                <h4 className="text-sm lg:text-lg font-black italic uppercase truncate">{b.name}</h4>
                                <p className="text-slate-500 text-[8px] font-bold italic truncate uppercase">{b.description}</p>
                              </div>
                              <svg className="w-4 h-4 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" strokeWidth={3}/></svg>
                           </button>
                         ))}
                      </div>
                   ) : step === 'bundle_detail' && activeBundle ? (
                     <div className="space-y-6">
                        <div className="bg-gradient-to-br from-indigo-600 to-indigo-900 p-6 lg:p-10 rounded-2xl lg:rounded-[2.5rem] shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
                           <div className="flex-1 space-y-4 text-center md:text-left">
                              <h3 className="text-2xl lg:text-4xl font-black italic uppercase leading-tight">{activeBundle.name}</h3>
                              <div className="flex justify-center md:justify-start gap-8">
                                 <div><p className="text-indigo-200/50 text-[8px] font-black uppercase italic mb-0.5">Value</p><p className="text-sm font-black line-through">₹{bundleEconomics.individualTotal}</p></div>
                                 <div><p className="text-emerald-300 text-[8px] font-black uppercase italic mb-0.5">Bundle</p><p className="text-2xl font-black italic">₹{bundleEconomics.bundlePrice}</p></div>
                              </div>
                           </div>
                           <button onClick={() => addEntireBundle(activeBundle)} className="w-full md:w-auto px-8 py-4 bg-white text-indigo-600 rounded-2xl font-black text-sm uppercase italic shadow hover:scale-105 active:scale-95 transition-all">Add Bundle</button>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                           {filteredProducts.map(p => (
                              <div key={p.id} className="bg-slate-900/40 p-4 rounded-2xl border border-white/5 flex flex-col items-center text-center">
                                 <img src={p.image} className="w-16 h-16 lg:w-24 lg:h-24 rounded-xl object-cover mb-4 opacity-70" alt={p.name} />
                                 <h4 className="text-[10px] lg:text-xs font-black italic uppercase mb-1 leading-tight">{p.name}</h4>
                                 <p className="text-indigo-400 font-black text-[9px]">₹{p.price}</p>
                              </div>
                           ))}
                        </div>
                     </div>
                   ) : (
                     <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                        {filteredProducts.map(p => {
                          const qty = cart.find(i => i.id === p.id)?.quantity || 0;
                          return (
                            <div key={p.id} className="bg-slate-900/40 p-3 lg:p-4 rounded-2xl border border-white/5 hover:border-indigo-500 transition-all flex flex-col group relative">
                               <img src={p.image} className="aspect-square rounded-xl object-cover bg-slate-800 mb-3 opacity-80" alt={p.name} />
                               {qty > 0 && <div className="absolute top-4 right-4 bg-indigo-600 w-7 h-7 rounded-lg flex items-center justify-center font-black text-[10px]">{qty}</div>}
                               <h4 className="text-[10px] font-black italic uppercase mb-0.5 leading-tight truncate">{p.name}</h4>
                               <p className="text-indigo-400 font-black text-[9px] mb-2">₹{p.price}</p>
                               <button onClick={() => addToCart(p)} className="w-full py-2 bg-indigo-600 rounded-xl font-black text-[8px] uppercase italic hover:scale-105 active:scale-95 transition-all">Quick Add</button>
                            </div>
                          );
                        })}
                     </div>
                   )}
                </div>
             </section>

             {/* Live Basket Sidebar (Tablet/Desktop Only) */}
             <aside className="w-80 bg-slate-900 border-l border-white/5 p-6 hidden xl:flex flex-col flex-shrink-0">
                <h3 className="text-[9px] font-black text-emerald-400 uppercase tracking-widest mb-6 italic">Live Basket</h3>
                <div className="flex-1 space-y-3 overflow-y-auto no-scrollbar">
                   {cart.length === 0 ? (
                     <div className="h-full flex flex-col items-center justify-center opacity-10 text-center space-y-2">
                        <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" strokeWidth={1.5}/></svg>
                        <p className="font-black italic text-[10px] uppercase">Empty</p>
                     </div>
                   ) : cart.map(item => (
                      <div key={item.id} className="flex items-center space-x-3 p-3 bg-slate-950 rounded-xl border border-white/5 group">
                         <img src={item.image} className="w-10 h-10 rounded-lg object-cover" alt={item.name} />
                         <div className="flex-1 min-w-0"><p className="font-black text-[10px] uppercase italic truncate">{item.name}</p><p className="text-[8px] text-indigo-400 font-bold">₹{item.price} × {item.quantity}</p></div>
                         <button onClick={() => removeFromCart(item.id)} className="text-slate-800 group-hover:text-rose-500 font-black transition-colors">×</button>
                      </div>
                   ))}
                </div>
                <div className="mt-6 bg-indigo-600 p-6 rounded-[2rem] shadow-xl text-center space-y-3">
                   {bundleSavings > 0 && <div className="bg-emerald-600 py-1.5 rounded-lg text-xs font-black italic">Saved ₹{bundleSavings}</div>}
                   <p className="text-2xl font-black italic">₹{finalTotal.toFixed(0)}</p>
                   <button onClick={() => setStep('cart_review')} className="w-full py-3 bg-white text-indigo-600 rounded-xl font-black uppercase italic shadow-lg active:scale-95 transition-all">Review</button>
                </div>
             </aside>
           </div>
        )}

        {step === 'cart_review' && (
          <div className="h-full flex flex-col p-4 lg:p-20 bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="max-w-7xl mx-auto w-full mb-6"><BackButton to="mode_select" label="Continue Shopping" /></div>
             <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 max-w-7xl mx-auto w-full">
                <div className="lg:col-span-8 space-y-4">
                   <h2 className="text-3xl lg:text-6xl font-black italic uppercase leading-none mb-6">Review <span className="text-indigo-400">Cart</span></h2>
                   {cart.length === 0 ? (
                     <div className="bg-slate-900/50 p-20 rounded-[2rem] border border-white/5 text-center opacity-30 italic font-black uppercase">No items added</div>
                   ) : cart.map(item => (
                     <div key={item.id} className="bg-slate-900/50 p-4 lg:p-10 rounded-[1.5rem] lg:rounded-[3rem] border border-white/5 flex items-center justify-between">
                        <div className="flex items-center space-x-4 lg:space-x-10">
                           <img src={item.image} className="w-14 h-14 lg:w-24 lg:h-24 rounded-xl lg:rounded-3xl object-cover bg-slate-800" alt={item.name} />
                           <div className="min-w-0">
                              <p className="text-sm lg:text-2xl font-black italic uppercase truncate mb-1">{item.name}</p>
                              <p className="text-indigo-400 font-black text-[10px] lg:text-base">₹{item.price} <span className="text-slate-600 ml-1">× {item.quantity}</span></p>
                           </div>
                        </div>
                        <p className="text-lg lg:text-3xl font-black italic">₹{item.price * item.quantity}</p>
                     </div>
                   ))}
                </div>
                {cart.length > 0 && (
                  <div className="lg:col-span-4">
                     <div className="bg-indigo-600 p-8 lg:p-12 rounded-[2rem] lg:rounded-[3rem] shadow-xl space-y-6 lg:sticky lg:top-10">
                        <div className="space-y-4">
                           <div className="flex justify-between font-black text-[10px] opacity-60 uppercase tracking-widest"><span>Gross</span><span>₹{subtotal}</span></div>
                           {bundleSavings > 0 && <div className="flex justify-between font-black text-[10px] text-emerald-400 uppercase tracking-widest"><span>Savings</span><span>-₹{bundleSavings}</span></div>}
                           <div className="h-px bg-white/20 w-full"></div>
                           <div className="flex justify-between items-center pt-2">
                              <span className="text-xl font-black italic leading-none">Payable</span>
                              <span className="text-4xl lg:text-5xl font-black italic tracking-tighter">₹{finalTotal.toFixed(0)}</span>
                           </div>
                        </div>
                        <div className="bg-slate-950/40 p-4 rounded-xl border border-white/10 text-center">
                           <p className="text-[8px] font-black text-indigo-200 uppercase tracking-widest mb-1 opacity-50">Cart Session ID</p>
                           <p className="text-xl font-black italic tracking-wider uppercase">{cartId}</p>
                        </div>
                        <button onClick={() => setStep('store_map')} className="w-full py-6 bg-white text-indigo-600 rounded-2xl font-black text-lg uppercase italic shadow-2xl active:scale-95 transition-all">Proceed to Checkout</button>
                     </div>
                  </div>
                )}
             </div>
          </div>
        )}

        {step === 'store_map' && (
          <div className="h-full flex flex-col items-center p-6 lg:p-16 text-center bg-slate-950 overflow-y-auto no-scrollbar">
             <div className="w-full max-w-4xl space-y-10 py-6">
                <div className="flex justify-start"><BackButton to="cart_review" label="Review" /></div>
                <div className="space-y-2">
                  <h2 className="text-3xl lg:text-6xl font-black italic uppercase tracking-tighter leading-none">Pickup Route</h2>
                  <p className="text-slate-500 font-bold uppercase tracking-widest text-[9px] italic">Organized for fastest exit.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                   {cart.map(i => (
                     <div key={i.id} className="bg-slate-900 p-4 rounded-2xl border border-white/5 flex items-center space-x-4">
                        <img src={i.image} className="w-10 h-10 rounded-full object-cover bg-slate-800" alt={i.name} />
                        <div className="text-left flex-1 min-w-0">
                           <p className="font-black text-[10px] italic uppercase truncate">{i.name}</p>
                           <p className="text-[9px] font-black text-indigo-400 mt-0.5">Aisle {i.aisle} | Rack {i.rack}</p>
                        </div>
                     </div>
                   ))}
                </div>
                <div className="bg-slate-900 p-6 rounded-2xl border border-white/5 inline-block">
                   <p className="text-indigo-400 font-black uppercase text-[8px] tracking-widest mb-1 italic opacity-50">Audit Code</p>
                   <p className="text-2xl font-black italic tracking-[0.3em]">{cartId}</p>
                </div>
                <button onClick={() => setStep('thank_you')} className="w-full py-6 bg-indigo-600 rounded-2xl font-black text-xl uppercase italic shadow-4xl hover:scale-105 active:scale-95 transition-all">Complete Session</button>
             </div>
          </div>
        )}

        {step === 'thank_you' && (
           <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-slate-950">
              <div className="w-32 h-32 lg:w-48 lg:h-48 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-400 text-5xl lg:text-8xl mb-8 border border-emerald-500/20 animate-pulse font-black shadow-[0_0_50px_rgba(16,185,129,0.1)]">✓</div>
              <h2 className="text-4xl lg:text-7xl font-black italic uppercase tracking-tighter text-emerald-400 leading-none">Order <br/>Verified</h2>
              <div className="mt-8 bg-white p-6 lg:p-10 rounded-[2rem] shadow-4xl text-slate-950 max-w-sm w-full space-y-4">
                 <div className="flex justify-between items-center text-left">
                    <div>
                       <p className="text-[8px] font-black uppercase text-slate-400">Final Session ID</p>
                       <p className="text-2xl font-black italic">{cartId}</p>
                    </div>
                    <svg className="w-8 h-8 text-slate-800" fill="currentColor" viewBox="0 0 24 24"><path d="M3 11h2v2H3v-2zm0-4h2v2H3V7zm0 8h2v2H3v-2zm4-8h2v2H7V7zm0 4h2v2H7v-2zm0 4h2v2H7v-2zm4-8h2v2h-2V7zm0 4h2v2h-2v-2zm0 4h2v2h-2v-2zm4-8h2v2h-2V7zm0 4h2v2h-2v-2zm0 4h2v2h-2v-2zm4-8h2v2h-2V7zm0 4h2v2h-2v-2zm0 4h2v2h-2v-2z"/></svg>
                 </div>
                 <p className="text-[9px] font-bold text-slate-500 italic uppercase leading-relaxed text-center">Your session is now complete. Please present this screen to the exit agent.</p>
              </div>
              <button onClick={resetSession} className="px-10 py-5 bg-indigo-600 rounded-[1.5rem] font-black text-lg uppercase italic shadow-2xl hover:bg-indigo-500 transition-all mt-10">New Shopper</button>
           </div>
        )}

        {step === 'admin_dashboard' && adminReport && (
           <div className="h-full flex flex-col p-6 bg-slate-950 overflow-y-auto no-scrollbar">
              <div className="max-w-5xl mx-auto w-full space-y-6">
                <div className="flex justify-between items-center">
                   <h2 className="text-3xl lg:text-5xl font-black italic uppercase tracking-tighter">Terminal</h2>
                   <button onClick={() => setStep('start')} className="p-2 bg-white/5 border border-white/10 rounded-full text-[8px] font-black uppercase italic hover:bg-white/10 transition">Close</button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                   <div className="bg-slate-900 p-6 rounded-2xl border border-white/5">
                      <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest mb-1 italic">Daily Revenue</p>
                      <p className="text-2xl font-black italic text-rose-500">₹{adminReport.daily}</p>
                   </div>
                   <div className="bg-slate-900 p-6 rounded-2xl border border-white/5">
                      <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest mb-1 italic">Weekly Forecast</p>
                      <p className="text-2xl font-black italic text-indigo-400">₹{adminReport.weekly}</p>
                   </div>
                </div>
                <div className="bg-indigo-600 p-6 lg:p-10 rounded-[2rem] border border-white/10">
                   <h3 className="text-sm lg:text-xl font-black uppercase italic mb-4">Strategic Advice</h3>
                   <div className="bg-slate-950/40 p-5 rounded-2xl border border-white/10">
                      <p className="text-xs lg:text-lg font-bold italic leading-relaxed">"{managerAdvice}"</p>
                   </div>
                </div>
              </div>
           </div>
        )}
      </main>

      {/* Barcode Scanner Overlay - Optimised for Mobile Aspect */}
      {isScannerOpen && (
        <div className="fixed inset-0 z-[500] bg-slate-950/95 flex flex-col items-center justify-center p-4">
           <div className="relative w-full max-w-sm aspect-[3/4] lg:aspect-[4/5] bg-slate-900 rounded-[2.5rem] overflow-hidden border-2 border-indigo-500/20 shadow-4xl flex flex-col">
              <div className="absolute top-6 left-0 right-0 z-10 text-center px-4">
                 <h4 className="text-lg font-black italic uppercase tracking-tighter text-indigo-400 drop-shadow-lg leading-none">Vision Scanner</h4>
                 <p className="text-[7px] font-bold text-slate-400 uppercase tracking-[0.3em] mt-1">Automatic SKU Detection</p>
              </div>
              <div className="flex-1 relative bg-black">
                 <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover opacity-60" />
                 {scanStatus === 'scanning' && <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 bg-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.8)] animate-[scan_2s_ease-in-out_infinite] z-20"></div>}
                 <div className="absolute inset-8 border border-indigo-500/20 rounded-2xl pointer-events-none">
                    <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-indigo-500 rounded-tl-lg"></div>
                    <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-indigo-500 rounded-tr-lg"></div>
                    <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-indigo-500 rounded-bl-lg"></div>
                    <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-indigo-500 rounded-br-lg"></div>
                 </div>
                 {scanStatus === 'success' && scannedProduct && (
                    <div className="absolute inset-0 bg-emerald-500/30 flex flex-col items-center justify-center p-6 text-center backdrop-blur-sm z-30">
                       <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center text-white text-3xl mb-4 shadow-2xl animate-bounce">✓</div>
                       <h5 className="text-xl font-black italic uppercase text-white drop-shadow-lg">{scannedProduct.name}</h5>
                    </div>
                 )}
              </div>
              <div className="p-6 lg:p-10 bg-slate-900 flex justify-center">
                 <button onClick={stopScanner} className="px-10 py-4 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase italic tracking-widest hover:bg-white/10 transition-all">Abort</button>
              </div>
           </div>
        </div>
      )}

      {/* Floating Chatbot Overlay - Fullscreen on Mobile */}
      {isChatOpen && (
        <div className="fixed inset-0 lg:inset-auto lg:bottom-10 lg:right-10 z-[600] lg:w-[30rem] lg:h-[40rem] bg-slate-900 lg:rounded-[3rem] shadow-4xl border-white/10 flex flex-col animate-in slide-in-from-bottom-20 overflow-hidden">
           <div className="bg-indigo-600 p-6 lg:p-8 text-white flex justify-between items-center shadow-lg">
             <div className="flex items-center space-x-3">
               <div className="p-2 bg-white/20 rounded-lg">🤖</div>
               <h4 className="font-black text-xl italic tracking-tighter uppercase leading-none">SmartCart <br/>Assistant</h4>
             </div>
             <button onClick={() => setIsChatOpen(false)} className="text-3xl font-black opacity-60 hover:opacity-100 transition p-2">×</button>
           </div>
           <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-950/50 no-scrollbar">
              {chatLog.map((m, i) => (
                <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`max-w-[90%] p-4 lg:p-6 rounded-[1.5rem] lg:rounded-[2rem] text-[11px] lg:text-sm font-bold shadow-xl ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-slate-800 text-slate-200 rounded-tl-none border border-white/5'}`}>{m.text}</div>
                  {m.products && m.products.length > 0 && (
                    <div className="mt-4 space-y-2 w-full max-w-[95%]">
                      {m.products.map(p => (
                        <div key={p.id} className="bg-slate-900 border border-indigo-500/20 p-3 rounded-2xl flex items-center space-x-4">
                          <img src={p.image} className="w-10 h-10 rounded-lg object-cover" alt={p.name} />
                          <div className="flex-1 min-w-0"><p className="font-black text-[10px] uppercase italic truncate">{p.name}</p></div>
                          <button onClick={() => addToCart(p)} className="bg-indigo-600 p-2 rounded-lg hover:bg-indigo-500 transition"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeWidth={3}/></svg></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {isChatLoading && <div className="flex justify-start"><div className="bg-slate-800 p-4 rounded-full flex space-x-1.5"><div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce"></div><div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce delay-75"></div><div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce delay-150"></div></div></div>}
              <div ref={chatEndRef} />
           </div>
           <form onSubmit={handleChat} className="p-4 lg:p-6 bg-slate-900 border-t border-white/5 flex items-center space-x-3">
             <input type="text" className="flex-1 bg-slate-950 border-none rounded-full text-xs lg:text-sm py-4 px-6 font-bold outline-none ring-1 ring-white/5 focus:ring-indigo-500 transition" placeholder="How can I help you?" value={chatInput} onChange={e => setChatInput(e.target.value)} disabled={isChatLoading} />
             <button type="submit" disabled={isChatLoading} className="p-4 bg-indigo-600 text-white rounded-full shadow-lg active:scale-90 transition-all disabled:opacity-50"><svg className="w-5 h-5 rotate-90" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg></button>
           </form>
        </div>
      )}

      {/* Persistent Floating Controls (Mobile Only Scanner Toggle + Assistant) */}
      <div className="fixed bottom-6 right-6 flex flex-col items-center space-y-3 z-[400] lg:bottom-10 lg:right-10 lg:space-y-4">
        {step !== 'start' && cartId && (
          <button 
            onClick={startScanner} 
            className="w-14 h-14 bg-emerald-600 rounded-2xl shadow-4xl flex items-center justify-center hover:scale-110 active:scale-90 transition-all border-[4px] border-slate-950 lg:hidden"
          >
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h2M4 8h16" strokeWidth={2.5}/></svg>
          </button>
        )}
        <button 
          onClick={() => setIsChatOpen(!isChatOpen)} 
          className="w-16 h-16 lg:w-20 lg:h-20 bg-indigo-600 rounded-[1.5rem] lg:rounded-[2.5rem] shadow-4xl flex items-center justify-center hover:scale-110 active:scale-90 transition-all border-[5px] lg:border-[6px] border-slate-950 group"
        >
          {isChatOpen ? <span className="text-3xl lg:text-4xl font-black italic">×</span> : <div className="text-3xl lg:text-4xl group-hover:rotate-12 transition-transform">🤖</div>}
        </button>
      </div>

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .shadow-4xl { box-shadow: 0 50px 100px -20px rgba(0,0,0,0.9); }
        @keyframes scan { 0%, 100% { top: 20%; } 50% { top: 80%; } }
      `}</style>
    </div>
  );
};

export default App;
