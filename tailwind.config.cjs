// Colours are literal space-separated RGB so Tailwind's opacity modifiers produce valid CSS.
// Keep them in step with the tokens at the top of src/styles/tailwind.css.
const rgb = (triplet) => `rgb(${triplet} / <alpha-value>)`

module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Luxury tonal palette: ivory and sand surfaces, deep navy, champagne gold, misty blue-grey.
        paper: { DEFAULT: rgb('247 244 238'), deep: rgb('239 233 223') },
        ink: { DEFAULT: rgb('20 26 40'), muted: rgb('84 88 100') },
        navy: { DEFAULT: rgb('18 33 61'), hover: rgb('34 52 86') },
        peach: { DEFAULT: rgb('236 224 200'), deep: rgb('104 76 30') },
        sky: { DEFAULT: rgb('233 237 241'), bright: rgb('176 146 92') },
        line: { DEFAULT: rgb('224 217 205') },
        gold: { DEFAULT: rgb('176 146 92'), soft: rgb('226 210 176') },
        // Legacy names kept for the questionnaire and report styles.
        brand: {
          DEFAULT: rgb('25 76 125'),
          deep: rgb('16 38 74'),
          night: rgb('10 21 45'),
          sky: rgb('104 198 255'),
          mist: rgb('188 225 255'),
          tint: rgb('226 242 255'),
        },
        cream: { DEFAULT: rgb('248 246 242'), soft: rgb('244 242 238'), warm: rgb('228 220 210') },
        ca: {
          deep: rgb('22 40 75'),
          brand: rgb('25 76 125'),
          sky: rgb('104 198 255'),
          mist: rgb('188 225 255'),
          tint: rgb('222 235 246'),
          accent: rgb('246 221 200'),
          ink700: rgb('46 58 81'),
          ink500: rgb('75 85 102'),
          line: rgb('213 219 231'),
          wash: rgb('243 239 233'),
        },
        accent: { DEFAULT: rgb('251 188 94'), soft: rgb('255 213 140'), bold: rgb('203 133 32') },
        neutral: {
          900: rgb('25 36 51'),
          700: rgb('52 62 80'),
          500: rgb('75 85 102'),
          300: rgb('182 191 210'),
          200: rgb('226 220 211'),
          100: rgb('243 239 233'),
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Fraunces Variable"', '"Fraunces"', 'Georgia', 'serif'],
        serif: ['"Fraunces Variable"', '"Fraunces"', 'Georgia', 'serif'],
      },
      boxShadow: {
        glass: '0 32px 76px rgba(10, 21, 45, 0.22)',
        glow: '0 26px 58px rgba(25, 76, 125, 0.22)',
        'glow-soft': '0 18px 46px rgba(16, 38, 74, 0.14)',
        soft: '0 18px 46px rgba(16, 38, 74, 0.10)',
      },
    },
  },
  plugins: [],
}
