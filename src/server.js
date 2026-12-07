const express = require("express");
const swaggerUi = require("swagger-ui-express");
const openapi = require("./openapi");

const PORT = Number(process.env.PORT) || 3000;
// To'lov uchun ajratilgan vaqt (soniya). Standart: 10 daqiqa = 600 soniya.
// Tez sinash uchun: CHECKOUT_SECONDS=30 npm start
const CHECKOUT_SECONDS = Number(process.env.CHECKOUT_SECONDS) || 600;
// Konsolga qolgan vaqtni necha soniyada bir chiqarish (standart: har soniya)
const LOG_EVERY_SECONDS = Number(process.env.LOG_EVERY_SECONDS) || 1;

// ---------------------------------------------------------------------------
// Ma'lumotlar (xotirada, server qayta ishga tushsa tozalanadi)
// ---------------------------------------------------------------------------
const products = [
  { id: 1, name: "Smartfon Samsung Galaxy A55 8/256GB", price: 4899000, stock: 10 },
  { id: 2, name: "Simsiz quloqchin JBL Tune 520BT", price: 549000, stock: 25 },
  { id: 3, name: "Elektr choynak Xiaomi Mi Kettle", price: 289000, stock: 15 },
  { id: 4, name: "Erkaklar krossovkasi, 42-o'lcham", price: 399000, stock: 8 },
  { id: 5, name: "Kir yuvish kukuni Ariel 6 kg", price: 159000, stock: 40 },
];
const cart = new Map(); // productId -> quantity (bitta umumiy demo savat)
const orders = new Map(); // orderId -> order
const timers = new Map(); // orderId -> intervalId
let nextOrderId = 1001;

const DELIVERY = {
  pickup_point: { label: "Topshirish punktiga", price: 0 },
  courier: { label: "Kuryer orqali uyga", price: 25000 },
};
const PAYMENT_METHODS = ["uzum_card", "uzcard", "humo", "uzum_nasiya", "cash"];

// ---------------------------------------------------------------------------
// Yordamchi funksiyalar
// ---------------------------------------------------------------------------
const fmtSum = (n) => n.toLocaleString("ru-RU").replace(/,/g, " ") + " so'm";
const fmtTime = (sec) =>
  `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
const findProduct = (id) => products.find((p) => p.id === Number(id));

function cartView() {
  const items = [...cart.entries()].map(([productId, quantity]) => {
    const p = findProduct(productId);
    return { productId, name: p.name, price: p.price, quantity, subtotal: p.price * quantity };
  });
  const total = items.reduce((s, i) => s + i.subtotal, 0);
  return { items, itemsCount: items.reduce((s, i) => s + i.quantity, 0), total };
}

function remainingSeconds(order) {
  return Math.max(0, Math.ceil((order.expiresAt - Date.now()) / 1000));
}

function orderView(order) {
  const view = { ...order, expiresAt: new Date(order.expiresAt).toISOString() };
  if (order.status === "awaiting_payment") {
    const left = remainingSeconds(order);
    view.remainingSeconds = left;
    view.remainingTime = fmtTime(left);
  }
  return view;
}

function releaseStock(order) {
  for (const item of order.items) findProduct(item.productId).stock += item.quantity;
}

function stopTimer(orderId) {
  clearInterval(timers.get(orderId));
  timers.delete(orderId);
}

// ---------------------------------------------------------------------------
// 10 daqiqalik checkout taymeri (konsolda)
// ---------------------------------------------------------------------------
function startCheckoutTimer(order) {
  console.log("\n==================================================");
  console.log(`🛒 CHECKOUT boshlandi! Buyurtma #${order.id}`);
  console.log(`   Summa: ${fmtSum(order.total)}`);
  console.log(`   To'lov uchun vaqt: ${fmtTime(CHECKOUT_SECONDS)} (daq:son)`);
  console.log("==================================================");

  const intervalId = setInterval(() => {
    const left = remainingSeconds(order);

    if (left <= 0) {
      stopTimer(order.id);
      order.status = "expired";
      releaseStock(order);
      console.log("\n##################################################");
      console.log(`⏰ VAQT TUGADI! Buyurtma #${order.id} uchun ${fmtTime(CHECKOUT_SECONDS)} o'tdi.`);
      console.log("   To'lov qilinmadi — buyurtma bekor qilindi, mahsulotlar omborga qaytarildi.");
      console.log("##################################################\n");
      return;
    }

    const elapsed = CHECKOUT_SECONDS - left;
    if (elapsed % LOG_EVERY_SECONDS === 0) {
      console.log(`⏳ Buyurtma #${order.id} — qolgan vaqt: ${fmtTime(left)}`);
    }
  }, 1000);

  timers.set(order.id, intervalId);
}

// ---------------------------------------------------------------------------
// Express ilova va marshrutlar
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json());

app.get("/", (req, res) => res.redirect("/api-docs"));
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: "Checkout API" }));
app.get("/openapi.json", (req, res) => res.json(openapi));

// Mahsulotlar
app.get("/api/products", (req, res) => res.json(products));

// Savat
app.get("/api/cart", (req, res) => res.json(cartView()));

