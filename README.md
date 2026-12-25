# Bewaji Hub — Nigerian Wholesale Provision Stock & Sales Demo

A responsive frontend Stock & Sales Dashboard built with **React**, **Vite**, **Tailwind CSS**, and **Recharts**, persisted entirely in `localStorage`.

## Quick Start

```bash
npm install
npm run dev
```

## Features

- **Dark Sidebar + Light Bento Grid Dashboard**: Sales Revenue + dark Orders Recorded card, 7-day Total Sales vertical bar chart, Electric Blue Inventory Valuation hero card with 4 color-coded mini status pills (In Stock, Low Stock, Out of Stock, Retailer Debt), Payment Breakdown progress bars (Cash, Transfer, Credit), Top Products, and Top Retailers.
- **Inventory Management**: Pre-loaded Nigerian wholesale provision SKUs (Peak Milk, Indomie Hungry Man, Golden Penny Sugar, Milo 500g, Power Oil, etc.) displaying stock in both cartons and loose pieces, with search, status filters, add/edit product form, and quick restock.
- **Record Sale & Part-Payment**: Pick or quick-add a retailer, add multiple products in cartons and/or loose pieces with live `₦` totals and negative-stock blocking, choose Cash/Transfer/Credit with full/partial/zero payment, and auto-calculate Balance Due.
- **Retailers & Debts**: Track total volume, credit balances, per-retailer ledgers, and record debt repayments in Cash or Bank Transfer.
- **Reset Demo Data**: Restore all sample products, retailers, and sales in `localStorage` with one click.
