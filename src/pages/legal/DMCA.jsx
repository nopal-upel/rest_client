

import { Link } from "react-router-dom";
import { ArrowLeft, Copyright } from "@phosphor-icons/react";

export default function DMCA() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-400 hover:text-white mb-8 transition">
          <ArrowLeft size={20} /> Kembali
        </Link>
        
        <div className="flex items-center gap-3 mb-2">
          <Copyright size={32} className="text-red-500" />
          <h1 className="text-4xl font-bold">Kebijakan DMCA & Hak Cipta</h1>
        </div>
        <p className="text-gray-500 mb-8">Terakhir diperbarui: 15 Januari 2026</p>
        
        <div className="prose prose-invert prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Penghormatan terhadap Hak Cipta</h2>
            <p className="text-gray-300 leading-relaxed">
              Plix menghormati hak kekayaan intelektual pihak ketiga. Kami berkomitmen untuk 
              menghormati hak pemegang hak cipta dan mengambil tindakan tepat ketika kami 
              mengetahui adanya pelanggaran hak cipta di layanan kami.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. Pemberitahuan Pelanggaran (DMCA Takedown Notice)</h2>
            <p className="text-gray-300 leading-relaxed mb-4">
              Jika Anda adalah pemegang hak cipta atau bertindak atas nama pemegang hak, dan 
              Anda yakin bahwa konten di Plix melanggar hak cipta Anda, Anda dapat mengirimkan 
              pemberitahuan DMCA yang formal kepada kami dengan informasi berikut:
            </p>
            <ul className="list-disc pl-6 text-gray-300 space-y-2">
              <li>Deskripsi karya yang dilanggar</li>
              <li>Deskripsi lokasi konten yang dilanggar (URL)</li>
              <li>Informasi kontak Anda (nama, alamat email, nomor telepon)</li>
              <li>Pernyataan bahwa Anda memiliki hak cipta atau diwakilkan oleh pemegang hak</li>
              <li>Pernyataan bahwa informasi dalam pemberitahuan ini akurat</li>
              <li>Tanda tangan fisik atau digital</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. Pengirim Pemberitahuan DMCA</h2>
            <p className="text-gray-300 leading-relaxed">
              Kirimkan pemberitahuan DMCA ke: dmca@plix.example.com
              Kami akan merespons pemberitahuan dalam waktu 48 jam kerja.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Prosedur Balik (Counter-Notice)</h2>
            <p className="text-gray-300 leading-relaxed">
              Jika konten Anda dihapus karena klaim DMCA, Anda dapat mengirimkan 
              pemberitahuan balik (counter-notice) yang menggambarkan bahwa konten 
              tersebut tidak melanggar hak cipta. Kami akan meninjau counter-notice 
              dan mengambil keputusan yang adil.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Penghapusan Berulang</h2>
            <p className="text-gray-300 leading-relaxed">
              Pengguna yang secara berulang kali melanggar hak cipta akan dihapus akunnya 
              tanpa pemberitahuan sebelumnya.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}