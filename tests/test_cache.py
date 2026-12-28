from services.cache import TTLCache


class JamPalsu:
    """Jam buatan agar tes bisa 'memajukan waktu' tanpa menunggu."""
    def __init__(self):
        self.sekarang = 0.0
    def __call__(self):
        return self.sekarang


def test_simpan_dan_ambil():
    cache = TTLCache(ttl_detik=60, jam=JamPalsu())
    assert cache.ambil("a") is None
    cache.simpan("a", {"nilai": 1})
    assert cache.ambil("a") == {"nilai": 1}


def test_kedaluwarsa_setelah_ttl():
    jam = JamPalsu()
    cache = TTLCache(ttl_detik=60, jam=jam)
    cache.simpan("a", "x")
    jam.sekarang = 59
    assert cache.ambil("a") == "x"
    jam.sekarang = 61
    assert cache.ambil("a") is None


def test_kosongkan():
    cache = TTLCache(ttl_detik=60, jam=JamPalsu())
    cache.simpan("a", "x")
    cache.kosongkan()
    assert cache.ambil("a") is None

def test_ambil_tepat_batas_ttl():
    jam = JamPalsu()
    cache = TTLCache(ttl_detik=60, jam=jam)
    cache.simpan("a", "x")
    jam.sekarang = 60
    assert cache.ambil("a") is None


def test_simpan_ttl_kustom():
    jam = JamPalsu()
    cache = TTLCache(ttl_detik=60, jam=jam)
    cache.simpan("b", "y", ttl_detik=10)
    jam.sekarang = 9
    assert cache.ambil("b") == "y"
    jam.sekarang = 10
    assert cache.ambil("b") is None


def test_simpan_batas_item_bersihkan_kedaluwarsa():
    jam = JamPalsu()
    cache = TTLCache(ttl_detik=10, jam=jam, batas_item=2)
    cache.simpan("a", 1)
    cache.simpan("b", 2)
    jam.sekarang = 15
    cache.simpan("c", 3)
    assert cache.ambil("a") is None
    assert cache.ambil("b") is None
    assert cache.ambil("c") == 3


def test_simpan_batas_item_hapus_terlama():
    jam = JamPalsu()
    cache = TTLCache(ttl_detik=60, jam=jam, batas_item=2)
    cache.simpan("a", 1)
    cache.simpan("b", 2)
    cache.simpan("c", 3)
    assert cache.ambil("a") is None
    assert cache.ambil("b") == 2
    assert cache.ambil("c") == 3