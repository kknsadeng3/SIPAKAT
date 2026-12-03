# SIPAKAT

Sistem Informasi Pembukuan dan Akuntabilitas Terpadu.

Aplikasi pembukuan kas organisasi masyarakat berbasis React, Vite, dan Supabase.

## Fitur
- Login dan autentikasi Supabase
- Dashboard saldo kas
- Pencatatan pemasukan dan pengeluaran
- Persetujuan transaksi oleh Ketua
- Buku kas dan ringkasan laporan
- Pembatasan akses berbasis peran dan organisasi

## Menjalankan secara lokal
1. Salin `.env.example` menjadi `.env`.
2. Isi URL dan publishable key dari proyek Supabase.
3. Jalankan `npm install` lalu `npm run dev`.

## Deploy
GitHub Actions dapat membangun aplikasi untuk GitHub Pages setelah repository Pages diaktifkan pada branch `gh-pages` atau melalui workflow yang disediakan.

## Keamanan
Jangan pernah menaruh Supabase service-role key di frontend. Database menggunakan Row Level Security (RLS); akses data harus tetap divalidasi oleh kebijakan database.
