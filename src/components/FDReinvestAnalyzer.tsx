import React, { useMemo, useState } from 'react';
import type { Investment, ExchangeRates, InvestmentCurrency } from '../types';
import { convertCurrency, formatCurrency } from '../utils/exchangeRates';
import {
  Landmark,
  TrendingUp,
  CheckCircle2,
  Building2,
  ArrowRight,
  Info,
  Calculator,
  Sparkles,
  SlidersHorizontal
} from 'lucide-react';

interface FDReinvestAnalyzerProps {
  investments: Investment[];
  rates: ExchangeRates;
  displayCurrency: InvestmentCurrency;
}

interface InstitutionConfig {
  newRate: string;
  penaltyRate: string;
  newTenureMonths: string; // 'original' or number of months as string
}

interface FdOverride {
  rate?: string;
  startDate?: string;
  maturityDate?: string;
  elapsedCardRate?: string;
}

const calculateFDValue = (
  principal: number,
  ratePercent: number,
  startDateStr: string,
  targetDateStr: string,
  interestType: 'simple' | 'compound',
  frequency: 'monthly' | 'quarterly' | 'half-yearly' | 'yearly'
): number => {
  const start = new Date(startDateStr);
  const target = new Date(targetDateStr);
  if (isNaN(start.getTime()) || isNaN(target.getTime()) || target <= start) {
    return principal;
  }

  const diffDays = (target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  const t = diffDays / 365.0;
  const r = Math.max(0, ratePercent) / 100.0;

  if (interestType === 'simple') {
    return principal * (1 + r * t);
  }

  const freqMap = {
    monthly: 12,
    quarterly: 4,
    'half-yearly': 2,
    yearly: 1
  };
  const n = freqMap[frequency] || 4;
  return principal * Math.pow(1 + r / n, n * t);
};

const getDaysBetween = (startStr: string, endStr: string): number => {
  const s = new Date(startStr);
  const e = new Date(endStr);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
  return Math.max(0, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
};

const addMonthsToDateStr = (dateStr: string, months: number): string => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  d.setMonth(d.getMonth() + months);
  return d.toISOString().split('T')[0];
};

const solveBreakEvenRate = (
  breakoutPayout: number,
  continueMaturityValue: number,
  todayStr: string,
  maturityDateStr: string,
  compareEndDateStr: string,
  interestType: 'simple' | 'compound',
  frequency: 'monthly' | 'quarterly' | 'half-yearly' | 'yearly'
): number | null => {
  if (breakoutPayout <= 0 || continueMaturityValue <= breakoutPayout) return 0;
  const remainingDays = getDaysBetween(todayStr, maturityDateStr);
  if (remainingDays <= 0) return null;

  let low = 0;
  let high = 40;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    const reinvestVal = calculateFDValue(
      breakoutPayout,
      mid,
      todayStr,
      compareEndDateStr,
      interestType,
      frequency
    );
    const holdVal =
      compareEndDateStr > maturityDateStr
        ? calculateFDValue(
            continueMaturityValue,
            mid,
            maturityDateStr,
            compareEndDateStr,
            interestType,
            frequency
          )
        : continueMaturityValue;

    if (reinvestVal < holdVal) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return high;
};

export const FDReinvestAnalyzer: React.FC<FDReinvestAnalyzerProps> = ({
  investments,
  rates,
  displayCurrency
}) => {
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const fdInvestments = useMemo(() => {
    return investments.filter((inv) => inv.type === 'fd');
  }, [investments]);

  // Group FDs by institution
  const institutions = useMemo(() => {
    const map = new Map<string, Investment[]>();
    for (const fd of fdInvestments) {
      const inst = fd.institution?.trim() || 'Other Institution';
      if (!map.has(inst)) map.set(inst, []);
      map.get(inst)!.push(fd);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [fdInvestments]);

  const [instConfigs, setInstConfigs] = useState<Record<string, InstitutionConfig>>({});
  const [fdOverrides, setFdOverrides] = useState<Record<string, FdOverride>>({});
  const [resultFilter, setResultFilter] = useState<'beneficial' | 'all_entered'>('beneficial');
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  const getInstConfig = (inst: string): InstitutionConfig => {
    return instConfigs[inst] || { newRate: '', penaltyRate: '1.0', newTenureMonths: '12' };
  };

  const updateInstConfig = (inst: string, patch: Partial<InstitutionConfig>) => {
    setInstConfigs((prev) => ({
      ...prev,
      [inst]: { ...getInstConfig(inst), ...patch }
    }));
  };

  const updateFdOverride = (id: string, patch: Partial<FdOverride>) => {
    setFdOverrides((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), ...patch }
    }));
  };

  const toggleCardEdit = (id: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Analyze all FDs
  const analyzedFds = useMemo(() => {
    return fdInvestments.map((fd) => {
      const inst = fd.institution?.trim() || 'Other Institution';
      const cfg = getInstConfig(inst);
      const ov = fdOverrides[fd.id] || {};

      const principal = fd.amountInvested > 0 ? fd.amountInvested : fd.currentValue;
      const originalRate = ov.rate !== undefined ? parseFloat(ov.rate) : (fd.interestRate ?? NaN);
      const startDate = ov.startDate !== undefined ? ov.startDate : (fd.startDate || '');
      const maturityDate = ov.maturityDate !== undefined ? ov.maturityDate : (fd.maturityDate || '');
      const interestType = fd.interestType || 'compound';
      const frequency = fd.compoundingFrequency || 'quarterly';

      const isNre = /nre/i.test(fd.name);
      const penaltyRate = Math.max(0, parseFloat(cfg.penaltyRate) || 0);
      const newRate = parseFloat(cfg.newRate);
      const hasNewRate = !isNaN(newRate) && newRate > 0;
      const elapsedCardRate =
        ov.elapsedCardRate !== undefined && ov.elapsedCardRate !== ''
          ? parseFloat(ov.elapsedCardRate)
          : originalRate;

      const isMatured = Boolean(maturityDate) && maturityDate <= todayStr;
      const hasRequiredInputs =
        !isNaN(originalRate) &&
        originalRate >= 0 &&
        Boolean(startDate) &&
        Boolean(maturityDate) &&
        !isMatured;

      const daysElapsed = startDate ? getDaysBetween(startDate, todayStr) : 0;
      const daysRemaining = maturityDate ? getDaysBetween(todayStr, maturityDate) : 0;
      const tenureMonths = cfg.newTenureMonths === 'original' ? null : parseInt(cfg.newTenureMonths, 10);
      const newMaturityDate =
        tenureMonths && !isNaN(tenureMonths) ? addMonthsToDateStr(todayStr, tenureMonths) : maturityDate;
      const compareEndDate =
        maturityDate && newMaturityDate > maturityDate ? newMaturityDate : maturityDate;

      let effectivePastRate = 0;
      let breakoutPayout = principal;
      let accruedTodayNoPenalty = fd.currentValue;
      let penaltyLossToday = 0;
      let continueMaturityValue = fd.currentValue;
      let holdEndValue = fd.currentValue;
      let reinvestMaturityValue = fd.currentValue;
      let netBenefit = 0;
      let netBenefitDisplay = 0;
      let breakEvenRate: number | null = null;
      let lockInZeroInterest = false;

      if (hasRequiredInputs) {
        accruedTodayNoPenalty = calculateFDValue(
          principal,
          originalRate,
          startDate,
          todayStr,
          interestType,
          frequency
        );

        if (daysElapsed < 7 || (isNre && daysElapsed < 365)) {
          lockInZeroInterest = true;
          effectivePastRate = 0;
          breakoutPayout = principal;
        } else {
          const baseCardRate = !isNaN(elapsedCardRate) ? Math.min(originalRate, elapsedCardRate) : originalRate;
          effectivePastRate = Math.max(0, baseCardRate - penaltyRate);
          breakoutPayout = calculateFDValue(
            principal,
            effectivePastRate,
            startDate,
            todayStr,
            interestType,
            frequency
          );
        }

        penaltyLossToday = Math.max(0, accruedTodayNoPenalty - breakoutPayout);
        continueMaturityValue = calculateFDValue(
          principal,
          originalRate,
          startDate,
          maturityDate,
          interestType,
          frequency
        );

        breakEvenRate = solveBreakEvenRate(
          breakoutPayout,
          continueMaturityValue,
          todayStr,
          maturityDate,
          compareEndDate,
          interestType,
          frequency
        );

        if (hasNewRate) {
          holdEndValue =
            compareEndDate > maturityDate
              ? calculateFDValue(
                  continueMaturityValue,
                  newRate,
                  maturityDate,
                  compareEndDate,
                  interestType,
                  frequency
                )
              : continueMaturityValue;

          reinvestMaturityValue = calculateFDValue(
            breakoutPayout,
            newRate,
            todayStr,
            compareEndDate,
            interestType,
            frequency
          );
          netBenefit = reinvestMaturityValue - holdEndValue;
          netBenefitDisplay = convertCurrency(netBenefit, fd.currency, displayCurrency, rates);
        } else {
          holdEndValue = continueMaturityValue;
        }
      }

      const shouldReinvest = hasRequiredInputs && hasNewRate && netBenefit > 0;

      return {
        fd,
        inst,
        principal,
        originalRate,
        startDate,
        maturityDate,
        compareEndDate,
        tenureMonths,
        interestType,
        frequency,
        isNre,
        penaltyRate,
        newRate,
        hasNewRate,
        hasRequiredInputs,
        isMatured,
        daysElapsed,
        daysRemaining,
        lockInZeroInterest,
        effectivePastRate,
        breakoutPayout,
        penaltyLossToday,
        continueMaturityValue,
        holdEndValue,
        reinvestMaturityValue,
        netBenefit,
        netBenefitDisplay,
        breakEvenRate,
        shouldReinvest
      };
    });
  }, [fdInvestments, instConfigs, fdOverrides, todayStr, displayCurrency, rates]);

  // Only FDs belonging to institutions where the user entered a new rate
  const evaluatedFds = useMemo(() => {
    return analyzedFds.filter((item) => item.hasNewRate);
  }, [analyzedFds]);

  const beneficialFds = useMemo(() => {
    return evaluatedFds
      .filter((item) => item.shouldReinvest)
      .sort((a, b) => b.netBenefitDisplay - a.netBenefitDisplay);
  }, [evaluatedFds]);

  const displayedFds = useMemo(() => {
    if (resultFilter === 'beneficial') return beneficialFds;
    return [...evaluatedFds].sort((a, b) => b.netBenefitDisplay - a.netBenefitDisplay);
  }, [resultFilter, beneficialFds, evaluatedFds]);

  const totalExtraGain = useMemo(() => {
    return beneficialFds.reduce((sum, item) => sum + item.netBenefitDisplay, 0);
  }, [beneficialFds]);

  const hasAnyEnteredRate = evaluatedFds.length > 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
          <Calculator className="w-7 h-7 text-teal-400" />
          <span>FD Reinvest Analyzer</span>
        </h2>
        <p className="text-secondary text-sm mt-1">
          Enter a new FD rate for any institution below — we&apos;ll automatically show <span className="text-white font-semibold">only the FDs that are worth breaking</span> after premature penalty.
        </p>
      </div>

      {/* Step 1: Enter New Institution Rates */}
      <div className="glass-panel p-5 border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-400" />
            <h3 className="text-base font-bold text-white">1. Enter New Bank Rate by Institution</h3>
          </div>
          <span className="text-xs text-secondary flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-teal-400" />
            Leave blank for banks with no rate change
          </span>
        </div>

        {institutions.length === 0 ? (
          <div className="p-6 text-center text-secondary text-sm">
            No Fixed Deposit (FD) assets found in this portfolio.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {institutions.map(([inst, list]) => {
              const cfg = getInstConfig(inst);
              const instTotal = list.reduce(
                (sum, f) => sum + convertCurrency(f.currentValue, f.currency, displayCurrency, rates),
                0
              );
              const hasRate = Boolean(cfg.newRate && parseFloat(cfg.newRate) > 0);
              const instBeneficialCount = beneficialFds.filter((b) => b.inst === inst).length;

              return (
                <div
                  key={inst}
                  className={`p-4 rounded-xl border transition-all ${
                    hasRate
                      ? 'border-teal-400/60 bg-teal-500/10'
                      : 'border-white/10 bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-sm font-bold text-white truncate" title={inst}>
                      {inst}
                    </span>
                    <span className="text-[11px] font-mono text-secondary shrink-0">
                      {list.length} FD • {formatCurrency(instTotal, displayCurrency)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-secondary uppercase tracking-wider block mb-1">
                        New Rate (%)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        placeholder="e.g. 7.75"
                        value={cfg.newRate}
                        onChange={(e) => updateInstConfig(inst, { newRate: e.target.value })}
                        className="w-full py-1.5 px-2 text-xs font-mono bg-black/40 border border-white/10 rounded-lg text-white focus:border-teal-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-secondary uppercase tracking-wider block mb-1">
                        New Tenure
                      </label>
                      <select
                        value={cfg.newTenureMonths}
                        onChange={(e) => updateInstConfig(inst, { newTenureMonths: e.target.value })}
                        className="w-full py-1.5 px-2 text-xs bg-black/40 border border-white/10 rounded-lg text-white focus:border-teal-400 outline-none"
                      >
                        <option value="6">6 Months</option>
                        <option value="12">1 Year</option>
                        <option value="18">18 Months</option>
                        <option value="24">2 Years</option>
                        <option value="36">3 Years</option>
                        <option value="60">5 Years</option>
                        <option value="original">Orig. Maturity</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-secondary uppercase tracking-wider block mb-1">
                        Penalty (%)
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        max="5"
                        value={cfg.penaltyRate}
                        onChange={(e) => updateInstConfig(inst, { penaltyRate: e.target.value })}
                        className="w-full py-1.5 px-2 text-xs font-mono bg-black/40 border border-white/10 rounded-lg text-white focus:border-teal-400 outline-none"
                      />
                    </div>
                  </div>

                  {hasRate && (
                    <div className="mt-2.5 text-[11px] font-semibold">
                      {instBeneficialCount > 0 ? (
                        <span className="text-emerald-400">
                          ✓ {instBeneficialCount} {instBeneficialCount === 1 ? 'FD' : 'FDs'} beneficial to break
                        </span>
                      ) : (
                        <span className="text-secondary">No FDs worth breaking at {cfg.newRate}%</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2: Results (Only Beneficial FDs by default) */}
      {!hasAnyEnteredRate ? (
        <div className="glass-panel p-10 text-center border border-white/5 flex flex-col items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-white">Ready to Analyze Your FDs</h3>
          <p className="text-secondary text-sm max-w-md">
            Enter a new interest rate for any bank above. Only the Fixed Deposits where breaking and reinvesting beats holding will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Results Header + Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                <span>
                  {beneficialFds.length > 0
                    ? `${beneficialFds.length} ${beneficialFds.length === 1 ? 'FD' : 'FDs'} Worth Breaking`
                    : 'No FDs Worth Breaking'}
                </span>
              </h3>
              {beneficialFds.length > 0 && (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Total Extra Gain: +{formatCurrency(totalExtraGain, displayCurrency)}
                </span>
              )}
            </div>

            {/* Filter Toggle */}
            <div className="flex items-center gap-1 bg-surface-dark p-1 rounded-xl border border-white/5 self-start sm:self-auto">
              <button
                onClick={() => setResultFilter('beneficial')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  resultFilter === 'beneficial'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-secondary hover:text-white'
                }`}
              >
                Worth Breaking ({beneficialFds.length})
              </button>
              <button
                onClick={() => setResultFilter('all_entered')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  resultFilter === 'all_entered'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                    : 'text-secondary hover:text-white'
                }`}
              >
                All Checked ({evaluatedFds.length})
              </button>
            </div>
          </div>

          {displayedFds.length === 0 ? (
            <div className="glass-panel p-8 text-center border border-white/10 space-y-2">
              <div className="text-white font-semibold">Keep your existing FDs!</div>
              <p className="text-xs text-secondary max-w-md mx-auto">
                None of the FDs at the selected institution(s) gain enough at the new rate to overcome the premature withdrawal penalty.
                Switch to <span className="text-teal-300 font-semibold">All Checked ({evaluatedFds.length})</span> to see the break-even rate for each FD.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {displayedFds.map((item) => {
                const { fd } = item;
                const ov = fdOverrides[fd.id] || {};
                const isExpanded = Boolean(expandedCardIds[fd.id]) || !item.hasRequiredInputs;

                return (
                  <div
                    key={fd.id}
                    className={`glass-panel p-5 border flex flex-col justify-between gap-4 ${
                      item.shouldReinvest
                        ? 'border-emerald-500/40 bg-emerald-950/10'
                        : 'border-white/10 bg-white/[0.02]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-white text-sm truncate" title={fd.name}>
                            {fd.name}
                          </h4>
                          {item.isNre && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              NRE
                            </span>
                          )}
                          {!item.isMatured && item.daysRemaining > 0 && item.daysRemaining <= 90 && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded font-mono ${
                                item.daysRemaining <= 30
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-yellow-500/15 text-yellow-300 border border-yellow-500/30'
                              }`}
                            >
                              Matures in {item.daysRemaining}d
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-secondary mt-1 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Landmark className="w-3 h-3 text-teal-400" />
                            {item.inst}
                          </span>
                          <span>•</span>
                          <span className="font-mono">{formatCurrency(item.principal, fd.currency)}</span>
                          {!isNaN(item.originalRate) && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-white">
                                {item.originalRate}% → <span className="text-teal-300 font-bold">{item.newRate}%</span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.shouldReinvest ? (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            +{formatCurrency(item.netBenefit, fd.currency)}
                          </span>
                        ) : item.isMatured ? (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            Matured
                          </span>
                        ) : !item.hasRequiredInputs ? (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/10 text-secondary border border-white/15">
                            Needs Dates/Rate
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                            Hold ({formatCurrency(item.netBenefit, fd.currency)})
                          </span>
                        )}

                        <button
                          onClick={() => toggleCardEdit(fd.id)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-secondary hover:text-white transition-colors"
                          title="Adjust FD assumptions (rate, dates, elapsed card rate)"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Optional Adjustable Assumptions */}
                    {isExpanded && !item.isMatured && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-black/30 border border-white/5 text-xs">
                        <div>
                          <label className="text-[10px] text-secondary block mb-1">Current Rate (%)</label>
                          <input
                            type="number"
                            step="0.05"
                            placeholder="e.g. 7.0"
                            value={ov.rate !== undefined ? ov.rate : (fd.interestRate ?? '')}
                            onChange={(e) => updateFdOverride(fd.id, { rate: e.target.value })}
                            className="w-full py-1 px-2 text-xs font-mono bg-black/40 border border-white/10 rounded text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-secondary block mb-1">Start Date</label>
                          <input
                            type="date"
                            value={item.startDate}
                            onChange={(e) => updateFdOverride(fd.id, { startDate: e.target.value })}
                            className="w-full py-1 px-2 text-xs font-mono bg-black/40 border border-white/10 rounded text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-secondary block mb-1">Maturity Date</label>
                          <input
                            type="date"
                            value={item.maturityDate}
                            onChange={(e) => updateFdOverride(fd.id, { maturityDate: e.target.value })}
                            className="w-full py-1 px-2 text-xs font-mono bg-black/40 border border-white/10 rounded text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-secondary block mb-1">Elapsed Card Rate (%)</label>
                          <input
                            type="number"
                            step="0.05"
                            placeholder={!isNaN(item.originalRate) ? String(item.originalRate) : 'Auto'}
                            value={ov.elapsedCardRate ?? ''}
                            onChange={(e) => updateFdOverride(fd.id, { elapsedCardRate: e.target.value })}
                            className="w-full py-1 px-2 text-xs font-mono bg-black/40 border border-white/10 rounded text-white"
                          />
                        </div>
                      </div>
                    )}

                    {/* Hold vs Break & Reinvest */}
                    {item.hasRequiredInputs && !item.isMatured && (
                      <>
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 space-y-1">
                            <div className="text-[10px] text-secondary uppercase tracking-wider">
                              {item.compareEndDate > item.maturityDate ? 'Hold + Rollover' : 'Hold Maturity'}
                            </div>
                            <div className="font-mono font-bold text-white text-sm">
                              {formatCurrency(item.holdEndValue, fd.currency)}
                            </div>
                            <div className="text-[11px] text-secondary font-mono">
                              {item.originalRate}% → {item.compareEndDate}
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 space-y-1">
                            <div className="text-[10px] text-secondary uppercase tracking-wider">Break Today</div>
                            <div className="font-mono font-bold text-white text-sm">
                              {formatCurrency(item.breakoutPayout, fd.currency)}
                            </div>
                            <div className="text-[11px] text-rose-400 font-mono">
                              {item.lockInZeroInterest
                                ? `0% (${item.daysElapsed}d)`
                                : `-${formatCurrency(item.penaltyLossToday, fd.currency)}`}
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 space-y-1">
                            <div className="text-[10px] text-secondary uppercase tracking-wider">Reinvest Maturity</div>
                            <div className="font-mono font-bold text-teal-300 text-sm">
                              {formatCurrency(item.reinvestMaturityValue, fd.currency)}
                            </div>
                            <div className={`text-[11px] font-mono font-semibold ${item.netBenefit > 0 ? 'text-green-400' : 'text-rose-400'}`}>
                              {item.netBenefit >= 0 ? '+' : ''}{formatCurrency(item.netBenefit, fd.currency)}
                            </div>
                          </div>
                        </div>

                        {item.breakEvenRate !== null && (
                          <div className="flex items-center justify-between text-[11px] text-secondary border-t border-white/5 pt-2.5">
                            <span>
                              Elapsed: <span className="text-white font-mono">{item.daysElapsed}d</span> • Remaining:{' '}
                              <span className="text-white font-mono">{item.daysRemaining}d</span>
                            </span>
                            <span className="flex items-center gap-1">
                              <span>Break-even:</span>
                              <ArrowRight className="w-3 h-3 text-teal-400" />
                              <span className="text-teal-300 font-mono font-bold">{item.breakEvenRate.toFixed(2)}%</span>
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
