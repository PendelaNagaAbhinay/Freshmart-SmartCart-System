
import { UserAccount, Order, CartItem, SalesReport } from './types';
import { PRODUCTS } from './constants';

const USERS_KEY = 'smartcart_users';
const ORDERS_KEY = 'smartcart_orders';
const GUEST_DATA_KEY = 'smartcart_guest_cart';
const ACTIVE_CART_ID_KEY = 'smartcart_active_id';

export const db = {
  init: () => {
    if (!localStorage.getItem(USERS_KEY)) {
      const mockUsers: UserAccount[] = Array.from({ length: 100 }).map((_, i) => ({
        name: `Customer ${i + 1}`,
        email: `customer${i + 1}@smartcart.com`,
        mobile: `9800000${i.toString().padStart(3, '0')}`,
        address: `${i + 10} Galaxy Road, SmartCart Square`,
        loyaltyId: `LID-${2000 + i}`,
        loyaltyPoints: Math.floor(Math.random() * 500)
      }));
      localStorage.setItem(USERS_KEY, JSON.stringify(mockUsers));
    }

    if (!localStorage.getItem(ORDERS_KEY)) {
      const initialOrders: Order[] = [
        {
          id: 'SC-INIT-1',
          cartId: 'SC-OFFLINE-INIT',
          userId: 'customer1@smartcart.com',
          items: [{ ...PRODUCTS[0], quantity: 2 }, { ...PRODUCTS[1], quantity: 1 }],
          total: 500,
          discount: 0,
          loyaltyUsed: 0,
          finalTotal: 500,
          date: new Date().toISOString()
        }
      ];
      localStorage.setItem(ORDERS_KEY, JSON.stringify(initialOrders));
    }
  },

  getUsers: (): UserAccount[] => JSON.parse(localStorage.getItem(USERS_KEY) || '[]'),
  getOrders: (): Order[] => JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]'),

  findUser: (id: string): UserAccount | null => {
    const users = db.getUsers();
    const cleanId = id.trim().toLowerCase();
    if (!cleanId) return null;
    return users.find(u => u.email.toLowerCase() === cleanId || u.loyaltyId.toLowerCase() === cleanId) || null;
  },

  register: (user: UserAccount) => {
    const users = db.getUsers();
    users.push(user);
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  },

  saveOrder: (order: Order) => {
    const orders = db.getOrders();
    orders.push(order);
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    
    const users = db.getUsers();
    const userIdx = users.findIndex(u => u.email === order.userId || u.loyaltyId === order.userId);
    if (userIdx !== -1) {
      users[userIdx].loyaltyPoints = Math.max(0, users[userIdx].loyaltyPoints - order.loyaltyUsed);
      users[userIdx].loyaltyPoints += Math.floor(order.finalTotal / 20);
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }
  },

  getSalesReport: (): SalesReport => {
    const orders = db.getOrders();
    const now = new Date();
    const oneDay = 24 * 60 * 60 * 1000;
    const sevenDays = oneDay * 7;

    const daily = orders
      .filter(o => (now.getTime() - new Date(o.date).getTime()) < oneDay)
      .reduce((sum, o) => sum + o.finalTotal, 0);

    const weekly = orders
      .filter(o => (now.getTime() - new Date(o.date).getTime()) < sevenDays)
      .reduce((sum, o) => sum + o.finalTotal, 0);

    const productCounts: { [key: string]: number } = {};
    orders.forEach(o => {
      o.items.forEach(i => {
        productCounts[i.name] = (productCounts[i.name] || 0) + i.quantity;
      });
    });

    const topProducts = Object.entries(productCounts)
      .map(([name, sales]) => ({ name, sales }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 5);

    const comparisonData = [
      { label: 'Grains', current: Math.floor(weekly * 0.4) || 5000, lastYear: 4200 },
      { label: 'Oil', current: Math.floor(weekly * 0.3) || 3000, lastYear: 3500 },
      { label: 'Snacks', current: Math.floor(weekly * 0.2) || 1200, lastYear: 1000 }
    ];

    return {
      daily: daily || (orders.length > 0 ? orders[0].finalTotal : 0),
      weekly: weekly || (orders.length > 0 ? orders.reduce((s, o) => s + o.finalTotal, 0) : 0),
      topProducts: topProducts.length > 0 ? topProducts : [{ name: 'N/A', sales: 0 }],
      seasonalInsights: "Predicting a 15% increase in Grain volume based on previous annual cycles.",
      comparisonData
    };
  },

  getGuestData: (): CartItem[] => JSON.parse(localStorage.getItem(GUEST_DATA_KEY) || '[]'),
  saveGuestData: (cart: CartItem[]) => localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(cart)),
  clearGuestData: () => localStorage.removeItem(GUEST_DATA_KEY),

  getCartId: (): string | null => localStorage.getItem(ACTIVE_CART_ID_KEY),
  saveCartId: (id: string) => localStorage.setItem(ACTIVE_CART_ID_KEY, id),
  clearCartId: () => localStorage.removeItem(ACTIVE_CART_ID_KEY)
};
