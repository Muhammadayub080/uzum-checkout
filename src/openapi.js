// Swagger UI uchun OpenAPI 3.0 spetsifikatsiyasi
const idParam = (name, desc) => ({
  name,
  in: "path",
  required: true,
  description: desc,
  schema: { type: "integer" },
});
const json = (schema, example) => ({
  "application/json": { schema, ...(example ? { example } : {}) },
});
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const error = (description) => ({ description, content: json(ref("Error")) });

module.exports = {
  openapi: "3.0.3",
  info: {
    title: "Marketplace Checkout API",
    version: "1.0.0",
    description:
      "Uzum Market uslubidagi checkout jarayoni (o'quv loyihasi).\n\n" +
      "**Sinash tartibi:**\n" +
      "1. `GET /api/products` — mahsulotlarni ko'ring\n" +
      "2. `POST /api/cart/items` — savatga qo'shing\n" +
      "3. `POST /api/checkout` — buyurtma yarating → **server konsolida 10 daqiqalik taymer boshlanadi**\n" +
      "4. `GET /api/orders/{id}` — qolgan vaqtni ko'ring\n" +
      "5. `POST /api/orders/{id}/pay` — to'lang (taymer to'xtaydi)\n\n" +
      "Agar 10 daqiqa ichida to'lanmasa, konsolda **⏰ VAQT TUGADI!** xabari chiqadi va buyurtma `expired` bo'ladi.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "Mahsulotlar" },
    { name: "Savat" },
    { name: "Checkout" },
    { name: "Buyurtmalar" },
  ],
  paths: {
    "/api/products": {
      get: {
        tags: ["Mahsulotlar"],
        summary: "Barcha mahsulotlar",
        responses: { 200: { description: "Ro'yxat", content: json({ type: "array", items: ref("Product") }) } },
      },
    },
    "/api/cart": {
      get: {
        tags: ["Savat"],
        summary: "Savatni ko'rish",
        responses: { 200: { description: "Savat", content: json(ref("Cart")) } },
      },
      delete: {
        tags: ["Savat"],
        summary: "Savatni tozalash",
        responses: { 200: { description: "Bo'sh savat", content: json(ref("Cart")) } },
      },
    },
    "/api/cart/items": {
      post: {
        tags: ["Savat"],
        summary: "Savatga mahsulot qo'shish",
        requestBody: {
          required: true,
          content: json(
            {
              type: "object",
              required: ["productId"],
              properties: {
                productId: { type: "integer" },
                quantity: { type: "integer", minimum: 1, default: 1 },
              },
            },
            { productId: 1, quantity: 1 }
          ),
        },
        responses: {
          201: { description: "Yangilangan savat", content: json(ref("Cart")) },
          400: error("Noto'g'ri miqdor"),
          404: error("Mahsulot topilmadi"),
          409: error("Omborda yetarli emas"),
        },
      },
    },
    "/api/cart/items/{productId}": {
      delete: {
        tags: ["Savat"],
        summary: "Savatdan mahsulotni olib tashlash",
        parameters: [idParam("productId", "Mahsulot ID")],
        responses: {
          200: { description: "Yangilangan savat", content: json(ref("Cart")) },
          404: error("Savatda yo'q"),
        },
      },
    },
    "/api/checkout": {
      post: {
        tags: ["Checkout"],
        summary: "Rasmiylashtirish — 10 daqiqalik to'lov taymerini boshlaydi",
        description:
          "Savatdagi mahsulotlardan buyurtma yaratadi, mahsulotlarni band qiladi va server konsolida " +
          "10 daqiqalik teskari sanoqni boshlaydi. Vaqt tugasa — konsolda **VAQT TUGADI!** e'loni chiqadi.",
        requestBody: {
          required: true,
          content: json(ref("CheckoutRequest"), {
            fullName: "Aliyev Vali",
            phone: "+998901234567",
            deliveryType: "courier",
            address: "Toshkent sh., Chilonzor tumani, 9-kvartal, 12-uy",
            paymentMethod: "uzum_card",
          }),
        },
        responses: {
          201: {
            description: "Buyurtma yaratildi, taymer boshlandi",
            content: json({
              type: "object",
              properties: { message: { type: "string" }, order: ref("Order") },
            }),
          },
          400: error("Savat bo'sh yoki ma'lumotlar noto'g'ri"),
          409: error("Omborda yetarli emas"),
        },
      },
    },
    "/api/orders": {
      get: {
        tags: ["Buyurtmalar"],
        summary: "Barcha buyurtmalar",
        responses: { 200: { description: "Ro'yxat", content: json({ type: "array", items: ref("Order") }) } },
      },
    },
    "/api/orders/{id}": {
      get: {
        tags: ["Buyurtmalar"],
        summary: "Buyurtma holati va qolgan vaqt",
        parameters: [idParam("id", "Buyurtma ID (masalan 1001)")],
        responses: { 200: { description: "Buyurtma", content: json(ref("Order")) }, 404: error("Topilmadi") },
      },
    },
    "/api/orders/{id}/pay": {
      post: {
        tags: ["Buyurtmalar"],
        summary: "To'lash (taymerni to'xtatadi)",
        parameters: [idParam("id", "Buyurtma ID")],
        responses: {
          200: { description: "To'landi" },
          404: error("Topilmadi"),
          409: error("Holati to'lovga mos emas"),
          410: error("Vaqt tugagan — buyurtma bekor qilingan"),
        },
      },
    },
    "/api/orders/{id}/cancel": {
      post: {
        tags: ["Buyurtmalar"],
        summary: "Bekor qilish (taymerni to'xtatadi)",
        parameters: [idParam("id", "Buyurtma ID")],
        responses: { 200: { description: "Bekor qilindi" }, 404: error("Topilmadi"), 409: error("Bekor qilib bo'lmaydi") },
      },
    },
  },
  components: {
    schemas: {
      Error: { type: "object", properties: { error: { type: "string" } } },
      Product: {
        type: "object",
        properties: {
          id: { type: "integer" },
          name: { type: "string" },
          price: { type: "integer", description: "so'm" },
          stock: { type: "integer" },
        },
      },
      CartItem: {
        type: "object",
        properties: {
          productId: { type: "integer" },
          name: { type: "string" },
          price: { type: "integer" },
          quantity: { type: "integer" },
          subtotal: { type: "integer" },
        },
      },
      Cart: {
        type: "object",
        properties: {
          items: { type: "array", items: ref("CartItem") },
          itemsCount: { type: "integer" },
          total: { type: "integer" },
        },
      },
      CheckoutRequest: {
        type: "object",
        required: ["fullName", "phone"],
        properties: {
          fullName: { type: "string" },
          phone: { type: "string", pattern: "^\\+998\\d{9}$" },
          deliveryType: { type: "string", enum: ["pickup_point", "courier"], default: "pickup_point" },
          address: { type: "string", description: "courier uchun majburiy" },
          paymentMethod: {
            type: "string",
            enum: ["uzum_card", "uzcard", "humo", "uzum_nasiya", "cash"],
            default: "uzum_card",
          },
        },
      },
      Order: {
        type: "object",
        properties: {
          id: { type: "integer" },
          status: { type: "string", enum: ["awaiting_payment", "paid", "cancelled", "expired"] },
          customer: { type: "object", properties: { fullName: { type: "string" }, phone: { type: "string" } } },
          delivery: {
            type: "object",
            properties: {
              type: { type: "string" },
              label: { type: "string" },
              address: { type: "string", nullable: true },
              price: { type: "integer" },
            },
          },
          paymentMethod: { type: "string" },
          items: { type: "array", items: ref("CartItem") },
          itemsTotal: { type: "integer" },
          total: { type: "integer" },
          createdAt: { type: "string", format: "date-time" },
          expiresAt: { type: "string", format: "date-time" },
          remainingSeconds: { type: "integer", description: "Faqat awaiting_payment holatida" },
          remainingTime: { type: "string", example: "09:42" },
        },
      },
    },
  },
};
