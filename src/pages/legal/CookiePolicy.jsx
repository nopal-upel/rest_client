

import { Link } from "react-router-dom";
import { ArrowLeft, Cookie } from "@phosphor-icons/react";

export default function CookiePolicy() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-400 hover:text-white mb-8 transition">
          <ArrowLeft size={20} /> Kembali
        </Link>
        
        <div className="flex items-center gap-3 mb-2">
          <Cookie size={32} className="text-yellow-500" />
          <h1 className="text-4xl font-bold">Kebijakan Cookie</h1>
        </div>
        <p className="text-gray-500 mb-8">Terakhir diperbarui: 15 Januari 2026</p>
        
        <div className="prose prose-invert prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Apa itu Cookie?</h2>
            <p className="text-gray-300 leading-relaxed">
              Cookie adalah file teks kecil yang disimpan di perangkat Anda saat Anda mengunjungi 
              situs web. Cookie membantu situs web mengingat preferensi Anda dan meningkatkan 
              pengalaman pengguna.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. Jenis Cookie yang Kami Gunakan</h2>
            <div className="space-y-4">
              <div className="bg-gray-900 p-4 rounded-lg border border-gray-800">
                <h3 className="font-semibold text-lg mb-2">Cookie Esensial (Wajib)</h3>
                <p className="text-gray-300">Diperlukan untuk fungsi dasar situs: autentikasi, keamanan, preferensi cookie.</p>
              </div>
              <div className="bg-gray-900 p-4 rounded-lg border border-gray-800">
                <h3 className="font-semibold text-lg mb-2">Cookie Performa</h3>
                <p className="text-gray-300">Mengumpulkan data anonim tentang penggunaan situs untuk meningkatkan performa.</p>
              </div>
              <div className="bg-gray-900 p-4 rounded-lg border border-gray-800">
                <h3 className="font-semibold text-lg mb-2">Cookie Fungsional</h3>
                <p className="text-gray-300">Mengingat preferensi Anda (bahasa, tema, volume player, kualitas video).</p>
              </div>
              <div className="bg-gray-900 p-4 rounded-lg border border-gray-800">
                <h3 className="font-semibold text-lg mb-2">Cookie Pemasaran/Analytics</h3>
                <p className="text-gray-300">Digunakan untuk analisis penggunaan dan personalisasi konten (dengan persetujuan).</p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. Cookie Spesifik yang Digunakan</h2>
            <table className="w-full text-left text-gray-300 border-collapse">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="pb-2">Nama Cookie</th>
                  <th className="pb-2">Tujuan</th>
                  <th className="pb-2">Kedaluwarsa</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-800">
                  <td className="py-2 font-mono">plix_at</td>
                  <td>Access token JWT untuk autentikasi</td>
                  <td>15 menit</td>
                </tr>
                <tr className="border-b border-gray-800">
                  <td className="py-2 font-mono">plix_rt</td>
                  <td>Refresh token JWT</td>
                  <td>7 hari</td>
                </tr>
                <tr className="border-b border-gray-800">
                  <td className="py-2 font-mono">plix_csrf</td>
                  <td>CSRF protection token</td>
                  <td>7 hari</td>
                </tr>
                <tr className="border-b border-gray-800">
                  <td className="py-2 font-mono">plix_prefs</td>
                  <td>Preferensi pengguna (tema, bahasa, kualitas)</td>
                  <td>1 tahun</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Mengelola Cookie</h2>
            <p className="text-gray-300 leading-relaxed mb-4">
              Anda dapat mengelola cookie melalui:
            </p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li>Pengaturan browser (hapus/blokir cookie)</li>
              <li>Banner cookie di situs kami (accept/reject)</li>
              <li>Mode incognito/private browsing</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Persetujuan</h2>
            <p className="text-gray-300 leading-relaxed">
              Dengan terus menggunakan Plix setelah melihat banner cookie, Anda menyetujui 
              penggunaan cookie sesuai kebijakan ini. Anda dapat menarik persetujuan kapan saja.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}