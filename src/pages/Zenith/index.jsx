/* eslint-disable no-unused-vars */
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase/index.js';
import BottomNav from '../../components/layout/BottomNav.jsx';
import { showToast } from '../../components/ui/Toast.jsx';
import { CheckCircle2, ArrowRight, Bell, Utensils, Timer, CreditCard, Receipt, ChevronRight, Activity, Flame, Target, Sparkles, Clock, Plus, X, RotateCcw, Play } from 'lucide-react';
import HabitCard from '../../components/domain/zenith/HabitCard.jsx';
import ZoneTab from '../../components/domain/zenith/ZoneTab.jsx';
import HeatmapGrid from '../../components/common/HeatmapGrid.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import BrainDumpEntry from '../../components/domain/zenith/BrainDumpEntry.jsx';
import { TimeSpine } from '../../components/primitives/index.jsx';
import ZenithNextUp from '../../components/domain/zenith/ZenithNextUp.jsx';
import { computeHabitImpact } from '../../engines/zenith/index.js';
import {
  toggleHabit as serviceToggleHabit,
  skipHabit as serviceSkipHabit,
  createHabit as serviceCreateHabit,
  updateHabit as serviceUpdateHabit,
  deleteHabit as serviceDeleteHabit,
  submitDailyReflection as serviceSubmitDailyReflection,
} from '../../services/habitService.js';
import { completeTask as serviceCompleteTask } from '../../services/growthService.js';
import { getHealthSnapshot } from '../../services/healthService.js';
import DayReceiptModal from '../../components/domain/zenith/DayReceiptModal.jsx';
import { isModuleEnabled } from '../../config/features.js';
import { todayStr } from '../../lib/dateUtils.js';

const ZONE_OPTIONS = [
  { id: 'mind', label: 'Mind', icon: '🧠' },
  { id: 'body', label: 'Body', icon: '⚡' },
  { id: 'growth', label: 'Growth', icon: '🌱' },
  { id: 'soul', label: 'Soul', icon: '🌌' },
];

const QUICK_ICONS = ['🌱', '⚡', '🧠', '🌌', '💧', '🏃', '📚', '🧘', '🎯', '💤'];

// ─── colour tokens (Zenith Premium palette) ──────────────────────────────────
const C = {
  bg:        '#0B0D0F',
  surface:   '#17181B',
  surfaceAlt:'#1C1D21',
  border:    '#26272C',
  border2:   '#2E2F35',
  accent:    '#8B7FFF',   // violet  — OS Score
  cyan:      '#5EE6F5',   // cyan    — briefing
  green:     '#10B981',   // emerald — completed
  amber:     '#F59E0B',
  red:       '#EF4444',
  muted:     '#71717A',
  text:      '#FFFFFF',
  subtext:   '#A1A1AA',
};

// Timeline node colours keyed by type
const nodeColor = {
  sleep:   '#8B5CF6',
  water:   '#06B6D4',
  food:    '#F59E0B',
  workout: '#EC4899',
  focus:   '#7F77DD',
  task:    '#10B981',
  expense: '#FF9800',
};

// Reflection questions for perfect-day reflections
const REFLECTION_QUESTIONS = [
  'What was the hardest habit to complete today?',
  'What are you most proud of today?',
  'What would you do differently tomorrow?',
  'Which habit gave you the most energy?',
  "What's one thing you learned about yourself today?",
];

// Utility mapping for habit zone colors
const ZONE_COLORS = {
  mind: 'var(--color-zone-mind)',
  body: 'var(--color-zone-body)',
  growth: 'var(--color-zone-growth)',
  soul: 'var(--color-zone-soul)',
};

// Helpers
const getTodayStr = () => new Date().toLocaleDateString('en-CA');
const getStartOfWeekStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return d.toLocaleDateString('en-CA');
};

const isTodayLocal = (timestampStr, todayVal) => {
  if (!timestampStr) return false;
  return new Date(timestampStr).toLocaleDateString('en-CA') === todayVal;
};



const compileCyberneticDirectives = (os, recovery, sleepHrs, debt, water, tasksDone, tasksTotal, spent, limit, focusMins, runwayMonths) => {
  let p1 = "";
  if (os >= 80) {
    p1 = `Zyrbit operating at peak performance (OS Score: ${os}/100). Momentum is established.`;
  } else if (os >= 60) {
    p1 = `Zyrbit status nominal (OS Score: ${os}/100). Maintain steady execution.`;
  } else {
    p1 = `Zyrbit status critical (OS Score: ${os}/100). Gravitational decay detected. Execute priority backlog.`;
  }

  let p2 = "";
  if (runwayMonths < 3.0) {
    p2 = `Runway depletion is critical. Discretionary spending must be frozen.`;
  } else if (focusMins >= 120) {
    p2 = `Cognitive focus limits achieved. Transition to active recovery.`;
  } else {
    p2 = `Focus blocks logged: ${Math.round(focusMins)}m. Clear the priority backlog.`;
  }

  return `${p1} ${p2}`;
};

const calculateOsScore = (
  completedTasksToday, totalTasksToday,
  focusMins, sprintDailyTarget, sprintTargetToDate, sprintLoggedToDate, sprintActive,
  recoveryScore, sleepHrs, waterMlToday,
  monthTotalSpent, monthlyBudget, runwayMonths
) => {
  let tasksRatio = 1.0;
  if (totalTasksToday > 0) {
    tasksRatio = completedTasksToday / totalTasksToday;
  } else {
    tasksRatio = completedTasksToday > 0 ? 1.0 : 0.8;
  }
  const tasksScore = tasksRatio * 15;

  const focusTarget = sprintDailyTarget || 90;
  const focusRatio = Math.min(1.0, focusMins / focusTarget);
  const focusContribution = focusRatio * 15;

  let sprintRatio = 0.8;
  if (sprintActive && sprintTargetToDate > 0) {
    sprintRatio = Math.min(1.0, sprintLoggedToDate / sprintTargetToDate);
  }
  const sprintContribution = sprintRatio * 10;
  const growthTotal = tasksScore + focusContribution + sprintContribution;

  const recoveryContribution = (recoveryScore / 100) * 15;
  const sleepRatio = Math.min(1.0, sleepHrs / 7.5);
  const sleepContribution = sleepRatio * 10;
  const waterRatio = Math.min(1.0, waterMlToday / 3000);
  const waterContribution = waterRatio * 5;
  const healthTotal = recoveryContribution + sleepContribution + waterContribution;

  const spentRatio = monthlyBudget > 0 ? Math.min(1.0, monthTotalSpent / monthlyBudget) : 0;
  const budgetRatio = Math.max(0.0, 1.0 - spentRatio);
  const budgetContribution = budgetRatio * 15;

  const runwayRatio = Math.min(1.0, runwayMonths / 6.0);
  const runwayContribution = runwayRatio * 15;
  const wealthTotal = budgetContribution + runwayContribution;

  const total = Math.max(0, Math.min(100, Math.round(growthTotal + healthTotal + wealthTotal)));
  return {
    total,
    growth: Math.round(growthTotal),
    health: Math.round(healthTotal),
    wealth: Math.round(wealthTotal)
  };
};

const compileTopPriorities = (
  recoveryScore,
  monthlyBudgetExceeded,
  overdueTasks,
  focusMins,
  sprintDailyTarget,
  sprintActive,
  tasksDueToday
) => {
  const candidates = [];

  if (recoveryScore < 50) {
    candidates.push({
      id: 'low_recovery_protocol',
      name: `Rest day — focus on sleep and water (${recoveryScore}% recovery)`,
      pScore: 95,
      type: 'health_action'
    });
  }

  if (monthlyBudgetExceeded) {
    candidates.push({
      id: 'discretionary_freeze',
      name: 'Monthly budget reached — slow down spending today',
      pScore: 90,
      type: 'wealth_action'
    });
  }

  const sprintDeficit = sprintActive ? Math.max(0, (sprintDailyTarget || 90) - focusMins) : 0;
  if (sprintActive && sprintDeficit > 0) {
    candidates.push({
      id: 'sprint_deficit',
      name: `Log ${sprintDeficit}m of focus to stay on sprint track`,
      pScore: 75 + Math.min(20, sprintDeficit / 10),
      type: 'growth_action'
    });
  }

  for (const t of overdueTasks) {
    const daysOverdue = Math.max(1, Math.round((Date.now() - new Date(t.due_date).getTime()) / 86400000));
    const priority = t.priority ?? 3;
    const priorityWeight = priority === 1 ? 10 : priority === 2 ? 5 : 0;
    candidates.push({
      id: t.id,
      name: `${t.name} — overdue${daysOverdue > 1 ? ` ${daysOverdue}d` : ''}`,
      pScore: Math.min(93, 80 + priorityWeight + daysOverdue),
      type: 'task',
      taskObj: t
    });
  }

  for (const t of tasksDueToday) {
    const priority = t.priority ?? 3;
    const priorityWeight = priority === 1 ? 10 : priority === 2 ? 5 : 0;
    candidates.push({
      id: t.id,
      name: t.name,
      pScore: 60 + priorityWeight,
      type: 'task',
      taskObj: t
    });
  }

  candidates.sort((a, b) => b.pScore - a.pScore);
  return candidates.slice(0, 3);
};

