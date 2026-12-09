// Built-in indicator catalog. Every entry is a readable Tradingwise Script (src/script-engine.js) — the legend's {}
// button opens exactly this source and the settings modal is generated from its input.* declarations.
// Built-ins are read-only: saving an edited copy from the Script Editor creates a new custom indicator.
export const CATEGORIES=[
 {id:'all',label:'Semua'},
 {id:'smart',label:'Smart Money & Struktur'},
 {id:'trend',label:'Tren'},
 {id:'momentum',label:'Momentum & Osilator'},
 {id:'volatility',label:'Volatilitas'},
 {id:'volume',label:'Volume'},
];
const s=(strings,...v)=>String.raw(strings,...v).replace(/^\n/,'');
const SCRIPTS=[
// ---------------------------------------------------------------- Smart Money & Struktur
{id:'auto-sr',name:'Auto Support & Resistance',category:'smart',aliases:'sr s&r support resistance level horizontal pivot fractal',desc:'Level S&R kuat dari pivot fractal multi-touch',source:s`
//@version=6
indicator("Auto Support & Resistance", "Auto S&R", overlay=true)
left = input.int(5, "Pivot kiri (bar)", minval=1, maxval=50)
right = input.int(5, "Pivot kanan (bar)", minval=1, maxval=50)
tol = input.float(0.5, "Toleransi cluster (× ATR)", minval=0.05, maxval=5, step=0.05, display=display.none)
minTouch = input.int(2, "Minimal sentuhan", minval=1, maxval=10, display=display.none)
maxLevels = input.int(6, "Maksimal level", minval=1, maxval=20, display=display.none)
lookback = input.int(500, "Lookback (bar)", minval=50, maxval=5000, display=display.none)
resColor = input.color(#f23645, "Warna resistance")
supColor = input.color(#089981, "Warna support")
width = input.int(2, "Ketebalan garis", minval=1, maxval=4, display=display.none)
showLabels = input.bool(true, "Tampilkan jumlah sentuhan")
levels = ta.srlevels(left, right, tol, minTouch, maxLevels, lookback)
plotlevels(levels, resColor, supColor, width, showLabels)
`},
{id:'supply-demand',name:'Supply & Demand Zones',category:'smart',aliases:'supply demand zone rbd dbr rbr dbd base box',desc:'Zona Rally-Base-Drop / Drop-Base-Rally yang belum termitigasi',source:s`
//@version=6
indicator("Supply & Demand Zones", "S&D", overlay=true)
maxBase = input.int(3, "Maksimal candle base", minval=1, maxval=6, display=display.none)
baseAtr = input.float(0.5, "Body base < (× ATR)", minval=0.1, maxval=2, step=0.05, display=display.none)
legAtr = input.float(1.0, "Body leg > (× ATR)", minval=0.3, maxval=5, step=0.1, display=display.none)
continuation = input.bool(true, "Sertakan RBR / DBD")
showMitigated = input.bool(false, "Tampilkan termitigasi")
maxZones = input.int(6, "Maksimal zona aktif", minval=1, maxval=30, display=display.none)
supplyColor = input.color(#f23645, "Warna supply")
demandColor = input.color(#089981, "Warna demand")
zones = ta.sdzones(maxBase, baseAtr, legAtr, continuation, maxZones)
plotzones(zones, supplyColor, demandColor, showMitigated, maxZones)
`},
{id:'auto-trendline',name:'Auto Trendline',category:'smart',aliases:'trendline trend line garis tren breakout pivot',desc:'Garis tren 2 pivot high & 2 pivot low terakhir + deteksi breakout',source:s`
//@version=6
indicator("Auto Trendline", "Auto TL", overlay=true)
left = input.int(5, "Pivot kiri (bar)", minval=1, maxval=50)
right = input.int(5, "Pivot kanan (bar)", minval=1, maxval=50)
resColor = input.color(#f23645, "Warna resistance")
supColor = input.color(#089981, "Warna support")
width = input.int(2, "Ketebalan garis", minval=1, maxval=4, display=display.none)
showBreaks = input.bool(true, "Tandai breakout")
tl = ta.autotrend(left, right)
plottrend(tl, resColor, supColor, width, showBreaks)
`},
{id:'smc',name:'Smart Money Concepts (SMC)',category:'smart',aliases:'smc order block ob fvg fair value gap bos choch structure smart money',desc:'BOS, CHoCH, Order Block dan Fair Value Gap',source:s`
//@version=6
indicator("Smart Money Concepts", "SMC", overlay=true)
swing = input.int(5, "Panjang swing", minval=2, maxval=50)
showStructure = input.bool(true, "Tampilkan BOS / CHoCH")
showOB = input.bool(true, "Tampilkan Order Block")
showFVG = input.bool(true, "Tampilkan Fair Value Gap")
showMitigated = input.bool(false, "Tampilkan zona termitigasi")
maxZones = input.int(5, "Maksimal zona per jenis", minval=1, maxval=30, display=display.none)
fvgMin = input.float(0.0, "FVG minimal (× ATR)", minval=0, maxval=3, step=0.05, display=display.none)
bullColor = input.color(#089981, "Warna bullish")
bearColor = input.color(#f23645, "Warna bearish")
s = ta.smc(swing, showMitigated, maxZones, fvgMin)
plotsmc(s, bullColor, bearColor, showStructure, showOB, showFVG)
`},
{id:'pivot-points',name:'Pivot Points Standard',category:'smart',aliases:'pivot points floor r1 r2 r3 s1 s2 s3 daily weekly harian mingguan',desc:'P, R1–R3, S1–S3 dari hari / minggu sebelumnya',source:s`
//@version=6
indicator("Pivot Points Standard", "Pivots", overlay=true)
period = input.string("Harian", "Periode", options=["Harian", "Mingguan", "Bulanan"])
pColor = input.color(#fdd835, "Warna P")
rColor = input.color(#f23645, "Warna R")
sColor = input.color(#089981, "Warna S")
[p, r1, s1, r2, s2, r3, s3] = ta.pivotpoints(period)
plot(p, "P", pColor, 1, plot.style_stepline)
plot(r1, "R1", rColor, 1, plot.style_stepline)
plot(r2, "R2", rColor, 1, plot.style_stepline)
plot(r3, "R3", rColor, 1, plot.style_stepline)
plot(s1, "S1", sColor, 1, plot.style_stepline)
plot(s2, "S2", sColor, 1, plot.style_stepline)
plot(s3, "S3", sColor, 1, plot.style_stepline)
`},
{id:'zigzag',name:'ZigZag',category:'smart',aliases:'zigzag zig zag swing high low',desc:'Garis penghubung swing dengan deviasi % dan depth',source:s`
//@version=6
indicator("ZigZag", "ZigZag", overlay=true)
deviation = input.float(3.0, "Deviasi (%)", minval=0.1, maxval=50, step=0.1)
depth = input.int(10, "Depth (bar)", minval=2, maxval=100, display=display.none)
lineColor = input.color(#2962ff, "Warna garis")
width = input.int(2, "Ketebalan garis", minval=1, maxval=4, display=display.none)
showLabels = input.bool(true, "Label H / L")
zz = ta.zigzag(deviation, depth)
plotzigzag(zz, lineColor, width, showLabels)
`},
{id:'smc-entry-pro-v5',name:'SMC Entry Models PRO v5 | Follow Candle',category:'smart',aliases:'smc entry sweep bos choch ob fvg htf sl tp',desc:'3 model · Sweep / BOS / CHoCH · OB / FVG · HTF · Entry/SL/TP (adapter JS)',adapter:true,source:s`
//@version=6
// SMC Entry Models PRO v5 | Follow Candle — adapter JavaScript (src/smc.js), bukan skrip Tradingwise.
// File Pine asli tersimpan di indicators/SMC_Entry_Models_Pro_v5_Follow_Candle_Stop_On_Hit.pine.
// Pengaturannya ada di tombol gerigi (modal SMC). Skrip di bawah hanya contoh SMC ringan yang bisa dijalankan.
indicator("SMC ringan (contoh)", "SMC", overlay=true)
swing = input.int(5, "Panjang swing", minval=2, maxval=50)
s = ta.smc(swing)
plotsmc(s, #089981, #f23645, true, true, true)
`},
{id:'market-sessions',name:'Sesi Market (Asia, London, New York)',category:'smart',aliases:'sesi session killzone asia london new york',desc:'Arsiran sesi Asia, London, New York dalam waktu lokal perangkat (adapter JS)',adapter:true,source:s`
//@version=6
// Sesi Market — adapter JavaScript (src/market-sessions.js + src/session-overlay.js), bukan skrip Tradingwise.
// Jam acuan dalam WIB (Asia 07:00–12:00, London 14:00–18:00, New York 19:00–23:00);
// label di chart memakai zona waktu perangkat. Pengaturannya ada di tombol gerigi legend.
// Skrip di bawah hanya contoh ringan yang bisa dijalankan (bukan implementasi sesinya).
indicator("Sesi Market (contoh)", "Sesi", overlay=true)
plot(close, "Harga", #2962ff, 1)
`},
// ---------------------------------------------------------------- Tren
...[['sma','Simple Moving Average (SMA)','SMA','sma',20,'#2962ff','rata-rata sederhana'],['ema','Exponential Moving Average (EMA)','EMA','ema',9,'#ff9800','rata-rata eksponensial'],['wma','Weighted Moving Average (WMA)','WMA','wma',20,'#00bcd4','rata-rata tertimbang linear'],['hma','Hull Moving Average (HMA)','HMA','hma',21,'#e040fb','rata-rata Hull, lag rendah'],['dema','Double EMA (DEMA)','DEMA','dema',21,'#00e676','2×EMA − EMA(EMA)'],['tema','Triple EMA (TEMA)','TEMA','tema',21,'#ffeb3b','3×EMA − 3×EMA² + EMA³']].map(([id,name,short,fn,len,color,desc])=>({id,name,category:'trend',aliases:`${id} moving average ma ${desc}`,desc:`${short}: ${desc}`,source:s`
//@version=6
indicator("${name}", "${short}", overlay=true)
len = input.int(${len}, "Panjang", minval=1, maxval=2000)
src = input.source(close, "Sumber")
lineColor = input.color(${color}, "Warna")
width = input.int(2, "Ketebalan", minval=1, maxval=4, display=display.none)
plot(ta.${fn}(src, len), "${short}", lineColor, width)
`})),
{id:'vwma',name:'Volume Weighted Moving Average (VWMA)',category:'trend',aliases:'vwma volume weighted moving average',desc:'Rata-rata tertimbang volume',source:s`
//@version=6
indicator("Volume Weighted Moving Average", "VWMA", overlay=true)
len = input.int(20, "Panjang", minval=1, maxval=2000)
src = input.source(close, "Sumber")
lineColor = input.color(#26c6da, "Warna")
width = input.int(2, "Ketebalan", minval=1, maxval=4, display=display.none)
plot(ta.vwma(src, len), "VWMA", lineColor, width)
`},
{id:'supertrend',name:'SuperTrend',category:'trend',aliases:'supertrend super trend atr trailing stop',desc:'Trailing stop ATR dengan arah tren dan sinyal',source:s`
//@version=6
indicator("SuperTrend", "SuperTrend", overlay=true)
atrLen = input.int(10, "Periode ATR", minval=1, maxval=200)
factor = input.float(3.0, "Faktor", minval=0.1, maxval=20, step=0.1)
upColor = input.color(#089981, "Warna naik")
downColor = input.color(#f23645, "Warna turun")
showSignals = input.bool(true, "Tampilkan sinyal Buy / Sell")
[st, dir] = ta.supertrend(factor, atrLen)
// dir < 0 = uptrend (garis di bawah harga), dir > 0 = downtrend
upLine = dir < 0 ? st : na
downLine = dir < 0 ? na : st
plot(upLine, "Up Trend", upColor, 2)
plot(downLine, "Down Trend", downColor, 2)
plotshape(showSignals and dir < 0 and dir[1] > 0, "Buy", shape.labelup, location.belowbar, upColor, text="Buy")
plotshape(showSignals and dir > 0 and dir[1] < 0, "Sell", shape.labeldown, location.abovebar, downColor, text="Sell")
`},
{id:'ichimoku',name:'Ichimoku Cloud',category:'trend',aliases:'ichimoku kumo cloud tenkan kijun senkou chikou',desc:'Tenkan, Kijun, Senkou A/B (awan) dan Chikou',source:s`
//@version=6
indicator("Ichimoku Cloud", "Ichimoku", overlay=true)
convLen = input.int(9, "Tenkan-sen (konversi)", minval=1, maxval=200)
baseLen = input.int(26, "Kijun-sen (dasar)", minval=1, maxval=200)
spanBLen = input.int(52, "Senkou Span B", minval=1, maxval=400)
disp = input.int(26, "Displacement", minval=1, maxval=200)
[conv, base, spanA, spanB] = ta.ichimoku(convLen, baseLen, spanBLen)
plot(conv, "Tenkan", #2962ff, 1)
plot(base, "Kijun", #b71c1c, 1)
plot(close, "Chikou", #43a047, 1, offset=-disp + 1)
a = plot(spanA, "Senkou A", #089981, 1, offset=disp - 1)
b = plot(spanB, "Senkou B", #f23645, 1, offset=disp - 1)
fill(a, b, color = spanA > spanB ? color.new(#089981, 85) : color.new(#f23645, 85))
`},
{id:'psar',name:'Parabolic SAR',category:'trend',aliases:'psar parabolic sar stop and reverse',desc:'Stop and reverse (0.02 / 0.02 / 0.2)',source:s`
//@version=6
indicator("Parabolic SAR", "SAR", overlay=true)
start = input.float(0.02, "Start", minval=0.001, maxval=1, step=0.001)
inc = input.float(0.02, "Increment", minval=0.001, maxval=1, step=0.001)
maxAf = input.float(0.2, "Maksimum", minval=0.01, maxval=1, step=0.01)
dotColor = input.color(#2962ff, "Warna")
plot(ta.sar(start, inc, maxAf), "SAR", dotColor, 2, plot.style_circles)
`},
{id:'adx-dmi',name:'ADX / DMI',category:'trend',aliases:'adx dmi directional movement di+ di- trend strength',desc:'+DI, −DI dan ADX (Wilder)',source:s`
//@version=6
indicator("Directional Movement Index", "DMI", overlay=false, precision=2)
diLen = input.int(14, "Panjang DI", minval=1, maxval=200)
adxLen = input.int(14, "Smoothing ADX", minval=1, maxval=200)
level = input.float(25, "Level tren", minval=0, maxval=100, display=display.none)
[plus, minus, adx] = ta.dmi(diLen, adxLen)
plot(adx, "ADX", #ff9800, 2)
plot(plus, "+DI", #089981, 1)
plot(minus, "-DI", #f23645, 1)
hline(level, "Level", #787b86)
`},
{id:'alligator',name:'Williams Alligator',category:'trend',aliases:'alligator jaw teeth lips williams bill',desc:'Jaw / Teeth / Lips (SMMA bergeser)',source:s`
//@version=6
indicator("Williams Alligator", "Alligator", overlay=true)
jawLen = input.int(13, "Jaw panjang", minval=1, maxval=200)
jawOff = input.int(8, "Jaw offset", minval=0, maxval=100)
teethLen = input.int(8, "Teeth panjang", minval=1, maxval=200)
teethOff = input.int(5, "Teeth offset", minval=0, maxval=100)
lipsLen = input.int(5, "Lips panjang", minval=1, maxval=200)
lipsOff = input.int(3, "Lips offset", minval=0, maxval=100)
plot(ta.rma(hl2, jawLen), "Jaw", #2962ff, 2, offset=jawOff)
plot(ta.rma(hl2, teethLen), "Teeth", #f23645, 2, offset=teethOff)
plot(ta.rma(hl2, lipsLen), "Lips", #089981, 2, offset=lipsOff)
`},
// ---------------------------------------------------------------- Momentum & Osilator
{id:'rsi',name:'Relative Strength Index (RSI)',category:'momentum',aliases:'rsi relative strength wilder overbought oversold',desc:'RSI Wilder dengan level 70/30',source:s`
//@version=6
indicator("Relative Strength Index", "RSI", overlay=false, precision=2)
len = input.int(14, "Panjang", minval=1, maxval=500)
src = input.source(close, "Sumber")
lineColor = input.color(#7e57c2, "Warna")
upper = input.int(70, "Overbought", minval=50, maxval=100, display=display.none)
lower = input.int(30, "Oversold", minval=0, maxval=50, display=display.none)
plot(ta.rsi(src, len), "RSI", lineColor, 2)
h1 = hline(upper, "Overbought", #787b86)
hline(50, "Tengah", #787b8680, hline.style_dotted)
h2 = hline(lower, "Oversold", #787b86)
fill(h1, h2, color=color.new(#7e57c2, 90))
`},
{id:'macd',name:'MACD',category:'momentum',aliases:'macd moving average convergence divergence signal histogram',desc:'MACD, signal dan histogram',source:s`
//@version=6
indicator("Moving Average Convergence Divergence", "MACD", overlay=false)
fast = input.int(12, "Fast", minval=1, maxval=500)
slow = input.int(26, "Slow", minval=1, maxval=500)
signal = input.int(9, "Signal", minval=1, maxval=200)
src = input.source(close, "Sumber")
[macdLine, signalLine, hist] = ta.macd(src, fast, slow, signal)
plot(hist, "Histogram", color = hist >= 0 ? (hist > hist[1] ? #26a69a : #b2dfdb) : (hist < hist[1] ? #ff5252 : #ffcdd2), style=plot.style_columns)
plot(macdLine, "MACD", #2962ff, 2)
plot(signalLine, "Signal", #ff6d00, 2)
hline(0, "Nol", #787b8680, hline.style_dotted)
`},
{id:'stoch',name:'Stochastic',category:'momentum',aliases:'stochastic stoch %k %d oscillator',desc:'%K dan %D dengan level 80/20',source:s`
//@version=6
indicator("Stochastic", "Stoch", overlay=false, precision=2)
kLen = input.int(14, "%K panjang", minval=1, maxval=500)
kSmooth = input.int(1, "%K smoothing", minval=1, maxval=50)
dSmooth = input.int(3, "%D smoothing", minval=1, maxval=50)
k = ta.sma(ta.stoch(close, high, low, kLen), kSmooth)
d = ta.sma(k, dSmooth)
plot(k, "%K", #2962ff, 2)
plot(d, "%D", #ff6d00, 2)
h1 = hline(80, "Atas", #787b86)
h2 = hline(20, "Bawah", #787b86)
fill(h1, h2, color=color.new(#2962ff, 92))
`},
{id:'stochrsi',name:'Stochastic RSI',category:'momentum',aliases:'stoch rsi stochastic rsi',desc:'Stochastic dari RSI',source:s`
//@version=6
indicator("Stochastic RSI", "Stoch RSI", overlay=false, precision=2)
smoothK = input.int(3, "K", minval=1, maxval=50)
smoothD = input.int(3, "D", minval=1, maxval=50)
rsiLen = input.int(14, "Panjang RSI", minval=1, maxval=500)
stochLen = input.int(14, "Panjang Stochastic", minval=1, maxval=500)
src = input.source(close, "Sumber")
[k, d] = ta.stochrsi(src, rsiLen, stochLen, smoothK, smoothD)
plot(k, "K", #2962ff, 2)
plot(d, "D", #ff6d00, 2)
h1 = hline(80, "Atas", #787b86)
h2 = hline(20, "Bawah", #787b86)
fill(h1, h2, color=color.new(#9c27b0, 92))
`},
{id:'cci',name:'Commodity Channel Index (CCI)',category:'momentum',aliases:'cci commodity channel index',desc:'CCI (deviasi rata-rata) ±100',source:s`
//@version=6
indicator("Commodity Channel Index", "CCI", overlay=false, precision=2)
len = input.int(20, "Panjang", minval=1, maxval=500)
src = input.source(hlc3, "Sumber")
plot(ta.cci(src, len), "CCI", #2962ff, 2)
h1 = hline(100, "Atas", #787b86)
hline(0, "Nol", #787b8680, hline.style_dotted)
h2 = hline(-100, "Bawah", #787b86)
fill(h1, h2, color=color.new(#2962ff, 92))
`},
{id:'wpr',name:'Williams %R',category:'momentum',aliases:'williams %r wpr percent range',desc:'Williams %R −20 / −80',source:s`
//@version=6
indicator("Williams %R", "%R", overlay=false, precision=2)
len = input.int(14, "Panjang", minval=1, maxval=500)
plot(ta.wpr(len), "%R", #7e57c2, 2)
h1 = hline(-20, "Atas", #787b86)
h2 = hline(-80, "Bawah", #787b86)
fill(h1, h2, color=color.new(#7e57c2, 92))
`},
{id:'mom',name:'Momentum (MOM)',category:'momentum',aliases:'momentum mom',desc:'Selisih harga dengan n bar lalu',source:s`
//@version=6
indicator("Momentum", "MOM", overlay=false)
len = input.int(10, "Panjang", minval=1, maxval=500)
src = input.source(close, "Sumber")
plot(ta.mom(src, len), "MOM", #2962ff, 2)
hline(0, "Nol", #787b86, hline.style_dotted)
`},
{id:'roc',name:'Rate of Change (ROC)',category:'momentum',aliases:'roc rate of change',desc:'Perubahan % terhadap n bar lalu',source:s`
//@version=6
indicator("Rate Of Change", "ROC", overlay=false, precision=2)
len = input.int(9, "Panjang", minval=1, maxval=500)
src = input.source(close, "Sumber")
plot(ta.roc(src, len), "ROC", #2962ff, 2)
hline(0, "Nol", #787b86, hline.style_dotted)
`},
{id:'ao',name:'Awesome Oscillator (AO)',category:'momentum',aliases:'ao awesome oscillator bill williams',desc:'SMA(hl2,5) − SMA(hl2,34)',source:s`
//@version=6
indicator("Awesome Oscillator", "AO", overlay=false)
upColor = input.color(#089981, "Warna naik")
downColor = input.color(#f23645, "Warna turun")
ao = ta.ao()
plot(ao, "AO", color = ao >= ao[1] ? upColor : downColor, style=plot.style_columns)
`},
{id:'uo',name:'Ultimate Oscillator',category:'momentum',aliases:'uo ultimate oscillator',desc:'Rata-rata tertimbang 7/14/28 bar',source:s`
//@version=6
indicator("Ultimate Oscillator", "UO", overlay=false, precision=2)
fast = input.int(7, "Fast", minval=1, maxval=200)
mid = input.int(14, "Middle", minval=1, maxval=200)
slow = input.int(28, "Slow", minval=1, maxval=400)
plot(ta.uo(fast, mid, slow), "UO", #f44336, 2)
hline(70, "Atas", #787b86)
hline(30, "Bawah", #787b86)
`},
{id:'trix',name:'TRIX',category:'momentum',aliases:'trix triple exponential',desc:'ROC 1 bar dari EMA tiga kali',source:s`
//@version=6
indicator("TRIX", "TRIX", overlay=false, precision=4)
len = input.int(18, "Panjang", minval=1, maxval=500)
signalLen = input.int(9, "Signal", minval=1, maxval=200)
t = ta.trix(close, len)
plot(t, "TRIX", #f23645, 2)
plot(ta.ema(t, signalLen), "Signal", #2962ff, 1)
hline(0, "Nol", #787b86, hline.style_dotted)
`},
// ---------------------------------------------------------------- Volatilitas
{id:'bb',name:'Bollinger Bands',category:'volatility',aliases:'bollinger bands bb stdev',desc:'Basis SMA ± k × deviasi standar',source:s`
//@version=6
indicator("Bollinger Bands", "BB", overlay=true)
len = input.int(20, "Panjang", minval=1, maxval=1000)
src = input.source(close, "Sumber")
mult = input.float(2.0, "StdDev", minval=0.1, maxval=10, step=0.1)
[basis, upper, lower] = ta.bb(src, len, mult)
plot(basis, "Basis", #ff6d00, 1)
u = plot(upper, "Upper", #2962ff, 1)
l = plot(lower, "Lower", #2962ff, 1)
fill(u, l, color=color.new(#2962ff, 92))
`},
{id:'atr',name:'Average True Range (ATR)',category:'volatility',aliases:'atr average true range wilder',desc:'ATR Wilder (RMA)',source:s`
//@version=6
indicator("Average True Range", "ATR", overlay=false)
len = input.int(14, "Panjang", minval=1, maxval=500)
plot(ta.atr(len), "ATR", #b71c1c, 2)
`},
{id:'kc',name:'Keltner Channels',category:'volatility',aliases:'keltner channel kc',desc:'EMA ± k × EMA true range',source:s`
//@version=6
indicator("Keltner Channels", "KC", overlay=true)
len = input.int(20, "Panjang", minval=1, maxval=1000)
mult = input.float(2.0, "Multiplier", minval=0.1, maxval=10, step=0.1)
src = input.source(close, "Sumber")
useTR = input.bool(true, "Pakai True Range")
[basis, upper, lower] = ta.kc(src, len, mult, useTR)
plot(basis, "Basis", #2962ff, 1)
u = plot(upper, "Upper", #2962ff, 1)
l = plot(lower, "Lower", #2962ff, 1)
fill(u, l, color=color.new(#2962ff, 93))
`},
{id:'dc',name:'Donchian Channels',category:'volatility',aliases:'donchian channel dc breakout',desc:'Highest high / lowest low n bar',source:s`
//@version=6
indicator("Donchian Channels", "DC", overlay=true)
len = input.int(20, "Panjang", minval=1, maxval=1000)
[upper, lower, basis] = ta.dc(len)
plot(basis, "Basis", #ff6d00, 1)
u = plot(upper, "Upper", #2962ff, 1)
l = plot(lower, "Lower", #2962ff, 1)
fill(u, l, color=color.new(#2962ff, 93))
`},
{id:'stdev',name:'Standard Deviation',category:'volatility',aliases:'standard deviation stdev volatility',desc:'Deviasi standar populasi n bar',source:s`
//@version=6
indicator("Standard Deviation", "StdDev", overlay=false)
len = input.int(20, "Panjang", minval=1, maxval=1000)
src = input.source(close, "Sumber")
plot(ta.stdev(src, len), "StdDev", #2962ff, 2)
`},
// ---------------------------------------------------------------- Volume
{id:'volume',name:'Volume',category:'volume',aliases:'volume vol histogram',desc:'Histogram volume hijau/merah + MA volume',source:s`
//@version=6
indicator("Volume", "Vol", overlay=true, scale=scale.none, format=format.volume)
upColor = input.color(#08998166, "Warna naik")
downColor = input.color(#f2364566, "Warna turun")
showMA = input.bool(false, "Tampilkan MA volume")
maLen = input.int(20, "Panjang MA", minval=1, maxval=500)
plot(volume, "Volume", color = close >= open ? upColor : downColor, style=plot.style_columns)
plot(showMA ? ta.sma(volume, maLen) : na, "Volume MA", #2962ff, 1)
`},
{id:'vwap',name:'VWAP',category:'volume',aliases:'vwap volume weighted average price session anchored',desc:'VWAP reset per sesi UTC (harian / mingguan / bulanan)',source:s`
//@version=6
indicator("Volume Weighted Average Price", "VWAP", overlay=true)
anchor = input.string("Harian", "Reset sesi", options=["Harian", "Mingguan", "Bulanan", "Tidak"])
src = input.source(hlc3, "Sumber")
lineColor = input.color(#2962ff, "Warna")
plot(ta.vwap(src, anchor), "VWAP", lineColor, 2)
`},
{id:'obv',name:'On Balance Volume (OBV)',category:'volume',aliases:'obv on balance volume',desc:'Akumulasi volume berdasarkan arah close',source:s`
//@version=6
indicator("On Balance Volume", "OBV", overlay=false, format=format.volume)
maLen = input.int(20, "Panjang MA", minval=1, maxval=500)
showMA = input.bool(true, "Tampilkan MA")
o = ta.obv()
plot(o, "OBV", #2962ff, 2)
plot(showMA ? ta.ema(o, maLen) : na, "MA", #ff6d00, 1)
`},
{id:'mfi',name:'Money Flow Index (MFI)',category:'volume',aliases:'mfi money flow index',desc:'RSI berbobot volume 80/20',source:s`
//@version=6
indicator("Money Flow Index", "MFI", overlay=false, precision=2)
len = input.int(14, "Panjang", minval=1, maxval=500)
src = input.source(hlc3, "Sumber")
plot(ta.mfi(src, len), "MFI", #7e57c2, 2)
h1 = hline(80, "Atas", #787b86)
h2 = hline(20, "Bawah", #787b86)
fill(h1, h2, color=color.new(#7e57c2, 92))
`},
{id:'cmf',name:'Chaikin Money Flow (CMF)',category:'volume',aliases:'cmf chaikin money flow',desc:'Aliran uang Chaikin n bar',source:s`
//@version=6
indicator("Chaikin Money Flow", "CMF", overlay=false, precision=3)
len = input.int(20, "Panjang", minval=1, maxval=500)
c = ta.cmf(len)
plot(c, "CMF", color = c >= 0 ? #089981 : #f23645, style=plot.style_columns)
hline(0, "Nol", #787b86)
`},
];
export const BUILTIN_INDICATORS=Object.freeze(SCRIPTS.map(x=>Object.freeze({...x,builtin:true})));
export const BUILTIN_IDS=Object.freeze(BUILTIN_INDICATORS.map(x=>x.id));
// Old `enabled` ids → instance definitions (lossless migration of saved workspaces).
export const LEGACY_IDS=Object.freeze({ema9:{indicatorId:'ema',inputs:{len:9}},ema21:{indicatorId:'ema',inputs:{len:21,lineColor:'#957bf5'}},sma20:{indicatorId:'sma',inputs:{len:20}},bb:{indicatorId:'bb',inputs:{}},vwap:{indicatorId:'vwap',inputs:{}},volume:{indicatorId:'volume',inputs:{}},rsi:{indicatorId:'rsi',inputs:{}},macd:{indicatorId:'macd',inputs:{}},'smc-entry-pro-v5':{indicatorId:'smc-entry-pro-v5',inputs:{}}});
