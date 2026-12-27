import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAppData } from '../context/AppDataContext'
import BrandLogo from '../components/ui/BrandLogo'
import StrawberryHeroIllustration from '../components/ui/StrawberryHeroIllustration'

/**
 * Layar Awal – Pilih Peran (rute `/`) bertema Berry Slate.
 * Centered Split Card dengan pemisah gelombang vertikal organik antara panel putih & merah.
 * Tanpa autentikasi/password sesuai kontrak API v5.0.
 */
export default function RoleSelectPage() {
  const { setRole } = useAppData()
  const navigate = useNavigate()

  const handleSelectHub = () => {
    setRole('HUB')
    navigate('/hub')
  }

  const handleSelectBuyer = () => {
    setRole('PEMBELI')
    navigate('/pembeli/katalog')
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#F7F8FA] via-[#F2F4F7] to-[#EAEDF2] flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
      {/* Lingkaran dekoratif latar abu-abu sangat halus */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 overflow-hidden"
      >
        <span className="absolute -top-24 left-[18%] w-56 h-56 rounded-full bg-white/55 blur-[1px]" />
        <span className="absolute top-[22%] left-[8%] w-16 h-16 rounded-full bg-[#DDE2E9]/70" />
        <span className="absolute -bottom-32 -left-24 w-[360px] h-[360px] rounded-full bg-[#DCE0E7]/75" />
        <span className="absolute -bottom-24 -right-16 w-[280px] h-[280px] rounded-full bg-[#E3E7EE]/80" />
        <span className="absolute top-[14%] right-[10%] w-20 h-20 rounded-full bg-[#E4E7EE]/55" />
      </div>

      {/* Centered Split Card */}
      <main className="relative z-10 w-full max-w-[1000px] rounded-[24px] bg-[#A5283A] shadow-[0_24px_64px_-16px_rgba(20,26,33,0.16)] overflow-hidden flex flex-col md:flex-row md:min-h-[510px]">
        {/* Panel Kiri (~42%): Putih + Brand + Ilustrasi Stroberi */}
        <section className="relative w-full md:w-[42%] bg-white px-7 pt-7 pb-8 sm:px-8 sm:pt-8 md:pb-8 flex flex-col justify-between shrink-0">
          {/* Gelembung pastel sangat halus di sekitar ilustrasi */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 overflow-hidden"
          >
            <span className="absolute top-16 left-5 w-20 h-20 rounded-full bg-[#EFF1F4]/70" />
            <span className="absolute top-28 right-4 w-12 h-12 rounded-full bg-[#FDEAE9]/70" />
            <span className="absolute bottom-16 left-6 w-14 h-14 rounded-full bg-[#DBF5FF]/45" />
            <span className="absolute bottom-8 right-6 w-24 h-24 rounded-full bg-[#EFF1F4]/75" />
          </div>

          {/* Pojok kiri atas: BerryMark + ColdChain OS */}
          <div className="relative z-10">
            <BrandLogo
              iconClassName="w-[20px] h-[22px]"
              textClassName="text-[17px] font-bold tracking-[-0.015em] text-[#141A21]"
            />
          </div>

          {/* Tengah: Ilustrasi stroberi di atas blob abu-biru lembut */}
          <div className="relative z-10 my-5 md:my-auto flex items-center justify-center py-2">
            <StrawberryHeroIllustration className="w-[210px] h-[202px] sm:w-[240px] sm:h-[232px] md:w-[258px] md:h-[248px]" />
          </div>

          {/* Spacer kecil penyeimbang vertikal pada desktop */}
          <div className="hidden md:block h-4" aria-hidden="true" />

          {/* Pemisah gelombang vertikal organik ke panel merah (Desktop >= md) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 36 520"
            preserveAspectRatio="none"
            className="hidden md:block pointer-events-none absolute top-0 -right-[34px] h-full w-[36px] z-20"
          >
            <path
              d="M0,0 L16,0 C6,72 4,148 16,222 C27,290 6,368 15,442 C18,472 24,498 28,520 L0,520 Z"
              fill="#FFFFFF"
            />
          </svg>

          {/* Pemisah gelombang horizontal halus (Mobile < md) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 24"
            preserveAspectRatio="none"
            className="md:hidden pointer-events-none absolute left-0 -bottom-[22px] w-full h-[24px] z-20"
          >
            <path
              d="M0,0 L400,0 L400,10 C310,24 220,2 130,14 C70,22 30,18 0,10 Z"
              fill="#FFFFFF"
            />
          </svg>
        </section>

        {/* Panel Kanan (~58%): Crimson #A5283A + Headline + 2 Kartu Peran */}
        <section className="relative w-full md:w-[58%] bg-[#A5283A] px-6 pt-11 pb-9 sm:px-9 md:pl-16 md:pr-11 md:py-12 flex flex-col justify-center overflow-hidden">
          {/* Lingkaran dekoratif tipis bernuansa merah */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 overflow-hidden"
          >
            <span className="absolute -top-16 -right-14 w-64 h-64 rounded-full bg-white/[0.045]" />
            <span className="absolute bottom-6 right-7 w-28 h-28 rounded-full bg-white/[0.04]" />
            <span className="absolute -bottom-10 left-12 w-32 h-32 rounded-full bg-black/[0.06]" />
          </div>

          <div className="relative z-10">
            <h1 className="font-display font-semibold text-[36px] sm:text-[42px] md:text-[44px] leading-[1.06] tracking-[-0.01em] text-white">
              Panen terkelola
              <br />
              Petani sejahtera
            </h1>

            <div className="mt-7 space-y-4">
              {/* Kartu 1: Masuk sebagai Pengelola */}
              <article className="bg-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_8px_24px_rgba(20,26,33,0.12)]">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[#141A21] leading-snug">
                    Masuk sebagai Pengelola
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-[1.48] text-[#44474B]">
                    Kelola setoran petani, pantau umur simpan cold storage, dan
                    setujui pengiriman.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSelectHub}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#AE2D3F] hover:bg-[#932333] px-4 py-2.5 text-[13px] font-medium text-white shrink-0 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AE2D3F]"
                >
                  <span>Buka Beranda</span>
                  <ArrowRight aria-hidden="true" className="w-4 h-4" />
                </button>
              </article>

              {/* Kartu 2: Masuk sebagai Pembeli */}
              <article className="bg-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_8px_24px_rgba(20,26,33,0.12)]">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[#141A21] leading-snug">
                    Masuk sebagai Pembeli
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-[1.48] text-[#44474B]">
                    Lihat ketersediaan stok harian per grade dan ajukan
                    pemesanan langsung ke hub.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSelectBuyer}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#004E5E] hover:bg-[#003A46] px-4 py-2.5 text-[13px] font-medium text-white shrink-0 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004E5E]"
                >
                  <span>Jelajahi Katalog</span>
                  <ArrowRight aria-hidden="true" className="w-4 h-4" />
                </button>
              </article>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
