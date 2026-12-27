/**
 * Ilustrasi vektor tanaman stroberi matang dengan daun gelap & bunga putih
 * di atas blob abu-biru lembut (#D8E2EC) sesuai Figma Pilih Peran.
 */
export default function StrawberryHeroIllustration({ className = 'w-64 h-64' }) {
  return (
    <svg
      viewBox="0 0 280 270"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Ilustrasi panen stroberi Bedugul"
      className={className}
    >
      {/* Blob organik abu-biru lembut (#D8E2EC) */}
      <path
        d="M57 86C74 44 128 24 176 34C224 44 252 88 244 138C236 188 197 228 145 236C93 244 43 220 34 174C25 128 40 128 57 86Z"
        fill="#D8E2EC"
      />

      {/* Tangkai tanaman */}
      <g stroke="#29444E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M138 144C136 116 128 96 116 74" />
        <path d="M142 142C146 112 158 92 174 72" />
        <path d="M134 146C116 126 94 114 76 112" />
        <path d="M148 148C168 128 190 120 208 122" />
        <path d="M126 154C106 158 88 168 78 184" />
        <path d="M154 156C174 162 190 174 198 190" />
        <path d="M140 148C140 166 138 182 140 194" />
      </g>

      {/* Daun belakang kiri */}
      <g>
        <path
          d="M114 96C94 82 70 80 56 92C68 108 88 118 114 114C118 108 118 102 114 96Z"
          fill="#2B4650"
        />
        <path
          d="M110 104C94 100 78 96 64 93"
          stroke="#4F6E79"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>

      {/* Daun utama atas kiri */}
      <g>
        <path
          d="M124 94C110 70 112 46 126 32C142 46 148 70 138 94C133 98 128 98 124 94Z"
          fill="#263F49"
        />
        <path
          d="M130 92C128 72 127 54 126 39"
          stroke="#4F6E79"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M129 66L121 56M129 76L137 66M128 56L134 48"
          stroke="#4F6E79"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </g>

      {/* Daun utama kanan atas */}
      <g>
        <path
          d="M154 102C162 76 180 60 198 58C200 78 190 100 168 112C161 112 156 108 154 102Z"
          fill="#2E4B55"
        />
        <path
          d="M161 105C172 90 184 76 194 64"
          stroke="#557580"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M174 88L170 76M182 78L190 76"
          stroke="#557580"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </g>

      {/* Daun tengah kiri */}
      <g>
        <path
          d="M126 128C104 114 78 116 62 132C76 146 102 150 126 140C130 136 130 131 126 128Z"
          fill="#33525D"
        />
        <path
          d="M122 134C104 134 86 133 70 132"
          stroke="#5B7C87"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>

      {/* Daun tengah kanan */}
      <g>
        <path
          d="M160 132C182 118 206 120 222 136C208 150 184 152 160 144C156 140 156 135 160 132Z"
          fill="#263F49"
        />
        <path
          d="M164 138C182 138 198 137 214 136"
          stroke="#4E6D78"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </g>

      {/* Daun bawah samping kanan */}
      <g>
        <path
          d="M176 154C198 150 218 160 226 178C208 184 186 178 172 164C170 159 172 155 176 154Z"
          fill="#2D4A54"
        />
        <path
          d="M178 160C194 164 208 170 219 175"
          stroke="#53737E"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </g>

      {/* Daun bawah samping kiri */}
      <g>
        <path
          d="M102 156C82 152 62 162 52 178C68 184 88 180 104 166C106 161 105 157 102 156Z"
          fill="#2A444E"
        />
        <path
          d="M99 162C84 166 70 171 59 175"
          stroke="#4F6E79"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </g>

      {/* Bunga Stroberi Kecil 1 (kiri atas) */}
      <g transform="translate(96, 66)">
        <circle cx="0" cy="-6" r="4.2" fill="#FFFFFF" />
        <circle cx="5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="3.1" fill="#F2C94C" />
      </g>

      {/* Bunga Stroberi Kecil 2 (atas kanan) */}
      <g transform="translate(166, 56) scale(0.95)">
        <circle cx="0" cy="-6" r="4.2" fill="#FFFFFF" />
        <circle cx="5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="3.1" fill="#F2C94C" />
      </g>

      {/* Bunga Stroberi Kecil 3 (kanan tengah) */}
      <g transform="translate(198, 108) scale(0.85)">
        <circle cx="0" cy="-6" r="4.2" fill="#FFFFFF" />
        <circle cx="5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="3.1" fill="#F2C94C" />
      </g>

      {/* Bunga Stroberi Kecil 4 (kiri bawah) */}
      <g transform="translate(106, 178) scale(0.72)">
        <circle cx="0" cy="-6" r="4.2" fill="#FFFFFF" />
        <circle cx="5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-3.5" cy="4.8" r="4.2" fill="#FFFFFF" />
        <circle cx="-5.7" cy="-1.8" r="4.2" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="3.1" fill="#F2C94C" />
      </g>

      {/* Stroberi 1: Kiri kecil */}
      <g transform="translate(72, 166) rotate(12)">
        <path
          d="M0 4C-10 4 -15 11 -13 21C-11 30 -4 38 0 40C4 38 11 30 13 21C15 11 10 4 0 4Z"
          fill="#B63143"
        />
        <path
          d="M0 4C-4 1 -9 1 -12 5C-8 7 -4 8 0 6C4 8 8 7 12 5C9 1 4 1 0 4Z"
          fill="#263F49"
        />
        <circle cx="-5" cy="15" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="4" cy="14" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="0" cy="21" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="-4" cy="27" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="4" cy="26" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="0" cy="33" r="1" fill="#FDEAE9" fillOpacity="0.85" />
      </g>

      {/* Stroberi 2: Kanan bawah */}
      <g transform="translate(198, 174) rotate(-14)">
        <path
          d="M0 4C-10 4 -15 11 -13 21C-11 30 -4 38 0 40C4 38 11 30 13 21C15 11 10 4 0 4Z"
          fill="#B63143"
        />
        <path
          d="M0 4C-4 1 -9 1 -12 5C-8 7 -4 8 0 6C4 8 8 7 12 5C9 1 4 1 0 4Z"
          fill="#263F49"
        />
        <circle cx="-4" cy="15" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="5" cy="15" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="0" cy="21" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="-4" cy="27" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="4" cy="27" r="1.1" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="0" cy="33" r="1" fill="#FDEAE9" fillOpacity="0.85" />
      </g>

      {/* Stroberi 3: Besar tengah kiri */}
      <g transform="translate(116, 134) rotate(7)">
        <path
          d="M0 5C-15 5 -22 15 -19 29C-16 42 -6 54 0 56C6 54 16 42 19 29C22 15 15 5 0 5Z"
          fill="#AE2D3F"
        />
        <path
          d="M0 5C-6 1 -13 1 -18 7C-12 10 -6 11 0 8C6 11 12 10 18 7C13 1 6 1 0 5Z"
          fill="#253E48"
        />
        <circle cx="-8" cy="19" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="17" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="8" cy="19" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-10" cy="29" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-2" cy="27" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="7" cy="29" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-6" cy="39" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="4" cy="39" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="47" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
      </g>

      {/* Stroberi 4: Besar tengah kanan */}
      <g transform="translate(166, 138) rotate(-8)">
        <path
          d="M0 5C-14 5 -21 14 -18 28C-15 41 -6 52 0 54C6 52 15 41 18 28C21 14 14 5 0 5Z"
          fill="#B83244"
        />
        <path
          d="M0 5C-6 1 -12 1 -17 7C-11 10 -6 11 0 8C6 11 11 10 17 7C12 1 6 1 0 5Z"
          fill="#253E48"
        />
        <circle cx="-7" cy="18" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="1" cy="16" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="8" cy="19" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-9" cy="28" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="27" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="8" cy="29" r="1.3" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-5" cy="38" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="5" cy="38" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="46" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
      </g>

      {/* Stroberi 5: Bawah tengah */}
      <g transform="translate(141, 178) rotate(2)">
        <path
          d="M0 4C-12 4 -18 12 -16 24C-13 35 -5 45 0 47C5 45 13 35 16 24C18 12 12 4 0 4Z"
          fill="#A5283A"
        />
        <path
          d="M0 4C-5 1 -11 1 -15 6C-10 8 -5 9 0 7C5 9 10 8 15 6C11 1 5 1 0 4Z"
          fill="#253E48"
        />
        <circle cx="-6" cy="16" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="15" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="6" cy="16" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-7" cy="25" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="24" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="7" cy="25" r="1.2" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="-4" cy="33" r="1.1" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="4" cy="33" r="1.1" fill="#FDEAE9" fillOpacity="0.88" />
        <circle cx="0" cy="40" r="1.1" fill="#FDEAE9" fillOpacity="0.88" />
      </g>

      {/* Stroberi 6: Kecil kiri bawah */}
      <g transform="translate(96, 198) rotate(6)">
        <path
          d="M0 3C-8 3 -12 9 -10 17C-8 24 -3 31 0 32C3 31 8 24 10 17C12 9 8 3 0 3Z"
          fill="#AE2D3F"
        />
        <path
          d="M0 3C-3 1 -7 1 -9 4C-6 6 -3 6 0 5C3 6 6 6 9 4C7 1 3 1 0 3Z"
          fill="#263F49"
        />
        <circle cx="-3.5" cy="13" r="0.95" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="3.5" cy="13" r="0.95" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="0" cy="19" r="0.95" fill="#FDEAE9" fillOpacity="0.85" />
        <circle cx="0" cy="25" r="0.9" fill="#FDEAE9" fillOpacity="0.85" />
      </g>
    </svg>
  )
}