export default function Zenith() {
  const navigate = useNavigate();
  const [user, setUser]       = useState(null);
  const [profile, setProfile] = useState(null);
  const [showAllZenith, setShowAllZenith] = useState(false);
  const formattedDatePill = useMemo(() => {
    return new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ›';
  }, []);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  // Raw Database States
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [sleepLogs, setSleepLogs] = useState([]);
  const [waterLogs, setWaterLogs] = useState([]);
  const [moveLogs, setMoveLogs] = useState([]);
  const [focusSessions, setFocusSessions] = useState([]);
  const [sprintData, setSprintData] = useState([]);
  const [expSettings, setExpSettings] = useState(null);
  const [income, setIncome] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [bills, setBills] = useState([]);
  const [goals, setGoals] = useState([]);
  const [foodLogs, setFoodLogs] = useState([]);   // today's meal_logs
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('zyrbit_welcome_dismissed') === 'true' : false;
  });

  // Habits State
  const [habits, setHabits] = useState([]);
  const [activity, setActivity] = useState([]);
  const [streaks, setStreaks] = useState({});
  const [longestStreaks, setLongestStreaks] = useState({});
  const [activeZone, setActiveZone] = useState('all');
  const [celebrationShown, setCelebrationShown] = useState(() => {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('zyrbit_celebration_date') === todayStr() : false;
  });
  const [showCelebration, setShowCelebration] = useState(false);
  const [showWeeklyReview, setShowWeeklyReview] = useState(false);
  const [bestStreak, setBestStreak] = useState(0);
  const [showDayReceipt, setShowDayReceipt] = useState(false);

  const userRef = useRef(null);

  // Reflection State
  const [showReflection, setShowReflection] = useState(false);
  const [reflectionText, setReflectionText] = useState('');
  const [reflectionQuestion, setReflectionQuestion] = useState('');

  // Add/Edit Habit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editHabit, setEditHabit] = useState(null);
  const [skipTarget, setSkipTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ name: '', zone: 'mind', icon: '🌱', frequency: 'daily', reminder_enabled: false, reminder_time: '' });

  // Submission Locks
  const [submittingHabits, setSubmittingHabits] = useState({});
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  const today = getTodayStr();

  // ── Derived State Calculations (useMemo) ───────────────────────────────────
  const ctx = React.useMemo(() => {
    const completedTasksToday = tasks.filter(t => t.status === 'done' && isTodayLocal(t.completed_at, today)).length;
    const totalTasksToday = tasks.filter(t => t.due_date === today || (t.status === 'done' && isTodayLocal(t.completed_at, today))).length;
    const focusMins = focusSessions ? focusSessions.reduce((s, f) => s + (f.duration_minutes || 0), 0) : 0;
    const lastSleep = sleepLogs[0];
    const sleepHrs = (lastSleep && lastSleep.sleep_date === today) ? Number(lastSleep.duration_hours) : 0;
    const targetSleep = 7.5;
    const sleepDebt = sleepLogs.reduce((acc, log) => acc + (targetSleep - Number(log.duration_hours)), 0);
    const todayWater = waterLogs.reduce((sum, item) => sum + item.amount_ml, 0);
    const todayExps = expenses.filter(e => e.expense_date === today);
    const spent = todayExps.reduce((s, e) => s + Number(e.amount), 0);
    const dailyLimit = expSettings?.monthly_budget ? Number(expSettings.monthly_budget) / 30 : 500;
    
    const activeSprint = sprintData?.[0] || null;
    const sprintActive = !!activeSprint;
    const sprintDailyTarget = activeSprint?.daily_focus_minutes || 90;
    let sprintLoggedToDate = activeSprint?.focus_logged_minutes || 0;
    let sprintTargetToDate = 0;
    if (activeSprint) {
      const start = new Date(activeSprint.start_date + 'T00:00:00');
      const end = new Date(activeSprint.end_date + 'T00:00:00');
      const totalDays = Math.max(1, Math.round((end - start) / 86400000));
      const day = Math.max(1, Math.min(totalDays, Math.ceil((Date.now() - start.getTime()) / 86400000)));
      sprintTargetToDate = activeSprint.daily_focus_minutes * day;
    }
    
    const totalIncome = income.reduce((s, i) => s + Number(i.amount), 0);
    const totalExpenseAllTime = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const liquidCash = totalIncome - totalExpenseAllTime;
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0];
    const burnLast30 = expenses.filter(e => e.expense_date >= thirtyDaysAgoStr).reduce((s, e) => s + Number(e.amount), 0);
    const runwayMonths = burnLast30 > 0 ? (liquidCash / burnLast30) : 99;
    
    const upcomingUnpaidBills = bills.filter(b => b.status === 'unpaid').sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
    const nextBill = upcomingUnpaidBills[0] || null;
    
    const goalsCount = goals.length;
    const completedGoals = goals.filter(g => g.is_complete).length;
    const overdueTasksCount = tasks.filter(t => t.status === 'todo' && t.due_date && t.due_date < today).length;
    
    const lastFocusSession = focusSessions.length > 0 ? focusSessions[focusSessions.length - 1] : null;
    const lastFocusTopic = lastFocusSession?.notes || (focusSessions.length > 0 ? 'Deep Work' : 'No focus today');
    const lastFocusMins = Math.round(focusMins);
    const runwayDays = runwayMonths >= 99 ? 9999 : Math.max(0, Math.round(runwayMonths * 30));

    return {
      completedTasks: completedTasksToday,
      totalTasks: totalTasksToday,
      focusHours: Number((focusMins / 60).toFixed(1)),
      sleep: sleepHrs,
      sleepDebt,
      water: todayWater,
      spent,
      limit: Math.round(dailyLimit),
      sprintActive,
      sprintDailyTarget,
      sprintTargetToDate,
      sprintLoggedToDate,
      liquidCash,
      runwayMonths,
      runwayDays,
      lastFocusTopic,
      lastFocusMins,
      nextBill,
      overdueTasksCount,
      goalsCount,
      completedGoals
    };
  }, [tasks, focusSessions, sleepLogs, waterLogs, expenses, expSettings, sprintData, income, bills, goals, today]);

  const recoveryScore = React.useMemo(() => {
    const lastSleep = sleepLogs[0];
    const targetSleep = 7.5;
    const sleepDebt = sleepLogs.reduce((acc, log) => acc + (targetSleep - Number(log.duration_hours)), 0);
    const sleepScore = Math.max(0, 100 - (sleepDebt * 12));
    const lastQuality = lastSleep ? lastSleep.quality : 3;
    const qualityScore = lastQuality * 20;
    const sleepContribution = (sleepScore * 0.5) + (qualityScore * 0.3);
    
    const todayWater = waterLogs.reduce((sum, item) => sum + item.amount_ml, 0);
    const todayExerciseMins = moveLogs.filter(m => m.log_date === today).reduce((sum, m) => sum + m.active_minutes, 0);
    const dynamicWaterTarget = 3000 + (Math.floor(todayExerciseMins / 30) * 500);
    const waterRatio = Math.min(1.0, todayWater / dynamicWaterTarget);
    const hydrationContribution = waterRatio * 100 * 0.2;
    
    const todayMaxRpe = moveLogs.length > 0 ? Math.max(...moveLogs.map(m => m.rpe), 0) : 5;
    const isOverexerted = todayExerciseMins > 90 && sleepDebt > 3.0;
    const strainPenalty = isOverexerted ? Math.min(15, (todayExerciseMins / 60) * todayMaxRpe) : 0;
    
    return Math.max(0, Math.min(100, Math.round(sleepContribution + hydrationContribution - strainPenalty)));
  }, [sleepLogs, waterLogs, moveLogs, today]);

  const oneInsight = React.useMemo(() => {
    if (recoveryScore >= 80) {
      return "Your recovery is high today. It's a great day for deep work.";
    } else if (recoveryScore >= 50) {
      return "Steady recovery today. Maintain focus on your main priority.";
    } else {
      return "Your capacity is low today. Prioritize rest and active recovery.";
    }
  }, [recoveryScore]);

  const { osScore, osBreakdown } = React.useMemo(() => {
    const focusMins = focusSessions ? focusSessions.reduce((s, f) => s + (f.duration_minutes || 0), 0) : 0;
    const lastSleep = sleepLogs[0];
    const sleepHrs = (lastSleep && lastSleep.sleep_date === today) ? Number(lastSleep.duration_hours) : 0;
    const todayWater = waterLogs.reduce((sum, item) => sum + item.amount_ml, 0);
    const todayExps = expenses.filter(e => e.expense_date === today);
    const spent = todayExps.reduce((s, e) => s + Number(e.amount), 0);
    const monthlyBudget = expSettings?.monthly_budget || 15000;
    
    const activeSprint = sprintData?.[0] || null;
    const sprintActive = !!activeSprint;
    const sprintDailyTarget = activeSprint?.daily_focus_minutes || 90;
    let sprintLoggedToDate = activeSprint?.focus_logged_minutes || 0;
    let sprintTargetToDate = 0;
    if (activeSprint) {
      const start = new Date(activeSprint.start_date + 'T00:00:00');
      const end = new Date(activeSprint.end_date + 'T00:00:00');
      const totalDays = Math.max(1, Math.round((end - start) / 86400000));
      const day = Math.max(1, Math.min(totalDays, Math.ceil((Date.now() - start.getTime()) / 86400000)));
      sprintTargetToDate = activeSprint.daily_focus_minutes * day;
    }
    
    const scoreObj = calculateOsScore(
      ctx.completedTasks, ctx.totalTasks,
      focusMins, sprintDailyTarget, sprintTargetToDate, sprintLoggedToDate, sprintActive,
      recoveryScore, sleepHrs, todayWater,
      spent, monthlyBudget, ctx.runwayMonths
    );
    return {
      osScore: scoreObj.total,
      osBreakdown: { growth: scoreObj.growth, health: scoreObj.health, wealth: scoreObj.wealth }
    };
  }, [ctx, focusSessions, sleepLogs, waterLogs, expenses, expSettings, sprintData, recoveryScore, today]);

  const winsCount = React.useMemo(() => {
    const focusMins = focusSessions ? focusSessions.reduce((s, f) => s + (f.duration_minutes || 0), 0) : 0;
    const lastSleep = sleepLogs[0];
    const sleepHrs = (lastSleep && lastSleep.sleep_date === today) ? Number(lastSleep.duration_hours) : 0;
    const todayWater = waterLogs.reduce((sum, item) => sum + item.amount_ml, 0);
    const todayExerciseMins = moveLogs.filter(m => m.log_date === today).reduce((sum, m) => sum + m.active_minutes, 0);
    
    const dynamicWaterTarget = 3000 + (Math.floor(todayExerciseMins / 30) * 500);
    
    let winsToday = ctx.completedTasks;
    if (focusMins > 0 && focusMins >= ctx.sprintDailyTarget) winsToday += 1;
    if (todayWater > 0 && todayWater >= dynamicWaterTarget) winsToday += 1;
    if (sleepHrs > 0) winsToday += 1;
    if (todayExerciseMins > 0) winsToday += 1;
    return winsToday;
  }, [ctx, focusSessions, sleepLogs, waterLogs, moveLogs, today]);

  // ── Food totals for today ──────────────────────────────────────────────────
  const foodTotals = React.useMemo(() => ({
    calories: Math.round(foodLogs.reduce((s, l) => s + (l.calories || 0), 0)),
    protein:  Math.round(foodLogs.reduce((s, l) => s + (l.protein  || 0), 0)),
    carbs:    Math.round(foodLogs.reduce((s, l) => s + (l.carbs    || 0), 0)),
    fat:      Math.round(foodLogs.reduce((s, l) => s + (l.fat      || 0), 0)),
    meals:    foodLogs.length,
  }), [foodLogs]);

  const aiBriefing = React.useMemo(() => {
    return compileCyberneticDirectives(
      osScore,
      recoveryScore,
      ctx.sleep,
      ctx.sleepDebt,
      ctx.water,
      ctx.completedTasks,
      ctx.totalTasks,
      ctx.spent,
      ctx.limit,
      ctx.focusHours * 60,
      ctx.runwayMonths
    );
  }, [osScore, recoveryScore, ctx]);

  const [customPrioritiesDone, setCustomPrioritiesDone] = useState({});

  const priorities = React.useMemo(() => {
    const overdueTasksList = tasks.filter(t => t.status === 'todo' && t.due_date && t.due_date < today);
    const tasksDueTodayList = tasks.filter(t => t.status === 'todo' && t.due_date === today);
    const monthlyBudgetExceeded = ctx.spent > (expSettings?.monthly_budget || 15000);
    const focusMins = focusSessions ? focusSessions.reduce((s, f) => s + (f.duration_minutes || 0), 0) : 0;
    
    // v1: hidden modules don't push priorities onto Home
    const compiled = compileTopPriorities(
      isModuleEnabled('health') ? recoveryScore : 100,
      isModuleEnabled('wealth') && monthlyBudgetExceeded,
      overdueTasksList,
      focusMins,
      ctx.sprintDailyTarget,
      ctx.sprintActive,
      tasksDueTodayList
    );

    // Apply custom completed state toggles
    return compiled.map(p => ({
      ...p,
      done: p.done || !!customPrioritiesDone[p.id]
    }));
  }, [tasks, recoveryScore, ctx, focusSessions, expSettings, today, customPrioritiesDone]);

  const timeline = React.useMemo(() => {
    const rawEvents = [];
    const todayExps = expenses.filter(e => e.expense_date === today);
    const lastSleep = sleepLogs[0];
    
    activity.filter(l => l.status === 'completed' && l.completed_date === today).forEach(log => {
      const h = habits.find(x => x.id === log.habit_id);
      rawEvents.push({
        ts: new Date(log.created_at || today + 'T07:00:00').getTime(),
        type: 'task',
        text: `${h ? h.icon : '✅'} Habit done: ${h ? h.name : 'Unknown'}`
      });
    });
    
    tasks.filter(t => t.status === 'done' && isTodayLocal(t.completed_at, today)).forEach(t => {
      rawEvents.push({
        ts: new Date(t.completed_at || today + 'T11:00:00').getTime(),
        type: 'task',
        text: `Task done: ${t.name}`
      });
    });
    
    if (lastSleep && lastSleep.sleep_date === today) {
      rawEvents.push({
        ts: new Date(today + 'T06:00:00').getTime(),
        type: 'sleep',
        text: `Slept ${Number(lastSleep.duration_hours).toFixed(1)}h — Quality ${lastSleep.quality}/5`
      });
    }
    
    waterLogs.forEach(w => {
      rawEvents.push({
        ts: new Date(w.created_at || today + 'T08:00:00').getTime(),
        type: 'water',
        text: `Hydration +${w.amount_ml}ml`
      });
    });
    
    moveLogs.filter(m => m.log_date === today).forEach(m => {
      rawEvents.push({
        ts: new Date(m.created_at || today + 'T09:00:00').getTime(),
        type: 'workout',
        text: `${m.activity_type} — ${m.active_minutes}min (RPE ${m.rpe})`
      });
    });
    
    focusSessions.filter(f => f.session_date === today).forEach(f => {
      rawEvents.push({
        ts: new Date(f.started_at || today + 'T10:00:00').getTime(),
        type: 'focus',
        text: `Focus session — ${f.duration_minutes}min`
      });
    });

    foodLogs.forEach(l => {
      rawEvents.push({
        ts: new Date(l.created_at || today + 'T12:30:00').getTime(),
        type: 'food',
        text: `${l.meal_type ? l.meal_type.charAt(0).toUpperCase() + l.meal_type.slice(1) : 'Meal'}: ${l.food_name} — ${Math.round(l.calories || 0)} kcal`
      });
    });
    
    todayExps.forEach(e => {
      rawEvents.push({
        ts: new Date(e.created_at || today + 'T12:00:00').getTime(),
        type: 'expense',
        text: `₹${Number(e.amount).toFixed(0)} — ${e.note || e.category || 'Expense'}`
      });
    });
    
    rawEvents.sort((a, b) => a.ts - b.ts);
    return rawEvents.map(e => ({
      time: new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      type: e.type,
      text: e.text
    }));
  }, [activity, habits, tasks, sleepLogs, waterLogs, moveLogs, focusSessions, expenses, foodLogs, today]);

  const yearlyCompletionsMap = React.useMemo(() => {
    const map = {};
    activity.forEach(log => {
      if (log.status === 'completed' && log.completed_date) {
        map[log.completed_date] = (map[log.completed_date] || 0) + 1;
      }
    });
    return map;
  }, [activity]);

  const weeklyCompletionScore = React.useMemo(() => {
    if (habits.length === 0) return 0;
    const sevenDaysAgoStr = (() => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toLocaleDateString('en-CA') })()
    const comps = activity.filter(log => log.completed_date >= sevenDaysAgoStr && log.status === 'completed').length;
    const maxPossible = habits.length * 7;
    return Math.round((comps / maxPossible) * 100);
  }, [activity, habits]);

  const dailyMetrics = React.useMemo(() => {
    const map = {};
    focusSessions.forEach(f => {
      if (f.session_date) {
        map[f.session_date] = (map[f.session_date] || 0) + (f.duration_minutes || 0);
      }
    });
    return Object.keys(map).map(dateStr => ({
      log_date: dateStr,
      focus_minutes: map[dateStr],
      os_score: osScore,
    }));
  }, [focusSessions, osScore]);

  const habitImpacts = React.useMemo(() => {
    const res = {};
    habits.forEach(h => {
      res[h.id] = computeHabitImpact(h.id, activity, dailyMetrics);
    });
    return res;
  }, [habits, activity, dailyMetrics]);

  const habitInsights = React.useMemo(() => {
    const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayTotals = [0,0,0,0,0,0,0];
    
    const thirtyDaysAgoStr = (() => { const d = new Date(); d.setDate(d.getDate() - 29); return d.toLocaleDateString('en-CA') })()
    const recentLogs = activity.filter(l => l.completed_date >= thirtyDaysAgoStr && l.status === 'completed');
    recentLogs.forEach(l => {
      if (l.completed_date) {
        const d = new Date(l.completed_date);
        dayTotals[d.getDay()]++;
      }
    });
    const bestDayIdx = dayTotals.indexOf(Math.max(...dayTotals));
    const bestDay = dayTotals[bestDayIdx] > 0 ? DAY_NAMES[bestDayIdx] : 'No logs yet';

    let mostConsistent = 'None yet';
    let maxStreak = 0;
    habits.forEach(h => {
      const streakVal = streaks[h.id] || 0;
      if (streakVal > maxStreak) {
        maxStreak = streakVal;
        mostConsistent = h.name;
      }
    });
    if (maxStreak === 0 && habits.length > 0) {
      let bestRate = 0;
      habits.forEach(h => {
        const hLogs = activity.filter(l => l.habit_id === h.id && l.completed_date >= thirtyDaysAgoStr && l.status === 'completed');
        if (hLogs.length > bestRate) {
          bestRate = hLogs.length;
          mostConsistent = h.name;
        }
      });
    }

    const yesterdayStr = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toLocaleDateString('en-CA') })()
    const missedList = [];
    habits.forEach(h => {
      const hasLog = activity.some(l => l.habit_id === h.id && l.completed_date === yesterdayStr);
      if (!hasLog) {
        missedList.push(h.name);
      }
    });
    const missedText = missedList.length > 0 ? missedList.slice(0, 2).join(', ') + (missedList.length > 2 ? '...' : '') : 'None!';

    return {
      bestDay,
      mostConsistent,
      missedYesterday: missedText
    };
  }, [activity, habits, streaks]);

  const loadHabitsAndStreaks = useCallback(async (uid) => {
    const since365 = (() => { const d = new Date(); d.setDate(d.getDate() - 365); return d.toLocaleDateString('en-CA') })()
    const results = await Promise.allSettled([
      supabase.from('habits').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
      supabase.from('activity_log').select('*').eq('user_id', uid).gte('completed_date', since365),
      supabase.from('user_streaks').select('*').eq('user_id', uid)
    ]);

    const habitsRes = results[0].status === 'fulfilled' ? results[0].value : { data: [] };
    const activityRes = results[1].status === 'fulfilled' ? results[1].value : { data: [] };
    const streaksRes = results[2].status === 'fulfilled' ? results[2].value : { data: [] };

    setHabits(habitsRes?.data || []);
    setActivity(activityRes?.data || []);

    const streaksData = streaksRes?.data || [];
    const smap = {};
    const lmap = {};
    streaksData.forEach(s => {
      smap[s.habit_id] = s.current_streak;
      lmap[s.habit_id] = s.longest_streak || s.current_streak || 0;
    });
    setStreaks(smap);
    setLongestStreaks(lmap);
    const streakVal = streaksData.reduce((max, s) => Math.max(max, s.current_streak || 0), 0) || 0;
    setBestStreak(streakVal);
  }, []);

  const loadGrowthData = useCallback(async (uid) => {
    const results = await Promise.allSettled([
      supabase.from('growth_tasks').select('*, growth_projects(name)').eq('user_id', uid),
      supabase.from('growth_focus_sessions').select('started_at, duration_minutes, session_date').eq('user_id', uid).eq('session_date', today),
      supabase.from('growth_sprints').select('*').eq('user_id', uid).eq('status', 'active').limit(1),
      supabase.from('study_goals').select('*').eq('user_id', uid),
      supabase.from('growth_projects').select('id, name, icon, status').eq('user_id', uid).neq('status', 'archived')
    ]);

    const tasksRes = results[0].status === 'fulfilled' ? results[0].value : { data: [] };
    const focusRes = results[1].status === 'fulfilled' ? results[1].value : { data: [] };
    const sprintRes = results[2].status === 'fulfilled' ? results[2].value : { data: [] };
    const goalsRes = results[3].status === 'fulfilled' ? results[3].value : { data: [] };
    const projectsRes = results[4].status === 'fulfilled' ? results[4].value : { data: [] };

    setTasks(tasksRes?.data || []);
    setFocusSessions(focusRes?.data || []);
    setSprintData(sprintRes?.data || []);
    setGoals(goalsRes?.data || []);
    setProjects(projectsRes?.data || []);
  }, [today]);

  const loadHealthData = useCallback(async (uid) => {
    try {
      const res = await getHealthSnapshot(uid, today);
      if (res.success && res.raw) {
        setSleepLogs(res.raw.sleepLogs || []);
        setWaterLogs(res.raw.waterLogs || []);
        setMoveLogs(res.raw.moveLogs || []);
        setFoodLogs(res.raw.mealLogs || []);
      }
    } catch (err) {
      console.warn('Failed to load health snapshot in Zenith:', err.message);
    }
  }, [today]);

  const loadWealthData = useCallback(async (uid) => {
    const results = await Promise.allSettled([
      supabase.from('wealth_settings').select('monthly_budget').or(`user_id.eq.${uid},id.eq.${uid}`).maybeSingle(),
      supabase.from('wealth_income').select('amount').eq('user_id', uid),
      supabase.from('money_expenses').select('amount, created_at, note, category, expense_date').eq('user_id', uid),
      supabase.from('wealth_bills').select('*').eq('user_id', uid)
    ]);

    const settingsRes = results[0].status === 'fulfilled' ? results[0].value : { data: null };
    const incomeRes = results[1].status === 'fulfilled' ? results[1].value : { data: [] };
    const expensesRes = results[2].status === 'fulfilled' ? results[2].value : { data: [] };
    const billsRes = results[3].status === 'fulfilled' ? results[3].value : { data: [] };

    setExpSettings(settingsRes?.data || null);
    setIncome(incomeRes?.data || []);
    setExpenses(expensesRes?.data || []);
    setBills(billsRes?.data || []);
  }, []);

  const loadFoodData = useCallback(async () => {
    // Cohesively gathered through getHealthSnapshot in loadHealthData
  }, []);

  const loadData = useCallback(async (uid, isBackground = false) => {
    if (!isBackground) {
      setLoading(true);
    }
    setError(null);
    try {
      await Promise.allSettled([
        supabase.from('profiles').select('*').eq('id', uid).single().then(res => { if (res.data) setProfile(res.data); }),
        loadHabitsAndStreaks(uid),
        loadGrowthData(uid),
        loadHealthData(uid),
        loadWealthData(uid),
        loadFoodData(uid),
      ]);
    } catch (err) {
      console.error('Failed to load Zenith data:', err);
    } finally {
      setLoading(false);
    }
  }, [loadHabitsAndStreaks, loadGrowthData, loadHealthData, loadWealthData, loadFoodData]);

  // ── load ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        userRef.current = user;
        setUser(user);
        loadData(user.id);
      } else {
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session?.user) {
            userRef.current = session.user;
            setUser(session.user);
            loadData(session.user.id);
          } else {
            setLoading(false);
          }
        }).catch(() => setLoading(false));
      }
    }).catch(() => setLoading(false));

    // Weekly Review — show every Sunday
    const now = new Date();
    if (now.getDay() === 0) {
      const weekKey = `${now.getFullYear()}-W${Math.ceil(now.getDate() / 7)}`;
      const alreadySeen = typeof localStorage !== 'undefined' ? localStorage.getItem(`dexos_weekly_review_${weekKey}`) : null;
      if (!alreadySeen) {
        setTimeout(() => setShowWeeklyReview(true), 2000);
      }
    }
  }, [loadData]);

  // ─── Dex OS Live Invalidation ──────────────────────────────────────────────
  useEffect(() => {
    const handleDexRefresh = () => {
      const activeUid = userRef.current?.id || user?.id;
      if (activeUid) loadData(activeUid, true);
    };
    window.addEventListener('dexos:refresh', handleDexRefresh);
    return () => window.removeEventListener('dexos:refresh', handleDexRefresh);
  }, [user, loadData]);

  const checkAllDone = useCallback(async (optimisticActivity) => {
    const currentUser = userRef.current
    if (!currentUser) return;
    const currentCompleted = new Set(optimisticActivity.filter(l => l.completed_date === today && l.status === 'completed').map(l => l.habit_id))
    const allDone = habits.every(h => currentCompleted.has(h.id))
    
    if (allDone && habits.length > 0 && !celebrationShown) {
      setCelebrationShown(true)
      localStorage.setItem('zyrbit_celebration_date', today)

      // Show reflection first, then celebration
      const q = REFLECTION_QUESTIONS[Math.floor(Math.random() * REFLECTION_QUESTIONS.length)]
      setReflectionQuestion(q)
      setReflectionText('')
      setTimeout(() => setShowReflection(true), 400)
    }
  }, [habits, celebrationShown, today])

  const handleToggle = useCallback(async (habit) => {
    const currentUser = userRef.current;
    if (!currentUser || !habit?.id) return;
    if (submittingHabits[habit.id]) return;

    setSubmittingHabits(prev => ({ ...prev, [habit.id]: true }));

    try {
      const completedToday = new Set(
        activity.filter(log => log.completed_date === today && log.status === 'completed').map(l => l.habit_id)
      );
      const isCompleted = completedToday.has(habit.id);

      const res = await serviceToggleHabit({
        userId: currentUser.id,
        habitId: habit.id,
        date: today,
        isCompleted,
      });

      if (!res.success) {
        showToast(isCompleted ? '❌ Failed to uncheck habit.' : "❌ Failed to log today's habit.", 'error');
      } else {
        if (!isCompleted) {
          showToast('✅ Habit logged!', 'success');
          const nextActivity = [...activity, res.data];
          setActivity(nextActivity);
          checkAllDone(nextActivity);
          await loadHabitsAndStreaks(currentUser.id);
        } else {
          setActivity(prev => prev.filter(l => !(l.habit_id === habit.id && l.completed_date === today && l.status === 'completed')));
          await loadHabitsAndStreaks(currentUser.id);
        }
      }
    } finally {
      setSubmittingHabits(prev => {
        const next = { ...prev };
        delete next[habit.id];
        return next;
      });
    }
  }, [activity, today, loadHabitsAndStreaks, checkAllDone, submittingHabits]);

  const handleSkip = async (habit) => {
    const currentUser = userRef.current;
    if (!currentUser || !habit?.id) return;
    if (submittingHabits[habit.id]) return;

    setSkipTarget(null);
    setSubmittingHabits(prev => ({ ...prev, [habit.id]: true }));

    try {
      const res = await serviceSkipHabit({
        userId: currentUser.id,
        habitId: habit.id,
        date: today,
      });

      if (res.success) {
        showToast('⏭️ Skipped — stay consistent tomorrow!', 'warning');
        setActivity(prev => [...prev, res.data]);
        await loadHabitsAndStreaks(currentUser.id);
      } else {
        showToast('❌ Failed to skip habit.', 'error');
      }
    } finally {
      setSubmittingHabits(prev => {
        const next = { ...prev };
        delete next[habit.id];
        return next;
      });
    }
  };

  const saveHabit = async () => {
    const currentUser = userRef.current;
    if (!form.name.trim() || !currentUser || isSubmittingForm) return;
    setIsSubmittingForm(true);
    const color = ZONE_COLORS[form.zone] || '#5EE6F5';
    
    try {
      if (editHabit) {
        const res = await serviceUpdateHabit({
          userId: currentUser.id,
          habitId: editHabit.id,
          name: form.name.trim(),
          zone: form.zone,
          icon: form.icon,
          frequency: form.frequency,
          reminder_enabled: form.reminder_enabled,
          reminder_time: form.reminder_time,
          color,
        });

        if (res.success) {
          showToast('✅ Habit updated!', 'success');
          setShowModal(false);
          await loadHabitsAndStreaks(currentUser.id);
        } else {
          showToast('❌ Failed to update habit.', 'error');
        }
      } else {
        const res = await serviceCreateHabit({
          userId: currentUser.id,
          name: form.name.trim(),
          zone: form.zone,
          icon: form.icon,
          frequency: form.frequency,
          reminderEnabled: form.reminder_enabled,
          reminderTime: form.reminder_time,
          color,
        });

        if (res.success) {
          showToast('🌱 New habit added!', 'success');
          setShowModal(false);
          await loadHabitsAndStreaks(currentUser.id);
        } else {
          showToast('❌ Failed to add habit.', 'error');
        }
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const deleteHabit = useCallback((target) => {
    const activeTarget = target || editHabit;
    if (!activeTarget) return;
    setDeleteTarget(activeTarget);
  }, [editHabit]);

  const confirmDelete = async () => {
    const currentUser = userRef.current;
    if (!deleteTarget || !currentUser || isSubmittingForm) return;
    setIsSubmittingForm(true);

    try {
      const res = await serviceDeleteHabit({
        userId: currentUser.id,
        habitId: deleteTarget.id,
      });
      if (res.success) {
        setShowModal(false);
        setDeleteTarget(null);
        showToast('🗑️ Habit removed', 'info');
        await loadHabitsAndStreaks(currentUser.id);
      } else {
        showToast('❌ Delete failed. Try again.', 'error');
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const saveReflection = async () => {
    const currentUser = userRef.current;
    if (!reflectionText.trim() || !currentUser || isSubmittingForm) return;
    setIsSubmittingForm(true);

    try {
      const completedTodayCount = activity.filter(l => l.completed_date === today && l.status === 'completed').length;
      const completionPct = habits.length > 0 ? Math.round((completedTodayCount / habits.length) * 100) : 0;
      
      const res = await serviceSubmitDailyReflection({
        userId: currentUser.id,
        date: today,
        content: reflectionText.trim(),
        mood: 'good',
        completionPct,
      });
      
      if (res.success) {
        showToast('📝 Daily reflection saved!', 'success');
        setShowReflection(false);
        setReflectionText('');
        setTimeout(() => setShowCelebration(true), 300);
      } else {
        showToast('❌ Failed to save reflection.', 'error');
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const dismissWeeklyReview = () => {
    const now = new Date()
    const weekKey = `${now.getFullYear()}-W${Math.ceil(now.getDate() / 7)}`
    localStorage.setItem(`zyrbit_weekly_review_${weekKey}`, 'seen')
    setShowWeeklyReview(false)
  }

  // ── Toggle priority done ───────────────────────────────────────────────────
  const togglePriority = async (p) => {
    if (p.done || !user) return;
    if (p.type !== 'task') {
      if (p.type === 'health_action') navigate('/health');
      if (p.type === 'wealth_action') navigate('/wealth');
      if (p.type === 'growth_action') navigate('/growth');
      return;
    }
    setCustomPrioritiesDone(prev => ({ ...prev, [p.id]: true }));
    try {
      const res = await serviceCompleteTask({
        userId: user.id,
        taskId: p.id,
        status: 'done',
      });

      if (!res.success) throw new Error(res.error || 'Failed to complete task');
      showToast('🎯 Priority complete!', 'success');
      await loadGrowthData(user.id);
    } catch (e) {
      console.error(e);
      showToast('Failed to complete priority', 'error');
      setCustomPrioritiesDone(prev => ({ ...prev, [p.id]: false }));
    }
  };

  // Contextual state sentence
  const hour = new Date().getHours();
  const timeOfDay = hour < 6 ? 'Early morning' : hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 21 ? 'Evening' : 'Night';

  const contextSentence = React.useMemo(() => {
    const parts = [];
    if (ctx.sleep > 0) {
      if (ctx.sleep < 6) parts.push('Short on sleep');
      else if (ctx.sleep >= 7.5) parts.push('Well rested');
    }
    const remainingTasks = ctx.totalTasks - ctx.completedTasks;
    if (ctx.totalTasks > 0) {
      if (remainingTasks === 1) parts.push('with one important thing left today');
      else if (remainingTasks > 1) parts.push(`with ${remainingTasks} tasks left`);
      else if (ctx.completedTasks > 0) parts.push('all tasks done');
    }
    if (ctx.lastFocusMins > 0 && parts.length < 2) {
      parts.push(`${ctx.lastFocusMins}m focused`);
    }
    if (parts.length === 0) return "Nothing captured yet. Tell me what's going on.";
    return `${parts.join(', ')}.`;
  }, [ctx]);

  const accentWord = React.useMemo(() => {
    if (ctx.sleep > 0 && ctx.sleep < 6) return 'Short on sleep';
    if (ctx.totalTasks - ctx.completedTasks === 1) return 'one important thing left';
    return null;
  }, [ctx]);

  const timeSpineEvents = React.useMemo(() => {
    const events = [];
    const lastSleep = sleepLogs[0];
    if (lastSleep && lastSleep.sleep_date === today) {
      events.push({ hour: 7, label: `Slept ${Number(lastSleep.duration_hours).toFixed(1)}h`, color: '#1FA36F' });
    }
    focusSessions.filter(f => f.session_date === today).forEach(f => {
      const h = f.started_at ? new Date(f.started_at).getHours() + (new Date(f.started_at).getMinutes() / 60) : 10;
      events.push({ hour: h, label: `Focus ${f.duration_minutes}m`, color: '#A78BFA' });
    });
    foodLogs.forEach(l => {
      const h = l.created_at ? new Date(l.created_at).getHours() + (new Date(l.created_at).getMinutes() / 60) : 12;
      events.push({ hour: h, label: l.food_name || 'Food', color: '#F59E0B' });
    });
    expenses.filter(e => e.expense_date === today).forEach(e => {
      const h = e.created_at ? new Date(e.created_at).getHours() + (new Date(e.created_at).getMinutes() / 60) : 13;
      events.push({ hour: h, label: `₹${e.amount} ${e.note || e.category || ''}`, color: '#60A5FA' });
    });
    tasks.filter(t => t.status === 'done' && isTodayLocal(t.completed_at, today)).forEach(t => {
      const h = t.completed_at ? new Date(t.completed_at).getHours() + (new Date(t.completed_at).getMinutes() / 60) : 15;
      events.push({ hour: h, label: t.name, color: '#10B981' });
    });
    return events;
  }, [sleepLogs, focusSessions, foodLogs, expenses, tasks, today]);

  const totalHabitsCount = habits.length;
  const completedHabitsCount = habits.filter(h => activity.some(l => l.habit_id === h.id && l.status === 'completed' && l.completed_date === today)).length;
  const totalFocusMinutes = focusSessions.filter(f => f.session_date === today).reduce((sum, f) => sum + (f.duration_minutes || 0), 0);

  // Completed habit IDs set for O(1) lookups
  const completedHabitIds = new Set(
    activity.filter(l => l.completed_date === today && l.status === 'completed').map(l => l.habit_id)
  );

  // Real task priority selection
  const topTaskPriority = priorities.find(p => p.type === 'task' && !p.done)
    || tasks.find(t => t.status === 'todo' && t.due_date === today)
    || tasks.find(t => t.status === 'todo')
    || null;

  // Keystone habit selection (first uncompleted or highest streak)
  const keystoneHabit = habits.find(h => !completedHabitIds.has(h.id)) || habits[0] || null;

  const remainingHabits = habits.filter(h => !completedHabitIds.has(h.id));
  const remainingHabitsCount = remainingHabits.length;

  const nextStep = React.useMemo(() => {
    // 1. If user has active/logged focus today
    if (totalFocusMinutes > 0 && totalFocusMinutes < 90) {
      return {
        eyebrow: 'DEEP WORK MOMENTUM',
        headline: `${totalFocusMinutes}m focused today. Continue momentum?`,
        buttonText: 'Start another 25m block',
        onAction: () => {
          window.dispatchEvent(new CustomEvent('dexos:start-focus', { detail: { duration: 25, mode: 'timed' } }));
          navigate('/growth');
        }
      };
    }
    // 2. If there are pending uncompleted habits today
    if (remainingHabits.length > 0) {
      const nextH = remainingHabits[0];
      return {
        eyebrow: `${remainingHabitsCount} HABIT${remainingHabitsCount > 1 ? 'S' : ''} REMAINING`,
        headline: `Time for ${nextH.name}?`,
        buttonText: `Complete ${nextH.name}`,
        onAction: () => handleToggle(nextH)
      };
    }
    // 3. If there is a high-priority task
    if (topTaskPriority) {
      return {
        eyebrow: 'PRIMARY OBJECTIVE',
        headline: `Focus on: ${topTaskPriority.name}`,
        buttonText: 'Start 25m focus on task',
        onAction: () => {
          window.dispatchEvent(new CustomEvent('dexos:start-focus', { detail: { duration: 25, mode: 'timed' } }));
          navigate('/growth');
        }
      };
    }
    // 4. If all habits and tasks done
    if (totalHabitsCount > 0 && remainingHabits.length === 0) {
      return {
        eyebrow: 'ALL HABITS COMPLETE',
        headline: 'Clear momentum today. Unwind and recharge.',
        buttonText: 'Log evening reflection',
        onAction: () => setShowReflection(true)
      };
    }
    // 5. Welcoming first-open state for new user / guest
    return {
      eyebrow: 'YOUR DAY, WITH INTENTION',
      headline: 'Begin with one focused block or daily habit.',
      buttonText: 'Start a 25-minute focus session',
      onAction: () => {
        window.dispatchEvent(new CustomEvent('dexos:start-focus', { detail: { duration: 25, mode: 'timed' } }));
        navigate('/growth');
      }
    };
  }, [totalFocusMinutes, remainingHabits, remainingHabitsCount, topTaskPriority, totalHabitsCount, navigate, handleToggle]);

  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dateFormatted = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });

  if (error) {
    return <ErrorState message={error} onRetry={() => loadData(userRef.current?.id || user?.id || profile?.id)} />;
  }

  if (loading && habits.length === 0 && tasks.length === 0 && sleepLogs.length === 0 && expenses.length === 0) {
    return (
      <div className="app-container page-enter" style={{
        background: 'var(--brand-ivory, #F4F0E8)',
        minHeight: '100vh',
        color: 'var(--brand-charcoal, #111A20)',
        display: 'flex',
        flexDirection: 'column',
      }}>
        <div style={{ maxWidth: '480px', width: '100%', margin: '0 auto', padding: '20px 20px 120px', boxSizing: 'border-box' }}>
          {/* Header Skeleton */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'var(--brand-petrol, #174A55)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontWeight: 800, fontSize: '14px' }}>Z</div>
              <div style={{ fontSize: '15px', fontWeight: 800, letterSpacing: '0.12em', color: '#111A20' }}>ZYRBIT</div>
            </div>
            <div style={{ width: '80px', height: '14px', borderRadius: '4px', background: '#E5E0D8' }} />
          </div>

          {/* Headline Skeleton */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ width: '160px', height: '26px', borderRadius: '6px', background: '#E5E0D8', marginBottom: '6px' }} />
            <div style={{ width: '120px', height: '14px', borderRadius: '4px', background: '#E5E0D8' }} />
          </div>

          {/* Intention Card Skeleton */}
          <div style={{ background: '#174A55', borderRadius: '20px', padding: '22px 20px', height: '120px', marginBottom: '24px', opacity: 0.9 }} />

          {/* Priorities Skeleton */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '24px' }}>
            <div style={{ height: '64px', borderRadius: '16px', background: '#FFFFFF', border: '1.5px solid #E5E0D8' }} />
            <div style={{ height: '64px', borderRadius: '16px', background: '#FFFFFF', border: '1.5px solid #E5E0D8' }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container page-enter" style={{
      background: 'var(--brand-ivory, #F4F0E8)',
      minHeight: '100vh',
      color: 'var(--brand-charcoal, #111A20)',
      position: 'relative',
      fontFamily: "'Inter', sans-serif",
    }}>
      <div style={{
        maxWidth: '480px',
        width: '100%',
        margin: '0 auto',
        padding: '20px 20px calc(110px + env(safe-area-inset-bottom, 24px))',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
      }}>

        {/* ── Top Header ── */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '24px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'var(--brand-petrol, #174A55)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '14px',
              boxShadow: '0 2px 6px rgba(23, 74, 85, 0.2)',
            }}>
              Z
            </div>
            <span style={{
              fontSize: '15px',
              fontWeight: 800,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--brand-charcoal, #111A20)',
            }}>
              ZYRBIT
            </span>
          </div>

          <div style={{
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--brand-text-sub, #6B7B82)',
          }}>
            PERSONAL OS
          </div>
        </div>

        {/* ── Greeting & Date ── */}
        <div style={{ marginBottom: '20px' }}>
          <h1 style={{
            fontSize: '28px',
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: 'var(--brand-charcoal, #111A20)',
            margin: '0 0 4px',
            lineHeight: 1.2,
          }}>
            {greeting}
          </h1>
          <p style={{
            margin: 0,
            fontSize: '13px',
            color: 'var(--brand-text-sub, #6B7B82)',
            fontWeight: 500,
          }}>
            {dateFormatted}
          </p>
        </div>

        {/* ── Intention Hero Card (Petrol Teal #174A55) ── */}
        <div style={{
          background: 'var(--brand-petrol, #174A55)',
          borderRadius: '20px',
          padding: '22px 20px',
          color: '#FFFFFF',
          boxShadow: '0 8px 24px rgba(23, 74, 85, 0.16)',
          marginBottom: '24px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '10px',
          }}>
            <span style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--brand-soft-teal, #DDE9EB)',
              opacity: 0.9,
            }}>
              {nextStep.eyebrow}
            </span>
            <Target size={18} strokeWidth={2} color="#DDE9EB" style={{ opacity: 0.8 }} />
          </div>

          <div style={{
            fontSize: '22px',
            fontWeight: 700,
            letterSpacing: '-0.02em',
            lineHeight: 1.25,
            marginBottom: '16px',
            color: '#FFFFFF',
          }}>
            {nextStep.headline}
          </div>

          <button
            type="button"
            onClick={nextStep.onAction}
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <span>{nextStep.buttonText}</span>
            <ArrowRight size={15} strokeWidth={2.4} />
          </button>
        </div>

        {/* ── Today's Priorities ── */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '10px',
          }}>
            <h2 style={{
              fontSize: '16px',
              fontWeight: 700,
              color: 'var(--brand-charcoal, #111A20)',
              margin: 0,
            }}>
              Today's priorities
            </h2>
            <span style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--brand-text-sub, #6B7B82)',
            }}>
              SUGGESTED
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Priority Item 1: Real Task Priority or Actionable Empty State */}
            {topTaskPriority ? (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1.5px solid var(--brand-border, #E5E0D8)',
                  borderRadius: '16px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease',
                }}
                onClick={() => navigate('/growth')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'var(--brand-soft-teal, #DDE9EB)',
                    color: 'var(--brand-petrol, #174A55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Clock size={16} strokeWidth={2.2} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--brand-charcoal, #111A20)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {topTaskPriority.name}
                    </div>
                    <div style={{
                      fontSize: '12px',
                      color: 'var(--brand-text-sub, #6B7B82)',
                      marginTop: '1px',
                    }}>
                      {topTaskPriority?.growth_projects?.name || topTaskPriority?.taskObj?.growth_projects?.name
                        ? `${topTaskPriority?.growth_projects?.name || topTaskPriority?.taskObj?.growth_projects?.name} • Focus`
                        : 'Growth • Focus'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: '8px' }}>
                  <button
                    type="button"
                    aria-label="Complete priority task"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePriority(topTaskPriority);
                    }}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      border: topTaskPriority.done ? 'none' : '1.5px solid var(--brand-border, #E5E0D8)',
                      background: topTaskPriority.done ? 'var(--brand-petrol, #174A55)' : 'transparent',
                      color: topTaskPriority.done ? '#FFFFFF' : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <CheckCircle2 size={16} strokeWidth={2.4} color={topTaskPriority.done ? '#FFFFFF' : '#B5C2BC'} />
                  </button>
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1.5px dashed var(--brand-border, #E5E0D8)',
                  borderRadius: '16px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease',
                }}
                onClick={() => navigate('/growth')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'var(--brand-soft-teal, #DDE9EB)',
                    color: 'var(--brand-petrol, #174A55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Target size={16} strokeWidth={2.2} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--brand-charcoal, #111A20)',
                    }}>
                      No active tasks
                    </div>
                    <div style={{
                      fontSize: '12px',
                      color: 'var(--brand-text-sub, #6B7B82)',
                      marginTop: '1px',
                    }}>
                      Set today's primary focus milestone
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, marginLeft: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--brand-petrol, #174A55)' }}>
                    + Task
                  </span>
                  <ChevronRight size={14} color="var(--brand-petrol, #174A55)" />
                </div>
              </div>
            )}

            {/* Priority Item 2: Keystone Habit Check-in or Actionable Empty State */}
            {keystoneHabit ? (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1.5px solid var(--brand-border, #E5E0D8)',
                  borderRadius: '16px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease',
                }}
                onClick={() => handleToggle(keystoneHabit)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'var(--brand-soft-teal, #DDE9EB)',
                    color: 'var(--brand-petrol, #174A55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Flame size={16} strokeWidth={2.2} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--brand-charcoal, #111A20)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {keystoneHabit.name}
                    </div>
                    <div style={{
                      fontSize: '12px',
                      color: 'var(--brand-text-sub, #6B7B82)',
                      marginTop: '1px',
                    }}>
                      {streaks[keystoneHabit.id] > 0
                        ? `${streaks[keystoneHabit.id]}d streak • ${keystoneHabit.zone ? keystoneHabit.zone.charAt(0).toUpperCase() + keystoneHabit.zone.slice(1) : 'Habit'}`
                        : `Daily rhythm • ${keystoneHabit.zone ? keystoneHabit.zone.charAt(0).toUpperCase() + keystoneHabit.zone.slice(1) : 'Habit'}`}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: '8px' }}>
                  <button
                    type="button"
                    aria-label="Toggle habit"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle(keystoneHabit);
                    }}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      border: completedHabitIds.has(keystoneHabit.id) ? 'none' : '1.5px solid var(--brand-border, #E5E0D8)',
                      background: completedHabitIds.has(keystoneHabit.id) ? 'var(--brand-petrol, #174A55)' : 'transparent',
                      color: completedHabitIds.has(keystoneHabit.id) ? '#FFFFFF' : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <CheckCircle2 size={16} strokeWidth={2.4} color={completedHabitIds.has(keystoneHabit.id) ? '#FFFFFF' : '#B5C2BC'} />
                  </button>
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1.5px dashed var(--brand-border, #E5E0D8)',
                  borderRadius: '16px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                  transition: 'all 0.15s ease',
                }}
                onClick={() => {
                  setEditHabit(null);
                  setForm({ name: '', zone: 'mind', icon: '🌱', frequency: 'daily', reminder_enabled: false, reminder_time: '' });
                  setShowModal(true);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'var(--brand-soft-teal, #DDE9EB)',
                    color: 'var(--brand-petrol, #174A55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Flame size={16} strokeWidth={2.2} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--brand-charcoal, #111A20)',
                    }}>
                      No habits scheduled
                    </div>
                    <div style={{
                      fontSize: '12px',
                      color: 'var(--brand-text-sub, #6B7B82)',
                      marginTop: '1px',
                    }}>
                      Start with 1 small daily rhythm
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, marginLeft: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--brand-petrol, #174A55)' }}>
                    + Habit
                  </span>
                  <ChevronRight size={14} color="var(--brand-petrol, #174A55)" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Your Daily Pulse ── */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '10px',
          }}>
            <h2 style={{
              fontSize: '16px',
              fontWeight: 700,
              color: 'var(--brand-charcoal, #111A20)',
              margin: 0,
            }}>
              Your daily pulse
            </h2>
            <span style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--brand-text-sub, #6B7B82)',
            }}>
              FROM YOUR RECORDS
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
            {/* Habits Pulse Card */}
            <div style={{
              background: '#FFFFFF',
              border: '1.5px solid var(--brand-border, #E5E0D8)',
              borderRadius: '16px',
              padding: '14px 14px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '105px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--brand-charcoal, #111A20)' }}>Habits</span>
                  <RotateCcw size={14} color="var(--brand-text-sub, #6B7B82)" />
                </div>
                <div style={{ fontSize: '12px', color: 'var(--brand-text-sub, #6B7B82)', lineHeight: 1.35 }}>
                  {totalHabitsCount > 0 ? `${completedHabitsCount} of ${totalHabitsCount} completed` : 'Your consistency starts here.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditHabit(null);
                  setForm({ name: '', zone: 'mind', icon: '🌱', frequency: 'daily', reminder_enabled: false, reminder_time: '' });
                  setShowModal(true);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--brand-petrol, #174A55)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  marginTop: '10px',
                }}
              >
                <span>Add a habit</span>
                <span>→</span>
              </button>
            </div>

            {/* Continue Focus Pulse Card */}
            <div style={{
              background: '#FFFFFF',
              border: '1.5px solid var(--brand-border, #E5E0D8)',
              borderRadius: '16px',
              padding: '14px 14px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '105px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--brand-charcoal, #111A20)' }}>Continue</span>
                  <Play size={14} color="var(--brand-text-sub, #6B7B82)" />
                </div>
                <div style={{ fontSize: '12px', color: 'var(--brand-text-sub, #6B7B82)', lineHeight: 1.35 }}>
                  {totalFocusMinutes > 0 ? `${totalFocusMinutes}m focused today` : 'No recent session to resume.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('dexos:start-focus', { detail: { duration: 25, mode: 'timed' } }));
                  navigate('/growth');
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--brand-petrol, #174A55)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  marginTop: '10px',
                }}
              >
                <span>Start focus</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Quick Action Chips Row ── */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          marginBottom: '20px',
        }}>
          <button
            type="button"
            onClick={() => {
              setEditHabit(null);
              setForm({ name: '', zone: 'mind', icon: '🌱', frequency: 'daily', reminder_enabled: false, reminder_time: '' });
              setShowModal(true);
            }}
            style={{
              flex: 1,
              padding: '10px 14px',
              background: '#FFFFFF',
              border: '1.5px solid var(--brand-border, #E5E0D8)',
              borderRadius: '9999px',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--brand-charcoal, #111A20)',
              cursor: 'pointer',
              textAlign: 'center',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              transition: 'all 0.15s ease',
            }}
          >
            + Habit
          </button>

          {isModuleEnabled('food') && (
          <button
            type="button"
            onClick={() => navigate('/food')}
            style={{
              flex: 1,
              padding: '10px 14px',
              background: '#FFFFFF',
              border: '1.5px solid var(--brand-border, #E5E0D8)',
              borderRadius: '9999px',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--brand-charcoal, #111A20)',
              cursor: 'pointer',
              textAlign: 'center',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              transition: 'all 0.15s ease',
            }}
          >
            + Meal
          </button>
          )}

          {isModuleEnabled('wealth') && (
          <button
            type="button"
            onClick={() => navigate('/wealth')}
            style={{
              flex: 1,
              padding: '10px 14px',
              background: '#FFFFFF',
              border: '1.5px solid var(--brand-border, #E5E0D8)',
              borderRadius: '9999px',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--brand-charcoal, #111A20)',
              cursor: 'pointer',
              textAlign: 'center',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              transition: 'all 0.15s ease',
            }}
          >
            + Expense
          </button>
          )}
        </div>

        {/* ── Dex Command Center & Discovery ── */}
        <div style={{
          background: '#FFFFFF',
          border: '1.5px solid var(--brand-border, #E5E0D8)',
          borderRadius: '20px',
          padding: '16px 18px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
          marginBottom: '16px',
        }}>
          <div
            onClick={() => window.dispatchEvent(new CustomEvent('dexos:open-dex'))}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                background: 'var(--brand-soft-teal, #DDE9EB)',
                color: 'var(--brand-petrol, #174A55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <Sparkles size={16} strokeWidth={2.2} />
              </div>
              <div>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--brand-charcoal, #111A20)' }}>
                  Ask Dex
                </span>
                <span style={{ fontSize: '11px', color: 'var(--brand-text-sub, #6B7B82)', marginLeft: '8px' }}>
                  Natural language OS
                </span>
              </div>
            </div>
            <span style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '3px 8px',
              borderRadius: '6px',
              background: 'var(--brand-ivory, #F4F0E8)',
              color: 'var(--brand-text-sub, #6B7B82)',
              letterSpacing: '0.04em',
            }}>
              ⌘K
            </span>
          </div>

          {/* Supported Quick Action Pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dexos:open-dex', { detail: { prompt: 'Start a 25-minute focus session.' } }))}
              style={{
                background: 'var(--brand-ivory, #F4F0E8)',
                border: '1px solid var(--brand-border, #E5E0D8)',
                borderRadius: '12px',
                padding: '6px 10px',
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--brand-charcoal, #111A20)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>⏱️ Start 25m focus</span>
            </button>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dexos:open-dex', { detail: { prompt: 'I drank 500 ml of water.' } }))}
              style={{
                background: 'var(--brand-ivory, #F4F0E8)',
                border: '1px solid var(--brand-border, #E5E0D8)',
                borderRadius: '12px',
                padding: '6px 10px',
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--brand-charcoal, #111A20)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>💧 Log 500ml water</span>
            </button>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dexos:open-dex', { detail: { prompt: 'I have 45 minutes. What should I focus on?' } }))}
              style={{
                background: 'var(--brand-ivory, #F4F0E8)',
                border: '1px solid var(--brand-border, #E5E0D8)',
                borderRadius: '12px',
                padding: '6px 10px',
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--brand-charcoal, #111A20)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>🎯 What should I focus on?</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── ADD / EDIT HABIT MODAL ── */}
      {showModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(17, 26, 32, 0.45)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          zIndex: 100,
        }}
        onClick={() => setShowModal(false)}
        >
          <div style={{
            background: '#FFFFFF',
            borderRadius: '20px',
            padding: '24px 20px',
            width: '100%',
            maxWidth: '380px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.12)',
            border: '1.5px solid var(--brand-border, #E5E0D8)',
          }}
          onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: 'var(--brand-charcoal, #111A20)' }}>
                {editHabit ? 'Edit Habit' : 'Create Habit'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--brand-text-sub, #6B7B82)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--brand-text-sub, #6B7B82)', marginBottom: '6px' }}>
                  Habit Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Read 15 pages, Drink water"
                  value={form.name}
                  onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: '1.5px solid var(--brand-border, #E5E0D8)',
                    fontSize: '14px',
                    color: 'var(--brand-charcoal, #111A20)',
                    background: '#FFFFFF',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                  autoFocus
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--brand-text-sub, #6B7B82)', marginBottom: '6px' }}>
                  Zone
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                  {ZONE_OPTIONS.map(z => {
                    const isSelected = form.zone === z.id;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => setForm(prev => ({ ...prev, zone: z.id }))}
                        style={{
                          padding: '7px 4px',
                          borderRadius: '10px',
                          border: isSelected ? '1.5px solid var(--brand-petrol, #174A55)' : '1.5px solid var(--brand-border, #E5E0D8)',
                          background: isSelected ? 'var(--brand-soft-teal, #DDE9EB)' : '#FFFFFF',
                          color: isSelected ? 'var(--brand-petrol, #174A55)' : 'var(--brand-text-sub, #6B7B82)',
                          fontSize: '12px',
                          fontWeight: isSelected ? 700 : 500,
                          cursor: 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        {z.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  disabled={!form.name.trim() || isSubmittingForm}
                  onClick={saveHabit}
                  style={{
                    flex: 1,
                    padding: '11px',
                    borderRadius: '12px',
                    background: form.name.trim() && !isSubmittingForm ? 'var(--brand-petrol, #174A55)' : '#A1B5BC',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: form.name.trim() && !isSubmittingForm ? 'pointer' : 'not-allowed',
                  }}
                >
                  {isSubmittingForm ? 'Saving...' : editHabit ? 'Update Habit' : 'Save Habit'}
                </button>
                {editHabit && (
                  <button
                    type="button"
                    onClick={() => confirmDelete()}
                    style={{
                      padding: '11px 16px',
                      borderRadius: '12px',
                      background: '#FEE2E2',
                      color: '#EF4444',
                      border: 'none',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── DAILY REFLECTION MODAL ── */}
      {showReflection && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(17, 26, 32, 0.45)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          zIndex: 100,
        }}
        onClick={() => setShowReflection(false)}
        >
          <div style={{
            background: '#FFFFFF',
            borderRadius: '20px',
            padding: '24px 20px',
            width: '100%',
            maxWidth: '380px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.12)',
            border: '1.5px solid var(--brand-border, #E5E0D8)',
          }}
          onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: 'var(--brand-charcoal, #111A20)' }}>
                Daily Reflection
              </h3>
              <button
                type="button"
                onClick={() => setShowReflection(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--brand-text-sub, #6B7B82)' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: '0 0 12px', fontSize: '14px', color: 'var(--brand-charcoal, #111A20)', fontWeight: 600 }}>
              {reflectionQuestion || 'What gave you energy today?'}
            </p>

            <textarea
              rows={4}
              placeholder="A few thoughts on today..."
              value={reflectionText}
              onChange={(e) => setReflectionText(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1.5px solid var(--brand-border, #E5E0D8)',
                fontSize: '13px',
                color: 'var(--brand-charcoal, #111A20)',
                background: '#FFFFFF',
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'none',
                marginBottom: '14px',
              }}
            />

            <button
              type="button"
              disabled={!reflectionText.trim() || isSubmittingForm}
              onClick={saveReflection}
              style={{
                width: '100%',
                padding: '11px',
                borderRadius: '12px',
                background: reflectionText.trim() && !isSubmittingForm ? 'var(--brand-petrol, #174A55)' : '#A1B5BC',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '14px',
                fontWeight: 700,
                cursor: reflectionText.trim() && !isSubmittingForm ? 'pointer' : 'not-allowed',
              }}
            >
              {isSubmittingForm ? 'Saving...' : 'Save Reflection'}
            </button>
          </div>
        </div>
      )}

      {/* ── DAY RECEIPT MODAL ── */}
      <DayReceiptModal
        isOpen={showDayReceipt}
        onClose={() => setShowDayReceipt(false)}
        userId={user?.id}
        initialDate={today}
        preloadedData={{
          tasks,
          focusSessions,
          sleepLogs,
          waterLogs,
          foodLogs,
          moveLogs,
          expenses,
          incomes: income,
          bills,
          habits,
          activity,
          currencySymbol: expSettings?.currency === 'USD' ? '$' : '₹',
        }}
      />

      {/* ── FIXED BOTTOM NAVIGATION ── */}
      <BottomNav
        activeTab="zenith"
        onTabChange={(t) => navigate(t === 'zenith' ? '/zenith' : t === 'track' ? '/track' : t === 'insights' ? '/insights' : t === 'profile' || t === 'you' || t === 'space' ? '/profile' : `/${t}`)}
      />
    </div>
  );
}
