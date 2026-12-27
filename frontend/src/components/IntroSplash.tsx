import { useEffect, useRef, useState } from 'react';
import { MieJumLogo } from './MieJumLogo';

interface IntroSplashProps {
  onFinish: () => void;
}

interface FlameParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  flickerPhase: number;
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface NoodleCardItem {
  id: 'kwetiau' | 'jebew' | 'bangladesh';
  name: string;
  desc: string;
  badge: string;
  image: string;
  size: string;
  rotate: string;
  appearAt: number;
  highlight?: boolean;
}

const FEATURED_NOODLES: NoodleCardItem[] = [
  {
    id: 'kwetiau',
    name: 'Kwetiau Chilioil',
    desc: 'Kenyal pedas gurih dengan chili oil wangi.',
    badge: 'Chili Oil',
    image: encodeURI('/mie kwetiau chilioil.jpeg'),
    size: 'w-28 sm:w-56 md:w-64',
    rotate: '-rotate-3 sm:-rotate-6 hover:rotate-0 hover:-translate-y-2',
    appearAt: 1,
  },
  {
    id: 'jebew',
    name: 'Jebew Mentai',
    desc: 'Pedas nampol berpadu saus mentai torch creamy.',
    badge: 'Best Seller',
    image: encodeURI('/mie jebew mentaii.jpeg'),
    size: 'w-32 sm:w-64 md:w-72 scale-105 z-10 hover:-translate-y-2',
    rotate: 'rotate-0',
    appearAt: 2,
    highlight: true,
  },
  {
    id: 'bangladesh',
    name: 'Mie Bangladesh',
    desc: 'Nyemek rempah pekat dengan telur & topping melimpah.',
    badge: 'Nyemek',
    image: encodeURI('/mie bangladesh.jpeg'),
    size: 'w-28 sm:w-56 md:w-64',
    rotate: 'rotate-3 sm:rotate-6 hover:rotate-0 hover:-translate-y-2',
    appearAt: 3,
  },
];

const LOADING_STAGES = [
  { label: 'Memanaskan wajan...', target: 20, step: 'Wajan' },
  { label: 'Menyiram chili oil...', target: 45, step: 'Chilioil' },
  { label: 'Membakar saus mentai...', target: 70, step: 'Mentai' },
  { label: 'Meracik kuah rempah...', target: 90, step: 'Rempah' },
  { label: 'Sajian hangat siap!', target: 100, step: 'Siap' },
];

function SteamEffect() {
  const wisps = [
    { left: '16%', bottom: '22%', width: '56px', height: '92px', delay: '0s', dur: '3.2s' },
    { left: '34%', bottom: '26%', width: '68px', height: '108px', delay: '0.8s', dur: '3.7s' },
    { left: '54%', bottom: '24%', width: '64px', height: '104px', delay: '1.5s', dur: '3.4s' },
    { left: '72%', bottom: '20%', width: '54px', height: '88px', delay: '0.4s', dur: '3.9s' },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-xl sm:rounded-2xl">
      {wisps.map((wisp, idx) => (
        <div
          key={idx}
          style={{
            left: wisp.left,
            bottom: wisp.bottom,
            width: wisp.width,
            height: wisp.height,
            animation: `mieSteamPlume ${wisp.dur} ease-out ${wisp.delay} infinite`,
          }}
          className="absolute"
        >
          <div
            className="w-full h-full rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at 50% 65%, rgba(255, 252, 245, 0.58) 0%, rgba(255, 238, 214, 0.28) 48%, rgba(255, 255, 255, 0) 78%)',
              filter: 'blur(10px)',
            }}
          />
        </div>
      ))}
    </div>
  );
}

