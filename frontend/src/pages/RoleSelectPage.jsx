import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAppData } from '../context/AppDataContext'
import BrandLogo from '../components/ui/BrandLogo'
import pengelolaWatermark from '../assets/role-select/pengelola-watermark.svg'
import pembeliWatermark from '../assets/role-select/pembeli-watermark.svg'

/**
 * Layar Awal – Pilih Peran (rute `/`) Versi 3: Minimalis (Figma node 2479:194).
 * Dua kartu peran solid: Crimson (#AE2D3F) untuk Pengelola Hub & Deep Teal (#004E5E) untuk Pembeli.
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
    <div className="min-h-screen bg-[#F7F8FA] text-[#141A21] flex items-center justify-center">
      <div className="w-full max-w-[1280px] mx-auto px-5 py-8 sm:px-10 sm:py-10 lg:px-[72px] lg:py-10">
        {/* Brand pojok kiri atas */}
        <header>
          <BrandLogo
            iconClassName="w-[32px] h-[32px]"
            textClassName="text-[22px] font-semibold leading-[28px] tracking-[-0.01em] text-[#141A21]"
          />
        </header>

        {/* Headline utama */}
        <main className="mt-7 sm:mt-9 lg:mt-[38px]">
          <h1 className="font-display font-semibold text-[38px] sm:text-[52px] lg:text-[64px] leading-[1.06] tracking-[-0.015em] text-[#141A21]">
            Panen terkelola, petani sejahtera.
          </h1>

          {/* Dua kartu solid Pengelola Hub & Pembeli */}
          <div className="mt-8 sm:mt-10 lg:mt-[42px] grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Kartu 1: Pengelola Hub (#AE2D3F) */}
            <article className="relative overflow-hidden rounded-[32px] bg-[#AE2D3F] p-7 sm:p-9 min-h-[360px] sm:min-h-[440px] lg:h-[544px] flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute left-[34%] top-[20.5%] flex items-center justify-center"
              >
                <div className="rotate-12">
                  <img
                    src={pengelolaWatermark}
                    alt=""
                    className="w-[290px] h-[370px] sm:w-[350px] sm:h-[447px] lg:w-[403.2px] lg:h-[515.2px] max-w-none"
                  />
                </div>
              </div>

              <div className="relative z-10 flex flex-col gap-2">
                <h2 className="font-display font-semibold text-[38px] sm:text-[46px] lg:text-[52px] leading-[1.08] tracking-[-0.01em] text-white">
                  Pengelola Hub
                </h2>
                <p className="text-[15px] sm:text-[16px] font-normal leading-[24px] text-white/88 max-w-[280px]">
                  Kelola setoran, umur simpan, dan pengiriman.
                </p>
              </div>

              <div className="relative z-10 pt-8">
                <button
                  type="button"
                  onClick={handleSelectHub}
                  className="inline-flex items-center gap-2 rounded-[8px] bg-white hover:bg-[#F7F8FA] pl-[22px] pr-[20px] py-[13px] text-[14px] font-semibold leading-[20px] text-[#AE2D3F] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>Buka Beranda</span>
                  <ArrowRight aria-hidden="true" className="w-[18px] h-[18px]" />
                </button>
              </div>
            </article>

            {/* Kartu 2: Pembeli (#004E5E) */}
            <article className="relative overflow-hidden rounded-[32px] bg-[#004E5E] p-7 sm:p-9 min-h-[360px] sm:min-h-[440px] lg:h-[544px] flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute left-[33.2%] top-[17%] flex items-center justify-center"
              >
                <div className="rotate-12">
                  <img
                    src={pembeliWatermark}
                    alt=""
                    className="w-[290px] h-[370px] sm:w-[350px] sm:h-[447px] lg:w-[403.2px] lg:h-[515.2px] max-w-none"
                  />
                </div>
              </div>

              <div className="relative z-10 flex flex-col gap-2">
                <h2 className="font-display font-semibold text-[38px] sm:text-[46px] lg:text-[52px] leading-[1.08] tracking-[-0.01em] text-white">
                  Pembeli
                </h2>
                <p className="text-[15px] sm:text-[16px] font-normal leading-[24px] text-white/88 max-w-[280px]">
                  Lihat stok harian dan pesan langsung ke hub.
                </p>
              </div>

              <div className="relative z-10 pt-8">
                <button
                  type="button"
                  onClick={handleSelectBuyer}
                  className="inline-flex items-center gap-2 rounded-[8px] bg-white hover:bg-[#F7F8FA] pl-[22px] pr-[20px] py-[13px] text-[14px] font-semibold leading-[20px] text-[#004E5E] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>Jelajahi Katalog</span>
                  <ArrowRight aria-hidden="true" className="w-[18px] h-[18px]" />
                </button>
              </div>
            </article>
          </div>
        </main>
      </div>
    </div>
  )
}
