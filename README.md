# Checkout API (Uzum Market uslubida)

Express + Swagger UI asosidagi o'quv loyihasi: savat, checkout va 10 daqiqalik to'lov taymeri.

Checkout qilinganda server konsolida 10 daqiqalik teskari sanoq boshlanadi. Vaqt ichida to'lanmasa,
konsolda **⏰ VAQT TUGADI!** e'loni chiqadi, buyurtma `expired` bo'ladi va mahsulotlar omborga qaytadi.

## Ishga tushirish

```bash
npm install
npm start
```

Swagger UI: http://localhost:3000/api-docs

Port band bo'lsa (PowerShell):

```powershell
$env:PORT=3001; npm start
```

## Sinash tartibi (Swagger UI'da)

1. `GET /api/products` — mahsulotlar
2. `POST /api/cart/items` — savatga qo'shish, masalan `{"productId": 1, "quantity": 1}`
3. `POST /api/checkout` — buyurtma yaratish, konsolda taymer boshlanadi
4. `GET /api/orders/{id}` — qolgan vaqt
5. `POST /api/orders/{id}/pay` — to'lash (taymer to'xtaydi)
6. `POST /api/orders/{id}/cancel` — bekor qilish

## Sozlamalar (muhit o'zgaruvchilari)

| O'zgaruvchi | Standart | Ma'nosi |
|---|---|---|
| `PORT` | `3000` | Server porti |
| `CHECKOUT_SECONDS` | `600` | To'lov uchun vaqt (soniya) |
| `LOG_EVERY_SECONDS` | `1` | Konsolga qolgan vaqtni necha soniyada bir chiqarish |

Ma'lumotlar xotirada saqlanadi, server qayta ishga tushsa tozalanadi.
