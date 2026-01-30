
import React from 'react';

const Header: React.FC = () => {
  return (
    <header className="bg-gradient-to-r from-blue-700 to-blue-600 text-white shadow-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-white p-2 rounded-lg shadow-inner">
             <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.989-2.386l-.548-.547z" />
             </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Smart Retail GenAI</h1>
            <p className="text-xs text-blue-100 font-medium opacity-80 uppercase tracking-widest">Intelligence Platform</p>
          </div>
        </div>
        
        <nav className="hidden md:flex space-x-8">
          <a href="#" className="text-sm font-semibold hover:text-blue-200 transition">Dashboard</a>
          <a href="#" className="text-sm font-semibold hover:text-blue-200 transition">Inventory</a>
          <a href="#" className="text-sm font-semibold hover:text-blue-200 transition">Customers</a>
          <a href="#" className="text-sm font-semibold hover:text-blue-200 transition">Intelligence</a>
        </nav>

        <div className="flex items-center space-x-4">
          <button className="bg-blue-500 hover:bg-blue-400 p-2 rounded-full transition relative">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
             </svg>
             <span className="absolute top-0 right-0 block h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-blue-600"></span>
          </button>
          <div className="h-8 w-8 rounded-full bg-blue-400 border-2 border-white flex items-center justify-center font-bold text-xs">VS</div>
        </div>
      </div>
    </header>
  );
};

export default Header;
