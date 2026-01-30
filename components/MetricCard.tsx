
import React from 'react';
import { MetricCardProps } from '../types';

const MetricCard: React.FC<MetricCardProps> = ({ label, value, change, isPositive, icon }) => {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 transition hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-500 text-sm font-medium mb-1 uppercase tracking-wider">{label}</p>
          <h3 className="text-3xl font-bold text-slate-900">{value}</h3>
          {change && (
            <div className={`flex items-center mt-2 text-sm font-semibold ${isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
              <svg className={`w-4 h-4 mr-1 ${isPositive ? '' : 'rotate-180'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
              {change}
            </div>
          )}
        </div>
        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
          {icon}
        </div>
      </div>
    </div>
  );
};

export default MetricCard;
