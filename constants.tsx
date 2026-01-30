
import { Product, Bundle } from './types';

export const CATEGORIES = [
  'Bakery',
  'Party Supplies',
  'Confectionery',
  'Beverages',
  'Snacks',
  'Disposable Tableware',
  'Condiments',
  'Cooking Oils',
  'Meat',
  'Dairy',
  'Vegetables',
  'Grilling Supplies',
  'Spices',
  'Grains & Flours',
  'Puja Essentials',
  'Nuts & Seeds',
  'Sweeteners',
  'Health Foods',
  'Cleaning Supplies'
];

const RAW_PRODUCTS = [
  // 1. Smart Birthday (p1-p10)
  { name: "Birthday Cake", sub: "Bakery", img: "https://images.unsplash.com/photo-1578985543846-ea04a74c57f4?auto=format&fit=crop&q=80&w=400", price: 850 },
  { name: "Candles", sub: "Party Supplies", img: "https://images.unsplash.com/photo-1541692255823-4903328e1926?auto=format&fit=crop&q=80&w=400", price: 120 },
  { name: "Balloons", sub: "Party Supplies", img: "https://images.unsplash.com/photo-1530103043960-ef38714abb15?auto=format&fit=crop&q=80&w=400", price: 150 },
  { name: "Chocolates", sub: "Confectionery", img: "https://images.unsplash.com/photo-1511381939415-e44015466834?auto=format&fit=crop&q=80&w=400", price: 350 },
  { name: "Soft Drinks", sub: "Beverages", img: "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&q=80&w=400", price: 95 },
  { name: "Chips", sub: "Snacks", img: "https://images.unsplash.com/photo-1566478431375-7fe90403e913?auto=format&fit=crop&q=80&w=400", price: 40 },
  { name: "Paper Plates", sub: "Disposable Tableware", img: "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Disposable Cups", sub: "Disposable Tableware", img: "https://images.unsplash.com/photo-1516062423079-7ca13cdc7f5a?auto=format&fit=crop&q=80&w=400", price: 140 },
  { name: "Party Hats", sub: "Party Supplies", img: "https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&q=80&w=400", price: 220 },
  { name: "Gift Wrap", sub: "Party Supplies", img: "https://images.unsplash.com/photo-1549465220-1d8c9d9c4701?auto=format&fit=crop&q=80&w=400", price: 60 },

  // 2. BBQ Weekend (p11-p20)
  { name: "Barbecue Sauce", sub: "Condiments", img: "https://images.unsplash.com/photo-1594911775166-4e0e56277948?auto=format&fit=crop&q=80&w=400", price: 280 },
  { name: "Cooking Oil", sub: "Cooking Oils", img: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&q=80&w=400", price: 190 },
  { name: "Chicken", sub: "Meat", img: "https://images.unsplash.com/photo-1587593810167-a84920ea0781?auto=format&fit=crop&q=80&w=400", price: 450 },
  { name: "Paneer", sub: "Dairy", img: "https://images.unsplash.com/photo-1628088062854-d1870b4553da?auto=format&fit=crop&q=80&w=400", price: 210 },
  { name: "Bell Peppers", sub: "Vegetables", img: "https://images.unsplash.com/photo-1566275529824-cca6d00a030b?auto=format&fit=crop&q=80&w=400", price: 110 },
  { name: "Onions", sub: "Vegetables", img: "https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&q=80&w=400", price: 80 },
  { name: "Skewers", sub: "Grilling Supplies", img: "https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&q=80&w=400", price: 160 },
  { name: "Charcoal", sub: "Grilling Supplies", img: "https://images.unsplash.com/photo-1545653715-4927289f688e?auto=format&fit=crop&q=80&w=400", price: 320 },
  { name: "Corn", sub: "Vegetables", img: "https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&q=80&w=400", price: 60 },
  { name: "Marinade Masala", sub: "Spices", img: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&q=80&w=400", price: 45 },

  // 3. Traditional Fest (p21-p30)
  { name: "Rice", sub: "Grains & Flours", img: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&q=80&w=400", price: 220 },
  { name: "Wheat Flour", sub: "Grains & Flours", img: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Pulses", sub: "Grains & Flours", img: "https://images.unsplash.com/photo-1515942400420-2b98fed1f515?auto=format&fit=crop&q=80&w=400", price: 140 },
  { name: "Ghee", sub: "Dairy", img: "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&q=80&w=400", price: 650 },
  { name: "Jaggery", sub: "Confectionery", img: "https://images.unsplash.com/photo-1621258667503-4905d4f23b71?auto=format&fit=crop&q=80&w=400", price: 90 },
  { name: "Dry Chillies", sub: "Spices", img: "https://images.unsplash.com/photo-1588165171080-c89acfa5ee83?auto=format&fit=crop&q=80&w=400", price: 70 },
  { name: "Turmeric Powder", sub: "Spices", img: "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&q=80&w=400", price: 40 },
  { name: "Kumkum", sub: "Puja Essentials", img: "https://images.unsplash.com/photo-1614725064898-967a57a09101?auto=format&fit=crop&q=80&w=400", price: 20 },
  { name: "Incense Sticks", sub: "Puja Essentials", img: "https://images.unsplash.com/photo-1602165004383-29479b187515?auto=format&fit=crop&q=80&w=400", price: 110 },
  { name: "Oil Lamp (Diya)", sub: "Puja Essentials", img: "https://images.unsplash.com/photo-1543362906-acfc16c67564?auto=format&fit=crop&q=80&w=400", price: 30 },

  // 4. Festive Prep (p31-p40)
  { name: "Sugar", sub: "Sweeteners", img: "https://images.unsplash.com/photo-1581441363689-1f3c3c414635?auto=format&fit=crop&q=80&w=400", price: 50 },
  { name: "Refined Oil", sub: "Cooking Oils", img: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&q=80&w=400", price: 160 },
  { name: "Cashews", sub: "Nuts & Seeds", img: "https://images.unsplash.com/photo-1599490659213-e2b9527bb087?auto=format&fit=crop&q=80&w=400", price: 400 },
  { name: "Raisins", sub: "Nuts & Seeds", img: "https://images.unsplash.com/photo-1585435465945-bef5a9edaa2c?auto=format&fit=crop&q=80&w=400", price: 200 },
  { name: "Almonds", sub: "Nuts & Seeds", img: "https://images.unsplash.com/photo-1508061253366-f7da158b6d46?auto=format&fit=crop&q=80&w=400", price: 350 },
  { name: "Cardamom", sub: "Spices", img: "https://images.unsplash.com/photo-1599940824399-b87987ceb72a?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Cloves", sub: "Spices", img: "https://images.unsplash.com/photo-1600100411894-099459523e71?auto=format&fit=crop&q=80&w=400", price: 120 },
  { name: "Besan", sub: "Grains & Flours", img: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&q=80&w=400", price: 90 },
  { name: "Semolina (Rava)", sub: "Grains & Flours", img: "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&q=80&w=400", price: 60 },
  { name: "Food Color", sub: "Confectionery", img: "https://images.unsplash.com/photo-1516233758813-a38d024919c5?auto=format&fit=crop&q=80&w=400", price: 45 },

  // 5. Health Pack (p41-p50)
  { name: "Oats", sub: "Health Foods", img: "https://images.unsplash.com/photo-1586444248902-2f64eddf13cf?auto=format&fit=crop&q=80&w=400", price: 210 },
  { name: "Brown Rice", sub: "Health Foods", img: "https://images.unsplash.com/photo-1512180519104-a15d6c84131b?auto=format&fit=crop&q=80&w=400", price: 130 },
  { name: "Honey", sub: "Health Foods", img: "https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&q=80&w=400", price: 320 },
  { name: "Green Tea", sub: "Beverages", img: "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&q=80&w=400", price: 280 },
  { name: "Almonds", sub: "Health Foods", img: "https://images.unsplash.com/photo-1508061253366-f7da158b6d46?auto=format&fit=crop&q=80&w=400", price: 400 },
  { name: "Walnuts", sub: "Health Foods", img: "https://images.unsplash.com/photo-1589114934421-3d7219c95ad6?auto=format&fit=crop&q=80&w=400", price: 550 },
  { name: "Dates", sub: "Health Foods", img: "https://images.unsplash.com/photo-1528751015112-9c107f9c8d80?auto=format&fit=crop&q=80&w=400", price: 250 },
  { name: "Flax Seeds", sub: "Health Foods", img: "https://images.unsplash.com/photo-1515942621535-6893693e5069?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Olive Oil", sub: "Cooking Oils", img: "https://images.unsplash.com/photo-1462736869622-0a950119639f?auto=format&fit=crop&q=80&w=400", price: 850 },
  { name: "Multigrain Flour", sub: "Health Foods", img: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&q=80&w=400", price: 120 },

  // 6. Cleaning Bundle (p51-p60)
  { name: "Floor Cleaner", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=400", price: 190 },
  { name: "Toilet Cleaner", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584622741563-12094248a475?auto=format&fit=crop&q=80&w=400", price: 160 },
  { name: "Dish Wash Liquid", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1585832770485-e68a5dbfad52?auto=format&fit=crop&q=80&w=400", price: 140 },
  { name: "Laundry Detergent", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?auto=format&fit=crop&q=80&w=400", price: 350 },
  { name: "Phenyl", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=400", price: 120 },
  { name: "Scrub Pad", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=400", price: 30 },
  { name: "Cleaning Cloth", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=400", price: 80 },
  { name: "Glass Cleaner", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=400", price: 155 },
  { name: "Garbage Bags", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1581232227551-188a7e04048e?auto=format&fit=crop&q=80&w=400", price: 100 },
  { name: "Hand Wash", sub: "Cleaning Supplies", img: "https://images.unsplash.com/photo-1584483766114-2cea6facdf57?auto=format&fit=crop&q=80&w=400", price: 125 },

  // 7. Party (p61-p70)
  { name: "Soft Drinks", sub: "Beverages", img: "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&q=80&w=400", price: 95 },
  { name: "Juice", sub: "Beverages", img: "https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&q=80&w=400", price: 120 },
  { name: "Chips", sub: "Snacks", img: "https://images.unsplash.com/photo-1566478431375-7fe90403e913?auto=format&fit=crop&q=80&w=400", price: 40 },
  { name: "Popcorn", sub: "Snacks", img: "https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&q=80&w=400", price: 80 },
  { name: "Nachos", sub: "Snacks", img: "https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?auto=format&fit=crop&q=80&w=400", price: 130 },
  { name: "Dip Sauce", sub: "Condiments", img: "https://images.unsplash.com/photo-1594911775166-4e0e56277948?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Paper Cups", sub: "Disposable Tableware", img: "https://images.unsplash.com/photo-1516062423079-7ca13cdc7f5a?auto=format&fit=crop&q=80&w=400", price: 140 },
  { name: "Paper Plates", sub: "Disposable Tableware", img: "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Ice Cubes", sub: "Beverages", img: "https://images.unsplash.com/photo-1516746826332-902266897282?auto=format&fit=crop&q=80&w=400", price: 50 },
  { name: "Party Snacks Mix", sub: "Snacks", img: "https://images.unsplash.com/photo-1534073828943-f801091bb18c?auto=format&fit=crop&q=80&w=400", price: 210 },

  // 8. Dairy (p71-p80)
  { name: "Milk", sub: "Dairy", img: "https://images.unsplash.com/photo-1563636619-e9107da5a76a?auto=format&fit=crop&q=80&w=400", price: 60 },
  { name: "Curd", sub: "Dairy", img: "https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&q=80&w=400", price: 45 },
  { name: "Butter", sub: "Dairy", img: "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&q=80&w=400", price: 220 },
  { name: "Ghee", sub: "Dairy", img: "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&q=80&w=400", price: 650 },
  { name: "Paneer", sub: "Dairy", img: "https://images.unsplash.com/photo-1628088062854-d1870b4553da?auto=format&fit=crop&q=80&w=400", price: 210 },
  { name: "Cheese", sub: "Dairy", img: "https://images.unsplash.com/photo-1486297678162-ad2a19b05840?auto=format&fit=crop&q=80&w=400", price: 340 },
  { name: "Cream", sub: "Dairy", img: "https://images.unsplash.com/photo-1528498033373-3c6c08e93d79?auto=format&fit=crop&q=80&w=400", price: 180 },
  { name: "Buttermilk", sub: "Dairy", img: "https://images.unsplash.com/photo-1563636619-e9107da5a76a?auto=format&fit=crop&q=80&w=400", price: 35 },
  { name: "Condensed Milk", sub: "Dairy", img: "https://images.unsplash.com/photo-1563636619-e9107da5a76a?auto=format&fit=crop&q=80&w=400", price: 120 },
  { name: "Flavored Milk", sub: "Dairy", img: "https://images.unsplash.com/photo-1563636619-e9107da5a76a?auto=format&fit=crop&q=80&w=400", price: 45 }
];

export const PRODUCTS: Product[] = RAW_PRODUCTS.map((p, i) => ({
  id: `p${i + 1}`,
  name: p.name,
  category: p.sub,
  price: p.price,
  aisle: ['A', 'B', 'G', 'M', 'D', 'S', 'E'][i % 7] + (Math.floor(i / 10) + 1),
  rack: 'R' + ((i % 5) + 1),
  image: p.img,
  description: `Pure, high-quality ${p.name} from our ${p.sub} selection.`
}));

export const BUNDLES: Bundle[] = [
  { id: 'b1', name: 'Smart Birthday', icon: '🎂', description: 'Everything for a perfect birthday bash.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 1}`, isMandatory: true })) },
  { id: 'b2', name: 'BBQ Weekend', icon: '🍖', description: 'Fire up the grill this weekend.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 11}`, isMandatory: true })) },
  { id: 'b3', name: 'Traditional Fest', icon: '🥘', description: 'Authentic flavors for festive celebrations.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 21}`, isMandatory: true })) },
  { id: 'b4', name: 'Festive Prep', icon: '🪔', description: 'Stock up for festive cooking and preparation.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 31}`, isMandatory: true })) },
  { id: 'b5', name: 'Health Pack', icon: '🥗', description: 'Nutritious choices for a healthier you.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 41}`, isMandatory: true })) },
  { id: 'b6', name: 'Cleaning Bundle', icon: '🧹', description: 'Keep your home sparkling clean.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 51}`, isMandatory: true })) },
  { id: 'b7', name: 'Party', icon: '🎈', description: 'Essential snacks and drinks for any gathering.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 61}`, isMandatory: true })) },
  { id: 'b8', name: 'Dairy', icon: '🥛', description: 'Farm-fresh dairy products for daily needs.', items: Array.from({ length: 10 }).map((_, i) => ({ productId: `p${i + 71}`, isMandatory: true })) }
];
