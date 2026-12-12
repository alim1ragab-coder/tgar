import { useState } from 'react';
import { ArrowLeft, ClipboardList, FlaskConical, Truck } from 'lucide-react';

export type AppTabKey = 'home' | 'analysis' | 'freight' | 'history';

interface HomePageProps {
  recordsCount: number;
  isSupervisor?: boolean;
  onSelectTab: (tab: Exclude<AppTabKey, 'home'>) => void;
}

const TAB_CARDS: Array<{
  id: Exclude<AppTabKey, 'home'>;
  title: string;
  description: string;
  ctaLabel: string;
  imageSrc: string;
  imageAlt: string;
  accentBg: string;
  accentBorder: string;
  buttonBg: string;
  fallbackBg: string;
  Icon: typeof FlaskConical;
}> = [
  {
    id: 'analysis',
    title: 'تحليل العينة والخصم',
    description: 'حساب نسب الأحماض والمياه والرواسب ومعرفة خصم الكيلو في الطن وحفظه باسم التاجر.',
    ctaLabel: 'دخول لتحليل العينة',
    imageSrc: '/src/assets/images/tab_oil_analysis_1797026102441.jpg',
    imageAlt: 'صورة توضيحية لتبويب تحليل عينة الزيت والميزان والبيكر',
    accentBg: 'bg-[#0F2D4A]',
    accentBorder: 'border-[#0F2D4A]/25 hover:border-[#0F2D4A]',
    buttonBg: 'bg-[#0F2D4A] hover:bg-[#091E33]',
    fallbackBg: 'from-[#0F2D4A] to-[#1D4E7A]',
    Icon: FlaskConical,
  },
  {
    id: 'freight',
    title: 'حساب النقلة والسعر',
    description: 'حساب الكمية المخصومة والوزن الصافي وإجمالي السعر قبل وبعد الخصم وحفظه بالتاريخ.',
    ctaLabel: 'دخول لحساب النقلة',
    imageSrc: '/src/assets/images/tab_freight_price_1797026102781.jpg',
    imageAlt: 'صورة توضيحية لتبويب النقلة والسعر والشاحنة والآلة الحاسبة',
    accentBg: 'bg-[#0F766E]',
    accentBorder: 'border-[#0F766E]/25 hover:border-[#0F766E]',
    buttonBg: 'bg-[#0F766E] hover:bg-[#0D5E58]',
    fallbackBg: 'from-[#0F766E] to-[#115E59]',
    Icon: Truck,
  },
  {
    id: 'history',
    title: 'سجل النتائج المحفوظة',
    description: 'الرجوع إلى جميع العينات والنقلات المحفوظة بأسماء التجار والتواريخ ومراجعتها بسهولة.',
    ctaLabel: 'دخول للسجل المحفوظ',
    imageSrc: '/src/assets/images/tab_saved_records_1797026100871.jpg',
    imageAlt: 'صورة توضيحية لتبويب السجل المحفوظ والملفات والتقويم',
    accentBg: 'bg-[#B45309]',
    accentBorder: 'border-amber-600/25 hover:border-amber-700',
    buttonBg: 'bg-[#1E3A5F] hover:bg-[#0F2D4A]',
    fallbackBg: 'from-[#1E3A5F] to-[#B45309]',
    Icon: ClipboardList,
  },
];

export function HomePage({ recordsCount, isSupervisor = false, onSelectTab }: HomePageProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-6">
      {/* Clean Welcome Banner */}
      <section className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F2D4A] sm:text-2xl [text-wrap:balance]">
              الصفحة الرئيسية · اختر القسم المطلوب
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-600 sm:text-base">
              اضغط على البطاقة المناسبة للبدء فوراً في الحساب أو مراجعة السجل المحفوظ
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
            <div className="text-xs font-bold text-slate-500">
              {isSupervisor ? 'إجمالي سجلات التجار' : 'العمليات المحفوظة'}
            </div>
            <div className="font-mono-num text-xl font-extrabold text-[#0F766E]">
              {recordsCount}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Visual Tab Cards Grid */}
      <section className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-3">
        {TAB_CARDS.map((card) => {
          const Icon = card.Icon;
          const isHistory = card.id === 'history';
          const imgFailed = failedImages[card.id];

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectTab(card.id)}
              className={`group flex h-full flex-col overflow-hidden rounded-2xl border-2 bg-white text-right shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2D4A] ${card.accentBorder}`}
            >
              {/* Simplified Visual Illustration */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                {!imgFailed ? (
                  <img
                    src={card.imageSrc}
                    alt={card.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [card.id]: true }))}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${card.fallbackBg} text-white`}
                  >
                    <Icon className="h-16 w-16 opacity-90" />
                  </div>
                )}

                {/* Subtle Top Corner Icon Badge */}
                <div
                  className={`absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-md ${card.accentBg}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
              </div>

              {/* Card Body with Uniform Height Alignment */}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h2 className="text-xl font-extrabold text-[#0F2D4A]">
                    {card.title}
                    {isHistory && (
                      <span className="font-mono-num mr-2 text-base font-bold text-[#0F766E]">
                        ({recordsCount})
                      </span>
                    )}
                  </h2>
                  <p className="mt-2 text-sm leading-6 font-medium text-slate-600">
                    {card.description}
                  </p>
                </div>

                <div
                  className={`mt-5 flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-2.5 text-sm font-extrabold text-white transition-colors ${card.buttonBg}`}
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowLeft className="h-5 w-5 transition-transform group-hover:-translate-x-1" />
                </div>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