app.post("/api/cart/items", (req, res) => {
  const { productId, quantity = 1 } = req.body || {};
  const p = findProduct(productId);
  if (!p) return res.status(404).json({ error: "Mahsulot topilmadi" });
  if (!Number.isInteger(quantity) || quantity < 1)
    return res.status(400).json({ error: "quantity musbat butun son bo'lishi kerak" });
  const newQty = (cart.get(p.id) || 0) + quantity;
  if (newQty > p.stock)
    return res.status(409).json({ error: `Omborda faqat ${p.stock} dona bor` });
  cart.set(p.id, newQty);
  res.status(201).json(cartView());
});

app.delete("/api/cart/items/:productId", (req, res) => {
  const id = Number(req.params.productId);
  if (!cart.has(id)) return res.status(404).json({ error: "Bu mahsulot savatda yo'q" });
  cart.delete(id);
  res.json(cartView());
});

app.delete("/api/cart", (req, res) => {
  cart.clear();
  res.json(cartView());
});

// CHECKOUT — buyurtma yaratadi va 10 daqiqalik taymerni ishga tushiradi
app.post("/api/checkout", (req, res) => {
  const { fullName, phone, address, deliveryType = "pickup_point", paymentMethod = "uzum_card" } =
    req.body || {};

  if (cart.size === 0) return res.status(400).json({ error: "Savat bo'sh" });
  if (!fullName || !String(fullName).trim())
    return res.status(400).json({ error: "fullName majburiy" });
  if (!/^\+998\d{9}$/.test(String(phone || "")))
    return res.status(400).json({ error: "phone +998XXXXXXXXX formatida bo'lishi kerak" });
  if (!DELIVERY[deliveryType])
    return res.status(400).json({ error: `deliveryType: ${Object.keys(DELIVERY).join(", ")}` });
  if (deliveryType === "courier" && !address)
    return res.status(400).json({ error: "Kuryer yetkazishi uchun address majburiy" });
  if (!PAYMENT_METHODS.includes(paymentMethod))
    return res.status(400).json({ error: `paymentMethod: ${PAYMENT_METHODS.join(", ")}` });

  const { items, total: itemsTotal } = cartView();
  for (const item of items) {
    if (item.quantity > findProduct(item.productId).stock)
      return res.status(409).json({ error: `${item.name}: omborda yetarli emas` });
  }
  // Mahsulotlarni band qilish (to'lov kutilayotgan paytda)
  for (const item of items) findProduct(item.productId).stock -= item.quantity;

  const deliveryPrice = DELIVERY[deliveryType].price;
  const now = Date.now();
  const order = {
    id: nextOrderId++,
    status: "awaiting_payment",
    customer: { fullName: String(fullName).trim(), phone },
    delivery: { type: deliveryType, label: DELIVERY[deliveryType].label, address: address || null, price: deliveryPrice },
    paymentMethod,
    items,
    itemsTotal,
    total: itemsTotal + deliveryPrice,
    createdAt: new Date(now).toISOString(),
    expiresAt: now + CHECKOUT_SECONDS * 1000,
  };
  orders.set(order.id, order);
  cart.clear();

  startCheckoutTimer(order);

  res.status(201).json({
    message: `Buyurtma yaratildi. To'lovni ${fmtTime(CHECKOUT_SECONDS)} ichida amalga oshiring.`,
    order: orderView(order),
  });
});

// Buyurtmalar
app.get("/api/orders", (req, res) => res.json([...orders.values()].map(orderView)));

app.get("/api/orders/:id", (req, res) => {
  const order = orders.get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Buyurtma topilmadi" });
  res.json(orderView(order));
});

app.post("/api/orders/:id/pay", (req, res) => {
  const order = orders.get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Buyurtma topilmadi" });
  if (order.status === "expired")
    return res.status(410).json({ error: "Vaqt tugadi! Buyurtma bekor qilingan, qaytadan checkout qiling." });
  if (order.status !== "awaiting_payment")
    return res.status(409).json({ error: `Buyurtma holati: ${order.status}` });

  stopTimer(order.id);
  order.status = "paid";
  order.paidAt = new Date().toISOString();
  console.log(`\n✅ Buyurtma #${order.id} to'landi (${fmtSum(order.total)}). Taymer to'xtatildi.\n`);
  res.json({ message: "To'lov muvaffaqiyatli o'tdi", order: orderView(order) });
});

app.post("/api/orders/:id/cancel", (req, res) => {
  const order = orders.get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Buyurtma topilmadi" });
  if (order.status !== "awaiting_payment")
    return res.status(409).json({ error: `Bekor qilib bo'lmaydi, holati: ${order.status}` });

  stopTimer(order.id);
  order.status = "cancelled";
  releaseStock(order);
  console.log(`\n❌ Buyurtma #${order.id} foydalanuvchi tomonidan bekor qilindi. Taymer to'xtatildi.\n`);
  res.json({ message: "Buyurtma bekor qilindi", order: orderView(order) });
});

app.listen(PORT, () => {
  console.log(`Server ishga tushdi: http://localhost:${PORT}`);
  console.log(`Swagger UI:         http://localhost:${PORT}/api-docs`);
  console.log(`Checkout taymeri:   ${fmtTime(CHECKOUT_SECONDS)}`);
});
