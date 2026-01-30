
import React from 'react';

export type AppStep = 
  | 'start'
  | 'login_gate'
  | 'member_login'
  | 'admin_login'
  | 'registration'
  | 'otp_verify'
  | 'cart_activation' // New step: Mandatory Cart ID generation
  | 'mode_select'
  | 'bundle_list'
  | 'bundle_detail'
  | 'missing_items'
  | 'regular_shop'
  | 'cart_review'
  | 'store_map'
  | 'final_query'
  | 'thank_you'
  | 'product_locator'
  | 'admin_dashboard';

export interface UserAccount {
  name: string;
  email: string;
  mobile: string;
  address: string;
  loyaltyId: string;
  loyaltyPoints: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  aisle: string;
  rack: string;
  image: string;
  description: string;
  aiReason?: string;
}

export interface CartItem extends Product {
  quantity: number;
}

export interface Order {
  id: string;
  cartId: string; // Track the session cart ID
  userId: string;
  items: CartItem[];
  total: number;
  discount: number;
  loyaltyUsed: number;
  finalTotal: number;
  date: string;
}

export interface BundleItem {
  productId: string;
  isMandatory: boolean;
}

export interface Bundle {
  id: string;
  name: string;
  icon: string;
  description: string;
  items: BundleItem[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  products?: Product[];
}

export interface SalesReport {
  daily: number;
  weekly: number;
  topProducts: {name: string, sales: number}[];
  seasonalInsights: string;
  comparisonData: { label: string; current: number; lastYear: number }[];
}

export interface MetricCardProps {
  label: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  icon: React.ReactNode;
}