function FireCanvas({ burning }: { burning: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const flames: FlameParticle[] = [];
    const embers: EmberParticle[] = [];

    const spawnFlame = (intense: boolean) => {
      const spreadWidth = width * (intense ? 0.92 : 0.65);
      const centerX = width * 0.5;
      const x = centerX + (Math.random() - 0.5) * spreadWidth;
      const distFromCenter = Math.abs(x - centerX) / (spreadWidth * 0.5);
      const heightFactor = Math.max(0.35, 1 - distFromCenter * 0.65);

      flames.push({
        x,
        y: height + 20,
        vx: (Math.random() - 0.5) * 2.2,
        vy: -(5.5 + Math.random() * 6.5) * (intense ? 1.25 : 0.85) * heightFactor,
        radius: (34 + Math.random() * 54) * (intense ? 1.2 : 0.85) * heightFactor,
        alpha: 0.9,
        life: 0,
        maxLife: 34 + Math.random() * 26,
        flickerPhase: Math.random() * Math.PI * 2,
      });
    };

    const spawnEmber = () => {
      embers.push({
        x: width * 0.5 + (Math.random() - 0.5) * width * 0.85,
        y: height + 10,
        vx: (Math.random() - 0.5) * 4.5,
        vy: -(4 + Math.random() * 8),
        size: 1.5 + Math.random() * 3,
        alpha: 1,
        life: 0,
        maxLife: 45 + Math.random() * 35,
      });
    };

    const startTime = performance.now();

    const render = (now: number) => {
      const elapsed = now - startTime;
      const isRoaring = elapsed < 950;
      const isFading = elapsed >= 950;
      const fadeProgress = Math.min(1, Math.max(0, (elapsed - 950) / 600));

      ctx.clearRect(0, 0, width, height);

      const spawnCount = isRoaring
        ? 18
        : isFading
        ? Math.max(2, Math.floor(10 * (1 - fadeProgress)))
        : 0;
      for (let i = 0; i < spawnCount; i++) {
        spawnFlame(isRoaring);
      }

      const emberCount = isRoaring
        ? 7
        : isFading
        ? Math.max(1, Math.floor(4 * (1 - fadeProgress)))
        : 0;
      for (let i = 0; i < emberCount; i++) {
        spawnEmber();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = flames.length - 1; i >= 0; i--) {
        const p = flames[i];
        p.life += 1;
        const progressRatio = p.life / p.maxLife;

        p.flickerPhase += 0.22;
        p.x += p.vx + Math.sin(p.flickerPhase) * 1.6;
        p.y += p.vy * (isFading ? 1 + fadeProgress * 1.15 : 1);
        p.vy *= 0.985;

        const currentRadius = Math.max(4, p.radius * (1 - progressRatio * 0.68));
        const lifeAlpha = (1 - progressRatio) * (1 - fadeProgress * 0.75);

        if (p.life >= p.maxLife || lifeAlpha <= 0.01) {
          flames.splice(i, 1);
          continue;
        }

        const grad = ctx.createRadialGradient(
          p.x,
          p.y,
          currentRadius * 0.08,
          p.x,
          p.y,
          currentRadius
        );

        if (progressRatio < 0.35) {
          grad.addColorStop(0, `rgba(255, 250, 210, ${lifeAlpha})`);
          grad.addColorStop(0.35, `rgba(255, 165, 20, ${lifeAlpha * 0.9})`);
          grad.addColorStop(0.75, `rgba(235, 55, 10, ${lifeAlpha * 0.55})`);
          grad.addColorStop(1, 'rgba(180, 20, 0, 0)');
        } else if (progressRatio < 0.7) {
          grad.addColorStop(0, `rgba(255, 195, 50, ${lifeAlpha * 0.85})`);
          grad.addColorStop(0.45, `rgba(240, 68, 12, ${lifeAlpha * 0.7})`);
          grad.addColorStop(0.85, `rgba(170, 20, 10, ${lifeAlpha * 0.3})`);
          grad.addColorStop(1, 'rgba(120, 10, 0, 0)');
        } else {
          grad.addColorStop(0, `rgba(220, 50, 15, ${lifeAlpha * 0.5})`);
          grad.addColorStop(0.6, `rgba(140, 20, 10, ${lifeAlpha * 0.2})`);
          grad.addColorStop(1, 'rgba(60, 10, 0, 0)');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, currentRadius * 0.82, currentRadius * 1.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.life += 1;
        const ratio = e.life / e.maxLife;
        e.x += e.vx + Math.sin(e.life * 0.25) * 0.8;
        e.y += e.vy;
        e.alpha = (1 - ratio) * (1 - fadeProgress * 0.8);

        if (e.life >= e.maxLife || e.alpha <= 0.01) {
          embers.splice(i, 1);
          continue;
        }

        ctx.fillStyle = `rgba(255, 210, 90, ${e.alpha})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      if (elapsed < 1750) {
        animationFrameId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    animationFrameId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none fixed inset-0 z-30 transition-opacity duration-500 ${
        burning ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

function ElegantWarmProgress({ progress }: { progress: number }) {
  return (
    <div className="relative pt-2 pb-1 select-none">
      <div className="relative w-full h-1.5 rounded-full bg-stone-800/90 overflow-hidden border border-amber-500/20">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-600 via-orange-400 to-amber-200 transition-all duration-700 ease-out"
          style={{
            width: `${progress}%`,
            boxShadow: '0 0 14px rgba(245, 158, 11, 0.55)',
          }}
        />
      </div>
    </div>
  );
}

export function IntroSplash({ onFinish }: IntroSplashProps) {
  const [stage, setStage] = useState(0);
  const [burning, setBurning] = useState(true);
  const [progress, setProgress] = useState(LOADING_STAGES[0].target);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const burnEndTimer = window.setTimeout(() => {
      setBurning(false);
    }, 1150);

    const t1 = window.setTimeout(() => {
      setStage(1);
      setProgress(LOADING_STAGES[1].target);
    }, 950);

    const t2 = window.setTimeout(() => {
      setStage(2);
      setProgress(LOADING_STAGES[2].target);
    }, 1550);

    const t3 = window.setTimeout(() => {
      setStage(3);
      setProgress(LOADING_STAGES[3].target);
    }, 2150);

    const t4 = window.setTimeout(() => {
      setStage(4);
      setProgress(LOADING_STAGES[4].target);
    }, 2750);

    const exitTimer = window.setTimeout(() => {
      setLeaving(true);
    }, 3950);

    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, 4400);

    return () => {
      window.clearTimeout(burnEndTimer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleSkip = () => {
    setProgress(100);
    setLeaving(true);
    window.setTimeout(() => {
      onFinish();
    }, 300);
  };

  const activeLoading = LOADING_STAGES[Math.min(stage, LOADING_STAGES.length - 1)];

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-3 sm:px-6 py-4 bg-[#0c0a09] text-stone-100 overflow-hidden transition-all duration-500 ${
        leaving
          ? 'opacity-0 scale-105 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      <style>{`
        @keyframes mieSteamPlume {
          0% {
            transform: translate3d(0, 12px, 0) scale(0.75);
            opacity: 0;
          }
          25% {
            opacity: 0.9;
          }
          65% {
            transform: translate3d(10px, -38px, 0) scale(1.25);
            opacity: 0.5;
          }
          100% {
            transform: translate3d(-8px, -78px, 0) scale(1.55);
            opacity: 0;
          }
        }
        @keyframes mieGrowingFlame {
          0% {
            transform: translateX(-50%) scaleY(0.72) scaleX(0.95) skewX(-3deg);
          }
          50% {
            transform: translateX(-50%) scaleY(1.08) scaleX(1.04) skewX(3deg);
          }
          100% {
            transform: translateX(-50%) scaleY(0.88) scaleX(0.92) skewX(-2deg);
          }
        }
      `}</style>

      <FireCanvas burning={burning} />

      <div
        className={`pointer-events-none fixed inset-0 z-20 bg-gradient-to-t from-red-600/35 via-orange-500/15 to-transparent transition-opacity duration-700 ${
          burning ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-amber-500/20 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[260px] rounded-full bg-orange-500/15 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[480px] h-[300px] rounded-full bg-red-600/15 blur-3xl" />
      </div>

      <div className="relative z-10 max-w-4xl w-full text-center space-y-5 sm:space-y-7">
        {/* Top Logo & Subtle Tagline */}
        <div className="flex flex-col items-center gap-2">
          <MieJumLogo size="md" className="drop-shadow-[0_6px_24px_rgba(245,158,11,0.28)]" />
          <p className="text-[10px] sm:text-xs font-semibold tracking-[0.28em] uppercase text-amber-300/80">
            Racikan Rempah &amp; Chili Oil Autentik
          </p>
        </div>

        {/* Showcase 3 Foto Mie */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-6 md:gap-7 py-2 min-h-[168px] sm:min-h-[270px]">
          {FEATURED_NOODLES.map((item) => {
            const isVisible = stage >= item.appearAt;
            return (
              <div
                key={item.id}
                onClick={handleSkip}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleSkip();
                }}
                className={`group relative shrink-0 cursor-pointer ${item.size} rounded-2xl sm:rounded-3xl p-1 sm:p-2 bg-stone-900/90 border backdrop-blur-md transition-all duration-700 ease-out shadow-2xl ${
                  item.highlight
                    ? 'border-amber-400/70 shadow-amber-500/25'
                    : 'border-stone-800/90 hover:border-amber-500/50'
                } ${item.rotate} ${
                  isVisible
                    ? 'opacity-100 translate-y-0 scale-100'
                    : 'opacity-0 translate-y-10 scale-90 pointer-events-none'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl sm:rounded-2xl bg-stone-800">
                  <img
                    src={item.image}
                    alt={item.name}
                    onError={(e) => {
                      console.warn('Gagal memuat gambar:', item.image);
                      e.currentTarget.style.display = 'none';
                    }}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />

                  <SteamEffect />

                  <span className="hidden sm:inline-block absolute top-2.5 right-2.5 z-20 px-2.5 py-0.5 rounded-full bg-black/70 backdrop-blur-sm border border-white/15 text-[10px] font-semibold text-amber-300">
                    {item.badge}
                  </span>

                  <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                  <div className="absolute bottom-2 sm:bottom-3 left-2 right-2 sm:left-3 sm:right-3 z-20 text-left">
                    <span className="block text-[11px] sm:text-base font-bold tracking-tight text-white leading-tight drop-shadow">
                      {item.name}
                    </span>
                    <span
                      className={`hidden sm:block mt-1 text-xs text-stone-200/85 leading-snug line-clamp-2 transition-all duration-500 ${
                        isVisible
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-2'
                      }`}
                    >
                      {item.desc}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Hero Title & Refined Copy */}
        <div
          className={`space-y-2.5 max-w-md mx-auto transition-all duration-700 ease-out ${
            stage >= 4
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-5 pointer-events-none'
          }`}
        >
          <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.32em] text-amber-400/90">
            Hangat • Gurih • Penuh Rempah
          </p>

          <p className="text-xs sm:text-sm text-stone-300 leading-relaxed font-normal px-2">
            Sruput hangatnya, padukan minyak rempah dan topping pilihanmu dalam satu mangkuk.
          </p>
        </div>

        {/* Loading Elegan */}
        <div className="space-y-1.5 pt-1 max-w-sm mx-auto px-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 text-stone-300 font-medium">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              {activeLoading.label}
            </span>
            <span className="text-xs font-bold tabular-nums text-amber-300">
              {progress}%
            </span>
          </div>

          <ElegantWarmProgress progress={progress} />

          <div className="flex items-center justify-between text-xs text-stone-500 pt-1">
            <span className="uppercase tracking-widest text-[10px] font-semibold text-stone-400">
              {activeLoading.step}
            </span>
            <button
              type="button"
              onClick={handleSkip}
              className="text-amber-300/90 hover:text-amber-200 font-semibold text-xs underline underline-offset-4 transition cursor-pointer"
            >
              Masuk Langsung →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}