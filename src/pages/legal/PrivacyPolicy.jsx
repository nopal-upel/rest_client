

import { Link } from "react-router-dom";
import { ArrowLeft } from "@phosphor-icons/react";

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-400 hover:text-white mb-8 transition">
          <ArrowLeft size={20} /> Kembali
        </Link>
        
        <h1 className="text-4xl font-bold mb-2">Kebijakan Privasi</h1>
        <p className="text-gray-500 mb-8">Terakhir diperbarui: 15 Januari 2026</p>
        
        <div className="prose prose-invert prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Pengantar</h2>
            <p className="text-gray-300 leading-relaxed">
              Plix ("kami", "kita", "milik kami") berkomitmen untuk melindungi privasi pengguna kami. 
              Kebijakan privasi ini menjelaskan bagaimana kami mengumpulkan, menggunakan, dan 
              membagi informasi Anda saat menggunakan layanan streaming film dan serial kami.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. Informasi yang Kami Kumpulkan</h2>
            <p className="text-gray-300 leading-relaxed mb-4">Kami mengumpulkan informasi berikut:</p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li><strong>Informasi akun:</strong> Nama, alamat email, dan kata sandi yang Anda berikan saat registrasi.</li>
              <li><strong>Informasi penonton:</strong> Riwayat film yang ditonton, preferensi, dan riwayat pencarian.</li>
              <li><strong>Informasi perangkat:</strong> Alamat IP, type browser, sistem operasi, dan informasi perangkat lainnya.</li>
              <li><strong>Informasi penggunaan:</strong> Waktu akses, halaman yang dikunjungi, dan fitur yang digunakan.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. Bagaimana Kami Menggunakan Informasi</h2>
            <p className="text-gray-300 leading-relaxed mb-4">Kami menggunakan informasi Anda untuk:</p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li>Menyediakan dan meningkatkan layanan streaming kami</li>
              <li>Menyesuaikan rekomendasi film dan serial untuk Anda</li>
              <li>Berkomunikasi dengan Anda tentang pembaruan layanan</li>
              <li>Menanggapi permintaan dukungan pelanggan</li>
              <li>Menganalisis pola penggunaan untuk meningkatkan pengalaman pengguna</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Berbagi Informasi</h2>
            <p className="text-gray-300 leading-relaxed">
              Kami tidak menjual, menyewakan, atau membagi informasi pribadi Anda kepada pihak ketiga 
              tanpa persetujuan Anda, kecuali dalam keadaan yang diwajibkan oleh hukum atau untuk 
              menyediakan layanan (seperti provider streaming yang terintegrasi).
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Keamanan Data</h2>
            <p className="text-gray-300 leading-relaxed">
              Kami mengambil langkah-langkah keamanan yang tepat untuk melindungi informasi Anda 
              dari akses yang tidak sah, Penggunaan cookie, enkripsi data, dan firewall diterapkan 
              untuk menjaga kerahasiaan informasi Anda.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">6. Hak Anda</h2>
            <p className="text-gray-300 leading-relaxed mb-4">Anda memiliki hak untuk:</p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li>Mengakses informasi pribadi yang kami simpan tentang Anda</li>
              <li>Memperbarui atau mengoreksi informasi yang tidak akurat</li>
              <li>Mengajukan permintaan untuk menghapus informasi Anda</li>
              <li>Menolak penggunaan informasi untuk tujuan pemasaran</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">7. Cookie</h2>
            <p className="text-gray-300 leading-relaxed">
              Kami menggunakan cookie untuk meningkatkan pengalaman pengguna, menyimpan preferensi 
              Anda, dan menganalisis trafik situs. Anda dapat mengelola preferensi cookie melalui 
              pengaturan browser Anda.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">8. Perubahan Kebijakan</h2>
            <p className="text-gray-300 leading-relaxed">
              Kami dapat memperbarui kebijakan privasi ini dari waktu ke waktu. Perubahan akan 
              diumumkan di halaman ini dan/atau melalui notifikasi di aplikasi.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">9. Hubungi Kami</h2>
            <p className="text-gray-300 leading-relaxed">
              Jika Anda memiliki pertanyaan tentang kebijakan privasi ini, silakan hubungi kami di: 
              privacy@plix.example.com
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}