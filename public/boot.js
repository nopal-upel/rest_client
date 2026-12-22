import init from "/plix.js";

init().catch((error) => {
  console.error(error);
  document.getElementById("root").textContent =
    "Plix gagal dimuat. Periksa koneksi dan muat ulang halaman.";
});
