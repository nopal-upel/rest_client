

import { Link } from "react-router-dom";
import { ArrowLeft } from "@phosphor-icons/react";

export default function TermsOfService() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-400 hover:text-white mb-8 transition">
          <ArrowLeft size={20} /> Kembali
        </Link>
        
        <h1 className="text-4xl font-bold mb-2">Syarat dan Ketentuan</h1>
        <p className="text-gray-500 mb-8">Terakhir diperbarui: 15 Januari 2026</p>
        
        <div className="prose prose-invert prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Penerimaan Syarat</h2>
            <p className="text-gray-300 leading-relaxed">
              Dengan mengakses dan menggunakan layanan Plix ("layanan"), Anda setuju untuk 
              terikat oleh Syarat dan Ketentuan ini. Jika Anda tidak setuju dengan syarat ini, 
              jangan menggunakan layanan kami.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. Penggunaan Layanan</h2>
            <p className="text-gray-300 leading-relaxed mb-4">Anda setuju untuk:</p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li>Menggunakan layanan hanya untuk tujuan hukum dan sesuai dengan syarat ini</li>
              <li>Tidak menyalah-gunakan layanan dengan cara yang dapat merusak, membebani, atau mengganggu operasional</li>
              <li>Tidak mengakses konten yang diizinkan oleh hukum atau hak kekayaan intelektual</li>
              <li>Tidak mencoba mengakses area yang diamanatkan tanpa otorisasi</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. Hak Kekayaan Intelektual</h2>
            <p className="text-gray-300 leading-relaxed">
              Semua konten film, serial, logo, merek dagang, dan materi lain yang tersedia 
              di Plix adalah milik dari pemegang hak masing-masing. Penggunaan konten tanpa 
              izin dilarang keras.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Akun Pengguna</h2>
            <p className="text-gray-300 leading-relaxed">
              Anda bertanggung jawab atas kerahasiaan kata sandi akun Anda dan semua aktivitas 
              yang terjadi di bawah akun tersebut. Kami tidak bertanggung jawab atas kerugian 
              yang diakibatkan oleh penggunaan akun Anda oleh pihak yang tidak berwenang.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Pembatalan Layanan</h2>
            <p className="text-gray-300 leading-relaxed">
              Kami berhak menghentikan atau menghapus akun Anda yang melanggar syarat dan 
              ketentuan ini, tanpa pemberitahuan sebelumnya.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">6. Batasan Tanggung Jawab</h2>
            <p className="text-gray-300 leading-relaxed">
              Plix tidak bertanggung jawab atas kerugian langsung, tidak langsung, atau 
              insidental yang timbul dari penggunaan layanan. Layanan disediakan "sebagaimana 
              adanya" tanpa jaminan.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">7. Hukum yang Berlaku</h2>
            <p className="text-gray-300 leading-relaxed">
              Syarat dan ketentuan ini diatur oleh hukum Indonesia. Setiap sengketa akan 
              diselesaikan melalui pengadilan yang berwenang di Indonesia.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">8. Perubahan Syarat</h2>
            <p className="text-gray-300 leading-relaxed">
              Kami dapat mengubah syarat dan ketentuan ini sewaktu-waktu. Perubahan akan 
              diumumkan di halaman ini. Penggunaan berkelanjutan Anda setelah perubahan 
              berarti Anda menerima syarat yang baru.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">9. Hubungi Kami</h2>
            <p className="text-gray-300 leading-relaxed">
              Jika Anda memiliki pertanyaan tentang syarat dan ketentuan ini, silakan hubungi 
              kami di: support@plix.example.com
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}