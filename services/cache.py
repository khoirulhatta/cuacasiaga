"""Penyimpanan sementara (cache) di memori dengan masa berlaku.

Tujuan (NFR-04): menghemat kuota API gratis dan mempercepat halaman.
Catatan: di Vercel (serverless), memori ini hanya bertahan selama server
masih "hangat". Itu cukup membantu, tetapi bukan jaminan data selalu ada.
"""
import threading
import time


class TTLCache:
    """Menyimpan nilai bersama waktu kedaluwarsa (TTL = time to live, dalam detik)."""

    def __init__(self, ttl_detik=1800, jam=time.monotonic, batas_item=None):
        self.ttl = ttl_detik
        self._jam = jam          # fungsi pengambil waktu (bisa diganti saat pengujian)
        self.batas_item = batas_item
        self._data = {}          # kunci -> (nilai, waktu_kedaluwarsa)
        self._kunci = threading.Lock()

    def _bersihkan_kedaluwarsa(self, sekarang):
        habis = [k for k, (_, kedaluwarsa) in self._data.items() if sekarang >= kedaluwarsa]
        for k in habis:
            del self._data[k]

    def ambil(self, kunci):
        """Mengembalikan nilai bila masih berlaku, atau None bila kosong/kedaluwarsa."""
        with self._kunci:
            item = self._data.get(kunci)
            if item is None:
                return None
            nilai, kedaluwarsa = item
            if self._jam() >= kedaluwarsa:
                del self._data[kunci]
                return None
            return nilai

    def simpan(self, kunci, nilai, ttl_detik=None):
        with self._kunci:
            sekarang = self._jam()
            if self.batas_item is not None and len(self._data) >= self.batas_item and kunci not in self._data:
                self._bersihkan_kedaluwarsa(sekarang)
                while len(self._data) >= self.batas_item:
                    kunci_terlama = next(iter(self._data))
                    del self._data[kunci_terlama]
            ttl = self.ttl if ttl_detik is None else ttl_detik
            self._data[kunci] = (nilai, sekarang + ttl)

    def kosongkan(self):
        with self._kunci:
            self._data.clear()