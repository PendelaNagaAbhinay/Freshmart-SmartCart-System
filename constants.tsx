
import { Product, Bundle } from './types';

// Export categories as CATEGORIES for usage in other components
export const CATEGORIES = ['Grains', 'Oil', 'Spices', 'Bakery', 'Meat', 'Dairy', 'Snacks', 'Beverage', 'Decor', 'Essentials'];

export const PRODUCTS: Product[] = Array.from({ length: 100 }).map((_, i) => {
  const cat = CATEGORIES[i % CATEGORIES.length];
  const aisles = ['A', 'B', 'G', 'M', 'D', 'S', 'E'];
  const aisle = aisles[i % aisles.length] + (Math.floor(i/10) + 1);
  const rack = 'R' + ((i % 5) + 1);
  
  let name = `${cat} Selection ${i + 1}`;
  if (i === 0) name = "Premium Basmati Rice";
  if (i === 1) name = "Refined Sunflower Oil";
  if (i === 2) name = "Organic Moong Dal";
  if (i === 3) name = "Chicken Curry Masala";
  if (i === 4) name = "Fresh Broiler Chicken";
  if (i === 5) name = "Artisan Sourdough";
  if (i === 6) name = "Farm Fresh Milk";
  if (i === 7) name = "Sparkling Apple Juice";
  if (i === 8) name = "Party Garland Lights";
  if (i === 9) name = "Biodegradable Plates";

  return {
    id: `p${i + 1}`,
    name,
    category: cat,
    price: 50 + (i * 15),
    aisle,
    rack,
    image: `https://loremflickr.com/400/400/${cat.toLowerCase()}?lock=${i}`,
    description: `High quality ${cat} selection for your daily needs.`
  };
});

export const BUNDLES: Bundle[] = [
  { id: 'b1', name: 'Fehmart Birthday Bash', icon: '🎂', description: 'Everything for a perfect birthday.', items: [
    { productId: 'p1', isMandatory: true }, { productId: 'p2', isMandatory: true }, { productId: 'p10', isMandatory: true },
    { productId: 'p21', isMandatory: false }, { productId: 'p31', isMandatory: false }, { productId: 'p41', isMandatory: false }
  ]},
  { id: 'b2', name: 'BBQ Weekend', icon: '🍖', description: 'Fire up the grill.', items: [
    { productId: 'p11', isMandatory: true }, { productId: 'p12', isMandatory: true }, { productId: 'p5', isMandatory: true },
    { productId: 'p15', isMandatory: false }, { productId: 'p25', isMandatory: false }
  ]},
  { id: 'b3', name: 'Traditional Feast', icon: '🥘', description: 'Authentic flavors for family.', items: [
    { productId: 'p1', isMandatory: true }, { productId: 'p2', isMandatory: true }, { productId: 'p3', isMandatory: true },
    { productId: 'p4', isMandatory: true }, { productId: 'p17', isMandatory: false }
  ]},
  { id: 'b4', name: 'Movie Night', icon: '🍿', description: 'Perfect snack combo.', items: [
    { productId: 'p10', isMandatory: true }, { productId: 'p23', isMandatory: true }, { productId: 'p28', isMandatory: true }
  ]},
  { id: 'b5', name: 'Breakfast Kit', icon: '☕', description: 'Start your day healthy.', items: [
    { productId: 'p6', isMandatory: true }, { productId: 'p14', isMandatory: true }, { productId: 'p16', isMandatory: true }
  ]},
  { id: 'b6', name: 'Festive Prep', icon: '🪔', description: 'Celebrate with Fehmart.', items: [
    { productId: 'p9', isMandatory: true }, { productId: 'p30', isMandatory: true }, { productId: 'p17', isMandatory: true }
  ]},
  { id: 'b7', name: 'Health Pack', icon: '🥗', description: 'Organic and fresh.', items: [
    // Fixed typo: iMandatory corrected to isMandatory
    { productId: 'p3', isMandatory: true }, { productId: 'p16', isMandatory: true }, { productId: 'p20', isMandatory: true }
  ]},
  { id: 'b8', name: 'Cleaning Bundle', icon: '🧹', description: 'Keep it sparkling.', items: [
    { productId: 'p10', isMandatory: true }, { productId: 'p22', isMandatory: true }, { productId: 'p24', isMandatory: true }
  ]},
  { id: 'b9', name: 'Party Decor', icon: '🎈', description: 'Brighten up any room.', items: [
    { productId: 'p9', isMandatory: true }, { productId: 'p21', isMandatory: true }, { productId: 'p30', isMandatory: true }
  ]},
  { id: 'b10', name: 'Dairy Fresh', icon: '🥛', description: 'Farm to table dairy.', items: [
    { productId: 'p7', isMandatory: true }, { productId: 'p15', isMandatory: true }, { productId: 'p16', isMandatory: true }
  ]}
];
