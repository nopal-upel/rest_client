

import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Lock, UserCheck, WarningCircle } from "@phosphor-icons/react";

export default function AgeGate() {
  const navigate = useNavigate();
  const location = useLocation();
  const [verified, setVerified] = useState(false);
  const [showError, setShowError] = useState(false);
  const from = location.state?.from?.pathname || "/";

  const handleVerify = (isAdult) => {
    if (isAdult) {
      localStorage.setItem("plix_age_verified", "true");
      localStorage.setItem("plix_age_verified_at", Date.now().toString());
      setVerified(true);
      navigate(from, { replace: true });
    } else {
      setShowError(true);
      setTimeout(() => {
        navigate("/", { replace: true });
      }, 3000);
    }
  };
  if (typeof window !== "undefined") {
    const ageVerified = localStorage.getItem("plix_age_verified");
    const verifiedAt = localStorage.getItem("plix_age_verified_at");
    const oneYear = 365 * 24 * 60 * 60 * 1000;
    
    if (ageVerified === "true" && verifiedAt && Date.now() - parseInt(verifiedAt) < oneYear) {
      navigate(from, { replace: true });
      return null;
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-950/80 backdrop-blur-sm rounded-2xl border border-gray-800 p-8 text-center">
          <div className="mx-auto mb-6 w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center">
            <WarningCircle size={32} className="text-red-500" />
          </div>
          
          <h1 className="text-3xl font-bold mb-2">Verifikasi Usia</h1>
          <p className="text-gray-400 mb-8">
            Konten di platform ini mungkin mengandung materi dewasa. 
            Anda harus berusia <strong>18+</strong> untuk melanjutkan.
          </p>

          {showError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400">
              <p>Anda harus berusia 18+ untuk mengakses konten ini.</p>
              <p className="text-sm mt-1">Anda akan diarahkan ke halaman utama dalam 3 detik...</p>
            </div>
          )}

          <div className="space-y-4">
            <button
              onClick={() => handleVerify(true)}
              className="w-full py-3 px-6 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <UserCheck size={20} /> Saya berusia 18 tahun atau lebih
            </button>
            
            <button
              onClick={() => handleVerify(false)}
              className="w-full py-3 px-6 bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <Lock size={20} /> Saya di bawah 18 tahun
            </button>
          </div>

          <p className="mt-6 text-sm text-gray-500">
            Dengan melanjutkan, Anda menyetujui 
            <Link to="/terms" className="text-red-500 hover:underline">Syarat & Ketentuan</Link> 
            dan 
            <Link to="/privacy" className="text-red-500 hover:underline">Kebijakan Privasi</Link>
          </p>
        </div>
      </div>
    </div>
  );
}