import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAppData } from '../context/AppDataContext'
import BrandLogo from '../components/ui/BrandLogo'
import FadeUp from '../components/ui/FadeUp'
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
    <div className="min-h-screen bg-[#F7F8FA] text-[#141A21] flex flex-col sm:flex-row sm:items-center sm:justify-center md:items-start lg:items-center">
      <div className="w-full max-w-[1280px] mx-auto px-4 pt-6 pb-4 sm:px-10 sm:py-10 md:px-[56px] md:py-[44px] lg:px-[72px] lg:py-10">
        {/* Brand pojok kiri atas */}
        <FadeUp>
          <header>
            <BrandLogo
              iconClassName="w-[32px] h-[32px]"
              textClassName="text-[22px] font-semibold leading-[28px] tracking-[-0.01em] text-[#141A21]"
            />
          </header>
        </FadeUp>

        {/* Headline utama */}
        <main className="mt-[22px] sm:mt-9 md:mt-[40px] lg:mt-[38px]">
          <FadeUp delay={50}>
            <h1 className="font-display font-semibold text-[48px] sm:text-[52px] md:text-[76px] lg:text-[64px] leading-[48px] sm:leading-[1.06] md:leading-[74px] lg:leading-[1.06] tracking-[-0.015em] text-[#141A21]">
              Panen terkelola,
              <br className="sm:hidden md:inline lg:hidden" /> petani sejahtera.
            </h1>
          </FadeUp>

          {/* Dua kartu solid Pengelola Hub & Pembeli (1 kolom bertumpuk di Mobile & Tablet, 2 kolom di Desktop) */}
          <FadeUp delay={100}>
          <div className="mt-[22px] sm:mt-10 md:mt-[44px] lg:mt-[42px] grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6 md:gap-5 lg:gap-6">
            {/* Kartu 1: Pengelola Hub (#AE2D3F) */}
            <article className="relative overflow-hidden rounded-[24px] sm:rounded-[32px] bg-[#AE2D3F] p-5 sm:p-9 h-[332px] sm:h-auto sm:min-h-[440px] md:h-[405px] md:min-h-0 lg:h-[544px] flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute left-[148px] top-[72px] sm:left-[34%] sm:top-[20.5%] md:left-[44.7%] md:top-[30px] lg:left-[34%] lg:top-[20.5%] flex items-center justify-center"
              >
                <div className="rotate-12">
                  <img
                    src={pengelolaWatermark}
                    alt=""
                    className="w-[242px] h-[309px] sm:w-[350px] sm:h-[447px] md:w-[403.2px] md:h-[515.2px] max-w-none"
                  />
                </div>
              </div>

              <div className="relative z-10 flex flex-col gap-1 sm:gap-2">
                <h2 className="font-display font-semibold text-[36px] sm:text-[46px] md:text-[52px] leading-[40px] sm:leading-[1.08] md:leading-[56px] lg:leading-[1.08] tracking-[-0.01em] text-white">
                  Pengelola Hub
                </h2>
                <p className="text-[14px] sm:text-[16px] font-normal leading-[20px] sm:leading-[24px] text-white/88 max-w-[230px] sm:max-w-[280px]">
                  Kelola setoran, umur simpan, dan pengiriman.
                </p>
              </div>

              <div className="relative z-10 pt-8">
                <button
                  type="button"
                  onClick={handleSelectHub}
                  className="inline-flex items-center gap-2 rounded-[8px] bg-white hover:bg-[#F7F8FA] pl-[18px] pr-[16px] sm:pl-[22px] sm:pr-[20px] py-[13px] text-[14px] font-semibold leading-[20px] text-[#AE2D3F] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>Buka Beranda</span>
                  <ArrowRight aria-hidden="true" className="w-[18px] h-[18px]" />
                </button>
              </div>
            </article>

            {/* Kartu 2: Pembeli (#004E5E) */}
            <article className="relative overflow-hidden rounded-[24px] sm:rounded-[32px] bg-[#004E5E] p-5 sm:p-9 h-[332px] sm:h-auto sm:min-h-[440px] md:h-[405px] md:min-h-0 lg:h-[544px] flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute left-[170px] top-[62px] sm:left-[33.2%] sm:top-[17%] md:left-[44.7%] md:top-[14px] lg:left-[33.2%] lg:top-[17%] flex items-center justify-center"
              >
                <div className="rotate-12">
                  <img
                    src={pembeliWatermark}
                    alt=""
                    className="w-[242px] h-[309px] sm:w-[350px] sm:h-[447px] md:w-[403.2px] md:h-[515.2px] max-w-none"
                  />
                </div>
              </div>

              <div className="relative z-10 flex flex-col gap-1 sm:gap-2">
                <h2 className="font-display font-semibold text-[36px] sm:text-[46px] md:text-[52px] leading-[40px] sm:leading-[1.08] md:leading-[56px] lg:leading-[1.08] tracking-[-0.01em] text-white">
                  Pembeli
                </h2>
                <p className="text-[14px] sm:text-[16px] font-normal leading-[20px] sm:leading-[24px] text-white/88 max-w-[230px] sm:max-w-[280px]">
                  Lihat stok harian dan pesan langsung ke hub.
                </p>
              </div>

              <div className="relative z-10 pt-8">
                <button
                  type="button"
                  onClick={handleSelectBuyer}
                  className="inline-flex items-center gap-2 rounded-[8px] bg-white hover:bg-[#F7F8FA] pl-[18px] pr-[16px] sm:pl-[22px] sm:pr-[20px] py-[13px] text-[14px] font-semibold leading-[20px] text-[#004E5E] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>Jelajahi Katalog</span>
                  <ArrowRight aria-hidden="true" className="w-[18px] h-[18px]" />
                </button>
              </div>
            </article>
          </div>
          </FadeUp>
        </main>
      </div>
    </div>
  )
}
